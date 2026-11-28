const { loadEnv, mongoUri } = require("../utils/env");
loadEnv();

// Đổi trường "maNXB" (dữ liệu mẫu cũ) thành "nhaXuatBanId" trong collection sách.
// Mặc định chỉ chạy thử (dry-run); thêm --execute để ghi vào database.
const mongoose = require("mongoose");
const Sach = require("../models/Sach");
const NhaXuatBan = require("../models/NhaXuatBan");

const execute = process.argv.includes("--execute");

// Đổi trường nhà xuất bản cũ của sách sang trường nhaXuatBanId mới.
async function migrateBookPublisherField() {
    await mongoose.connect(
        mongoUri()
    );

    const legacyBooks = await Sach.collection
        .find({ maNXB: { $exists: true } })
        .project({ _id: 1, maSach: 1, maNXB: 1, nhaXuatBanId: 1 })
        .toArray();

    const conflicts = legacyBooks.filter(book =>
        book.nhaXuatBanId && String(book.nhaXuatBanId) !== String(book.maNXB)
    );
    if (conflicts.length) {
        throw new Error(
            `${conflicts.length} sách có cả maNXB và nhaXuatBanId khác nhau (${conflicts.map(book => book.maSach).join(", ")}); đã dừng để tránh ghi đè.`
        );
    }

    const publisherIds = legacyBooks
        .map(book => book.maNXB)
        .filter(id => id instanceof mongoose.Types.ObjectId);
    const existingPublishers = await NhaXuatBan.collection
        .find({ _id: { $in: publisherIds } })
        .project({ _id: 1 })
        .toArray();
    const existingPublisherIds = new Set(existingPublishers.map(item => String(item._id)));
    const orphaned = legacyBooks.filter(book =>
        !existingPublisherIds.has(String(book.maNXB))
    );

    console.log(JSON.stringify({
        mode: execute ? "execute" : "dry-run",
        booksToMigrate: legacyBooks.length,
        booksWithMissingPublisher: orphaned.map(book => book.maSach)
    }, null, 2));

    if (orphaned.length) {
        throw new Error(
            `${orphaned.length} sách tham chiếu nhà xuất bản không tồn tại; hãy import NhaXuatBan trước.`
        );
    }
    if (!execute || !legacyBooks.length) {
        return;
    }

    const result = await Sach.collection.updateMany(
        { maNXB: { $exists: true } },
        [{
            $set: { nhaXuatBanId: { $ifNull: ["$nhaXuatBanId", "$maNXB"] } }
        }, {
            $unset: "maNXB"
        }]
    );
    console.log(`Đã chuyển trường nhà xuất bản cho ${result.modifiedCount} sách.`);
}

migrateBookPublisherField()
    .catch(error => {
        console.error("Không thể chuyển trường nhà xuất bản của sách:", error.message);
        process.exitCode = 1;
    })
    .finally(() => mongoose.disconnect());
