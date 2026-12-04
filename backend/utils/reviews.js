// Hàm dùng chung cho đánh giá sách: tính lại điểm trung bình và dọn đánh giá khi xóa sách/độc giả.
const mongoose = require("mongoose");
const DanhGia = require("../models/DanhGia");
const Sach = require("../models/Sach");
const PhieuMuon = require("../models/PhieuMuon");
const ChiTietMuon = require("../models/ChiTietMuon");

// Tính lại điểm trung bình và số đánh giá (chỉ đánh giá không bị ẩn) rồi lưu vào sách.
async function refreshBookRating(sachId) {
    const [row] = await DanhGia.aggregate([
        { $match: { sachId: new mongoose.Types.ObjectId(String(sachId)), an: false } },
        { $group: { _id: null, trungBinh: { $avg: "$soSao" }, soLuong: { $sum: 1 } } }
    ]);
    const diemTrungBinh = row ? Math.round(row.trungBinh * 10) / 10 : 0;
    const soDanhGia = row ? row.soLuong : 0;
    await Sach.updateOne({ _id: sachId }, { $set: { diemTrungBinh, soDanhGia } });
    return { diemTrungBinh, soDanhGia };
}

// Độc giả được đánh giá một sách khi đã từng nhận sách đó (đã mượn, kể cả đã trả).
async function hasBorrowed(docGiaId, sachId) {
    const headers = await PhieuMuon.find({ docGiaId }).select("_id").lean();
    if (!headers.length) return false;
    return Boolean(await ChiTietMuon.exists({
        phieuMuonId: { $in: headers.map(header => header._id) },
        sachId,
        ngayNhan: { $ne: null }
    }));
}

// Xóa toàn bộ đánh giá của một sách (dùng khi xóa sách).
async function removeBookReviews(sachId) {
    await DanhGia.deleteMany({ sachId });
}

// Xóa toàn bộ đánh giá của một độc giả rồi tính lại điểm các sách liên quan (dùng khi xóa hồ sơ độc giả).
async function removeReaderReviews(docGiaId) {
    const sachIds = await DanhGia.distinct("sachId", { docGiaId });
    if (!sachIds.length) return;
    await DanhGia.deleteMany({ docGiaId });
    for (const sachId of sachIds) await refreshBookRating(sachId);
}

module.exports = { refreshBookRating, hasBorrowed, removeBookReviews, removeReaderReviews };
