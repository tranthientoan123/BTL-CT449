const { loadEnv, mongoUri } = require("../utils/env");
loadEnv();

const mongoose = require("mongoose");
const MuonSach = require("./legacy/TheoDoiMuonSach");

// Điền ngày nhận sách cho các phiếu mượn kiểu cũ chưa có trường này.
async function migrateLegacyPickupDates() {
    await mongoose.connect(
        mongoUri()
    );

    const legacyResult = await MuonSach.collection.updateMany(
        { ngayNhan: { $exists: false } },
        [{
            $set: {
                ngayNhan: "$ngayMuon",
                ngayHenTra: {
                    $ifNull: [
                        "$ngayHenTra",
                        { $add: ["$ngayMuon", 14 * 24 * 60 * 60 * 1000] }
                    ]
                }
            }
        }]
    );
    const deadlineResult = await MuonSach.collection.updateMany(
        {
            ngayNhan: { $ne: null },
            $or: [
                { ngayHenTra: { $exists: false } },
                { ngayHenTra: null }
            ]
        },
        [{
            $set: {
                ngayHenTra: {
                    $add: ["$ngayNhan", 14 * 24 * 60 * 60 * 1000]
                }
            }
        }]
    );

    console.log(
        `Đã cập nhật ${legacyResult.modifiedCount} phiếu cũ và bổ sung hạn trả cho ${deadlineResult.modifiedCount} phiếu`
    );
}

migrateLegacyPickupDates()
    .catch(error => {
        console.error("Không thể cập nhật phiếu mượn cũ:", error);
        process.exitCode = 1;
    })
    .finally(() => mongoose.disconnect());
