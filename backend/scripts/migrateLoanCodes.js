const { loadEnv, mongoUri } = require("../utils/env");
loadEnv();

// Cấp mã phiếu (PM...) cho các phiếu mượn tạo trước khi có trường maPhieu.
// Mặc định chạy thử; thêm --execute để ghi vào database. Cấp theo thứ tự thời gian tạo.
const mongoose = require("mongoose");
const PhieuMuon = require("../models/PhieuMuon");
const generateBusinessCode = require("../utils/generateBusinessCode");

const execute = process.argv.includes("--execute");

// Cấp mã phiếu (PMxxx) cho các phiếu mượn cũ chưa có mã, theo thứ tự ngày tạo.
async function migrateLoanCodes() {
    await mongoose.connect(mongoUri());

    const missing = await PhieuMuon.find({ $or: [{ maPhieu: null }, { maPhieu: { $exists: false } }] })
        .sort({ createdAt: 1, _id: 1 })
        .select("_id")
        .lean();
    console.log(JSON.stringify({ mode: execute ? "execute" : "dry-run", phieuChuaCoMa: missing.length }, null, 2));
    if (!execute) return;

    for (const header of missing) {
        await PhieuMuon.updateOne(
            { _id: header._id, $or: [{ maPhieu: null }, { maPhieu: { $exists: false } }] },
            { $set: { maPhieu: await generateBusinessCode("phieuMuon", "PM") } }
        );
    }
    await PhieuMuon.createIndexes();
    console.log(`Đã cấp mã cho ${missing.length} phiếu mượn.`);
}

migrateLoanCodes()
    .catch(error => {
        console.error("Không thể cấp mã phiếu mượn:", error.message);
        process.exitCode = 1;
    })
    .finally(() => mongoose.disconnect());
