const mongoose = require("mongoose");
const ChiTietMuon = require("../models/ChiTietMuon");

// soQuyen là số quyển đang nằm trong kho (giảm khi giao sách, tăng khi trả).
// Phiếu đã duyệt nhưng chưa nhận sách là "đặt trước": giữ chỗ trên số quyển trong kho.
const RESERVED_FILTER = { trangThaiDuyet: "daDuyet", ngayNhan: null, ngayTra: null };
const ON_LOAN_FILTER = { ngayNhan: { $ne: null }, ngayTra: null };

// Đếm số chi tiết mượn thỏa `filter` theo từng sách; trả về Map(id sách → số lượng).
async function countBySach(filter, sachIds) {
    const match = { ...filter };
    if (sachIds) {
        match.sachId = { $in: sachIds.map(id => new mongoose.Types.ObjectId(String(id))) };
    }
    const rows = await ChiTietMuon.aggregate([
        { $match: match },
        { $group: { _id: "$sachId", count: { $sum: 1 } } }
    ]);
    return new Map(rows.map(row => [String(row._id), row.count]));
}

// Số quyển đang được giữ chỗ (đã duyệt, chưa nhận) của từng sách.
// excludeDetailId: bỏ qua chính phiếu đang được duyệt.
function countReservations(sachIds, { excludeDetailId } = {}) {
    const filter = { ...RESERVED_FILTER };
    if (excludeDetailId) {
        filter._id = { $ne: new mongoose.Types.ObjectId(String(excludeDetailId)) };
    }
    return countBySach(filter, sachIds);
}

// Số quyển đang được độc giả mượn (đã nhận, chưa trả) của từng sách.
function countActiveLoans(sachIds) {
    return countBySach(ON_LOAN_FILTER, sachIds);
}

module.exports = { countReservations, countActiveLoans, RESERVED_FILTER };
