// Thống kê cho trang Tổng quan: số liệu tổng, biểu đồ theo tháng, theo thể loại, theo dõi tiền phạt.
const Sach = require("../models/Sach");
const DocGia = require("../models/DocGia");
const NhanVien = require("../models/NhanVien");
const ChiTietMuon = require("../models/ChiTietMuon");
const PhieuMuon = require("../models/PhieuMuon");
const { startOfDay } = require("../utils/format");

const TIME_ZONE = Intl.DateTimeFormat().resolvedOptions().timeZone || "Asia/Ho_Chi_Minh";
const MONTHS = 6;

// Danh sách khóa tháng "yyyy-mm" của `months` tháng gần nhất, cũ nhất đứng trước.
function monthKeys(now = new Date(), months = MONTHS) {
    const keys = [];
    for (let offset = months - 1; offset >= 0; offset -= 1) {
        const month = new Date(now.getFullYear(), now.getMonth() - offset, 1);
        keys.push(`${month.getFullYear()}-${String(month.getMonth() + 1).padStart(2, "0")}`);
    }
    return keys;
}

// Đếm số lượt mượn theo tháng dựa trên trường ngày `field`, tính từ mốc `from`.
async function countByMonth(field, from) {
    const rows = await ChiTietMuon.aggregate([
        { $match: { [field]: { $ne: null, $gte: from } } },
        {
            $group: {
                _id: { $dateToString: { format: "%Y-%m", date: `$${field}`, timezone: TIME_ZONE } },
                count: { $sum: 1 }
            }
        }
    ]);
    return new Map(rows.map(row => [row._id, row.count]));
}

// 5 lượt mượn mới nhất theo trường ngày `field`, kèm tên sách, ảnh bìa và độc giả.
async function recentLoans(field) {
    const details = await ChiTietMuon.find({ [field]: { $ne: null } })
        .sort({ [field]: -1, _id: -1 })
        .limit(5)
        .populate("sachId", "maSach tenSach anhBia")
        .lean();
    const headers = await PhieuMuon.find({ _id: { $in: details.map(detail => detail.phieuMuonId) } })
        .populate("docGiaId", "maDocGia hoLot ten")
        .lean();
    const readerByHeader = new Map(headers.map(header => [String(header._id), header.docGiaId]));
    return details.map(detail => ({
        _id: detail._id,
        sach: detail.sachId,
        docGia: readerByHeader.get(String(detail.phieuMuonId)) || null,
        ngay: detail[field]
    }));
}

// Theo từng thể loại: số đầu sách và số lượt mượn (đã giao sách), sắp theo lượt mượn giảm dần.
// Sách chưa phân loại được gom vào "Chưa phân loại".
async function statsByCategory() {
    const [books, loans] = await Promise.all([
        Sach.aggregate([{ $group: { _id: "$theLoai", soDauSach: { $sum: 1 } } }]),
        ChiTietMuon.aggregate([
            { $match: { ngayNhan: { $ne: null } } },
            { $lookup: { from: Sach.collection.name, localField: "sachId", foreignField: "_id", as: "sach" } },
            { $unwind: "$sach" },
            { $group: { _id: "$sach.theLoai", luotMuon: { $sum: 1 } } }
        ])
    ]);
    const name = value => value || "Chưa phân loại";
    const rows = new Map();
    for (const row of books) rows.set(name(row._id), { theLoai: name(row._id), soDauSach: row.soDauSach, luotMuon: 0 });
    for (const row of loans) {
        const key = name(row._id);
        if (!rows.has(key)) rows.set(key, { theLoai: key, soDauSach: 0, luotMuon: 0 });
        rows.get(key).luotMuon += row.luotMuon;
    }
    return [...rows.values()].sort((a, b) => b.luotMuon - a.luotMuon || b.soDauSach - a.soDauSach || a.theLoai.localeCompare(b.theLoai, "vi"));
}

// GET /api/thong-ke: số liệu tổng hợp cho trang Tổng quan của thủ thư/admin.
async function getOverview(req, res) {
    try {
        const today = startOfDay();
        const keys = monthKeys();
        const [firstYear, firstMonth] = keys[0].split("-").map(Number);
        const from = new Date(firstYear, firstMonth - 1, 1);

        const [
            tongDauSach,
            khoSach,
            soDocGia,
            soNhanVien,
            choDuyet,
            choNhanSach,
            dangMuon,
            quaHan,
            daTra,
            quaHanNhan,
            tienPhat,
            yeuCauTheoThang,
            muonTheoThang,
            traTheoThang,
            topSach,
            docGiaMoi,
            muonGanDay,
            traGanDay,
            theoTheLoai
        ] = await Promise.all([
            Sach.countDocuments(),
            Sach.aggregate([{ $group: { _id: null, soQuyen: { $sum: "$soQuyen" } } }]),
            DocGia.countDocuments(),
            NhanVien.countDocuments(),
            ChiTietMuon.countDocuments({ trangThaiDuyet: "choDuyet", ngayTra: null }),
            ChiTietMuon.countDocuments({ trangThaiDuyet: "daDuyet", ngayNhan: null, ngayTra: null }),
            ChiTietMuon.countDocuments({ ngayNhan: { $ne: null }, ngayTra: null }),
            ChiTietMuon.countDocuments({ ngayNhan: { $ne: null }, ngayTra: null, ngayHenTra: { $lt: today } }),
            ChiTietMuon.countDocuments({ ngayTra: { $ne: null } }),
            ChiTietMuon.countDocuments({ trangThaiDuyet: "quaHanNhan" }),
            ChiTietMuon.aggregate([
                { $match: { trangThaiPhat: { $in: ["chuaThanhToan", "daThanhToan"] } } },
                { $group: { _id: "$trangThaiPhat", tong: { $sum: "$tongTienPhat" } } }
            ]),
            countByMonth("createdAt", from),
            countByMonth("ngayNhan", from),
            countByMonth("ngayTra", from),
            ChiTietMuon.aggregate([
                { $match: { ngayNhan: { $ne: null } } },
                { $group: { _id: "$sachId", luotMuon: { $sum: 1 } } },
                { $sort: { luotMuon: -1, _id: 1 } },
                { $limit: 10 },
                { $lookup: { from: Sach.collection.name, localField: "_id", foreignField: "_id", as: "sach" } },
                { $unwind: { path: "$sach", preserveNullAndEmptyArrays: true } },
                {
                    $project: {
                        _id: 0,
                        sachId: "$_id",
                        luotMuon: 1,
                        maSach: "$sach.maSach",
                        tenSach: "$sach.tenSach",
                        anhBia: "$sach.anhBia"
                    }
                }
            ]),
            DocGia.find().sort({ _id: -1 }).limit(5).select("maDocGia hoLot ten email").lean(),
            recentLoans("ngayNhan"),
            recentLoans("ngayTra"),
            statsByCategory()
        ]);

        const fines = new Map(tienPhat.map(row => [row._id, row.tong]));
        return res.json({
            tongQuan: {
                tongDauSach,
                tongSoQuyenTrongKho: khoSach[0] ? khoSach[0].soQuyen : 0,
                soDocGia,
                soNhanVien
            },
            muonTra: { choDuyet, choNhanSach, dangMuon, quaHan, daTra, quaHanNhan },
            tienPhat: {
                chuaThanhToan: fines.get("chuaThanhToan") || 0,
                daThanhToan: fines.get("daThanhToan") || 0
            },
            theoThang: keys.map(thang => ({
                thang,
                yeuCau: yeuCauTheoThang.get(thang) || 0,
                luotMuon: muonTheoThang.get(thang) || 0,
                luotTra: traTheoThang.get(thang) || 0
            })),
            theoTheLoai,
            topSach,
            hoatDongGanDay: {
                docGiaMoi: docGiaMoi.map(docGia => ({
                    ...docGia,
                    ngayTao: docGia._id.getTimestamp()
                })),
                muonGanDay,
                traGanDay
            }
        });
    } catch (error) {
        return res.status(500).json({ message: "Không thể tải thống kê", error: error.message });
    }
}

module.exports = { getOverview };
