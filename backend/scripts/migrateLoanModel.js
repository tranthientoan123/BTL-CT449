const { loadEnv, mongoUri } = require("../utils/env");
loadEnv();

const mongoose = require("mongoose");
const MuonSach = require("./legacy/TheoDoiMuonSach");
const PhieuMuon = require("../models/PhieuMuon");
const ChiTietMuon = require("../models/ChiTietMuon");
const Sach = require("../models/Sach");

const execute = process.argv.includes("--execute");

// Đổi id sách dạng chuỗi sang ObjectId; trả về null nếu không đúng định dạng.
function normalizeBookId(sachId) {
    if (sachId instanceof mongoose.Types.ObjectId) {
        return sachId;
    }
    if (typeof sachId === "string" && /^[a-f\d]{24}$/i.test(sachId)) {
        return new mongoose.Types.ObjectId(sachId);
    }
    return null;
}

// Kiểm tra một phiếu mượn kiểu cũ có đủ dữ liệu để chuyển sang mô hình mới không.
function isValidLegacyLoan(loan) {
    return (
        loan._id instanceof mongoose.Types.ObjectId &&
        loan.docGiaId instanceof mongoose.Types.ObjectId &&
        normalizeBookId(loan.sachId) !== null &&
        loan.ngayMuon instanceof Date &&
        !Number.isNaN(loan.ngayMuon.getTime())
    );
}

// Chuyển dữ liệu mượn kiểu cũ (một bảng MuonSach) sang mô hình phiếu mượn + chi tiết mượn.
async function migrateLoanModel() {
    await mongoose.connect(
        mongoUri()
    );

    const legacyLoans = await MuonSach.collection.find({}).toArray();
    const invalidLoans = legacyLoans.filter(loan => !isValidLegacyLoan(loan));
    if (invalidLoans.length) {
        throw new Error(
            `${invalidLoans.length} phiếu cũ thiếu mã độc giả, mã sách hoặc ngày mượn hợp lệ.`
        );
    }

    const bookIds = legacyLoans.map(loan => normalizeBookId(loan.sachId));
    const existingBooks = await Sach.collection
        .find({ _id: { $in: bookIds } })
        .project({ _id: 1 })
        .toArray();
    const existingBookIds = new Set(
        existingBooks.map(book => String(book._id))
    );
    const orphanedBookReferences = bookIds.filter(
        bookId => !existingBookIds.has(String(bookId))
    ).length;

    const legacyIds = legacyLoans.map(loan => loan._id);
    const [existingHeaders, existingDetails] = legacyIds.length
        ? await Promise.all([
            PhieuMuon.collection.find({ _id: { $in: legacyIds } }).toArray(),
            ChiTietMuon.collection.find({ _id: { $in: legacyIds } }).toArray()
        ])
        : [[], []];

    const existingHeaderIds = new Set(
        existingHeaders.map(header => String(header._id))
    );
    const existingDetailIds = new Set(
        existingDetails.map(detail => String(detail._id))
    );
    const conflicts = [
        ...existingHeaders.filter(header =>
            String(header.legacyMuonSachId) !== String(header._id)
        ),
        ...existingDetails.filter(detail =>
            String(detail.legacyMuonSachId) !== String(detail._id)
        )
    ];
    if (conflicts.length) {
        throw new Error(
            `${conflicts.length} bản ghi đích trùng mã nhưng không khớp dữ liệu legacy; đã dừng để tránh ghi đè.`
        );
    }

    const headersToCreate = legacyLoans.filter(
        loan => !existingHeaderIds.has(String(loan._id))
    );
    const detailsToCreate = legacyLoans.filter(
        loan => !existingDetailIds.has(String(loan._id))
    );

    console.log(JSON.stringify({
        mode: execute ? "execute" : "dry-run",
        legacyLoans: legacyLoans.length,
        existingHeaders: existingHeaders.length,
        existingDetails: existingDetails.length,
        headersToCreate: headersToCreate.length,
        detailsToCreate: detailsToCreate.length,
        bookIdsNormalized: legacyLoans.filter(
            loan => typeof loan.sachId === "string"
        ).length,
        orphanedBookReferences,
        sourceCollectionWillBePreserved: true
    }, null, 2));

    if (!execute) {
        return;
    }

    const migratedAt = new Date();
    for (const loan of legacyLoans) {
        await PhieuMuon.updateOne(
            { _id: loan._id },
            {
                $setOnInsert: {
                    _id: loan._id,
                    docGiaId: loan.docGiaId,
                    nguonDuLieu: "legacy",
                    legacyMuonSachId: loan._id,
                    createdAt: migratedAt,
                    updatedAt: migratedAt
                }
            },
            { upsert: true, runValidators: true, timestamps: false }
        );
        await ChiTietMuon.updateOne(
            { _id: loan._id },
            {
                $setOnInsert: {
                    _id: loan._id,
                    phieuMuonId: loan._id,
                    sachId: normalizeBookId(loan.sachId),
                    nhanVienId: loan.nhanVienId || null,
                    ngayMuon: loan.ngayMuon,
                    ngayNhan: loan.ngayNhan || null,
                    ngayHenTra: loan.ngayHenTra || null,
                    ngayTra: loan.ngayTra || null,
                    tinhTrangSach: loan.tinhTrangSach || null,
                    tienPhatTre: loan.tienPhatTre || 0,
                    tienPhatHuHai: loan.tienPhatHuHai || 0,
                    tongTienPhat: loan.tongTienPhat || 0,
                    trangThaiPhat: loan.trangThaiPhat || "khongCo",
                    legacyMuonSachId: loan._id,
                    createdAt: migratedAt,
                    updatedAt: migratedAt
                }
            },
            { upsert: true, runValidators: true, timestamps: false }
        );
    }

    const [migratedHeaders, migratedDetails] = await Promise.all([
        PhieuMuon.collection.countDocuments({ _id: { $in: legacyIds } }),
        ChiTietMuon.collection.countDocuments({ _id: { $in: legacyIds } })
    ]);
    if (
        migratedHeaders !== legacyLoans.length ||
        migratedDetails !== legacyLoans.length
    ) {
        throw new Error(
            `Kiểm tra sau chuyển đổi không khớp: ${migratedHeaders}/${legacyLoans.length} phiếu, ${migratedDetails}/${legacyLoans.length} chi tiết.`
        );
    }

    console.log(
        `Đã chuyển ${migratedHeaders} phiếu và ${migratedDetails} chi tiết; collection cũ vẫn được giữ nguyên.`
    );
}

migrateLoanModel()
    .catch(error => {
        console.error("Không thể chuyển mô hình mượn sách:", error.message);
        process.exitCode = 1;
    })
    .finally(() => mongoose.disconnect());
