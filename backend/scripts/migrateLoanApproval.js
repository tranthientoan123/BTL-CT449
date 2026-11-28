const { loadEnv, mongoUri } = require("../utils/env");
loadEnv();

const mongoose = require("mongoose");
const ChiTietMuon = require("../models/ChiTietMuon");

const execute = process.argv.includes("--execute");
const missingApproval = {
    $or: [
        { trangThaiDuyet: { $exists: false } },
        { trangThaiDuyet: null }
    ]
};
const missingRenewalCount = {
    $or: [
        { soLanGiaHan: { $exists: false } },
        { soLanGiaHan: null }
    ]
};

// Thêm trạng thái duyệt và số lần gia hạn cho các chi tiết mượn tạo trước khi có chức năng duyệt.
async function migrateLoanApproval() {
    await mongoose.connect(
        mongoUri()
    );

    const [detailCount, approvalCount, renewalCount] = await Promise.all([
        ChiTietMuon.collection.countDocuments({}),
        ChiTietMuon.collection.countDocuments(missingApproval),
        ChiTietMuon.collection.countDocuments(missingRenewalCount)
    ]);

    console.log(JSON.stringify({
        mode: execute ? "execute" : "dry-run",
        existingDetails: detailCount,
        detailsToMarkApproved: approvalCount,
        renewalCountsToInitialize: renewalCount,
        existingDetailsWillBePreserved: true
    }, null, 2));

    if (!execute) {
        return;
    }

    const [approvalResult, renewalResult] = await Promise.all([
        ChiTietMuon.collection.updateMany(
            missingApproval,
            { $set: { trangThaiDuyet: "daDuyet" } }
        ),
        ChiTietMuon.collection.updateMany(
            missingRenewalCount,
            { $set: { soLanGiaHan: 0 } }
        )
    ]);
    const [uninitializedApproval, uninitializedRenewal] = await Promise.all([
        ChiTietMuon.collection.countDocuments({
            ...missingApproval
        }),
        ChiTietMuon.collection.countDocuments({
            ...missingRenewalCount
        })
    ]);

    if (uninitializedApproval || uninitializedRenewal) {
        throw new Error(
            `Kiểm tra sau cập nhật thất bại: còn ${uninitializedApproval} trạng thái duyệt và ${uninitializedRenewal} số lần gia hạn chưa khởi tạo.`
        );
    }

    console.log(
        `Đã đánh dấu ${approvalResult.modifiedCount} chi tiết cũ đã duyệt và khởi tạo ${renewalResult.modifiedCount} bộ đếm gia hạn.`
    );
}

migrateLoanApproval()
    .catch(error => {
        console.error("Không thể cập nhật trạng thái phiếu mượn:", error.message);
        process.exitCode = 1;
    })
    .finally(() => mongoose.disconnect());
