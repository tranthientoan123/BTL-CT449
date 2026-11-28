const mongoose = require("mongoose");
const ChiTietMuon = require("../models/ChiTietMuon");

// soQuyen là số quyển đang nằm trong kho (giảm khi giao sách, tăng khi trả).
// Phiếu đã duyệt nhưng chưa nhận sách là "đặt trước": giữ chỗ trên số quyển trong kho.
const RESERVED_FILTER = { trangThaiDuyet: "daDuyet", ngayNhan: null, ngayTra: null };
const ON_LOAN_FILTER = { ngayNhan: { $ne: null }, ngayTra: null };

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

function countReservations(sachIds, { excludeDetailId } = {}) {
    const filter = { ...RESERVED_FILTER };
    if (excludeDetailId) {
        filter._id = { $ne: new mongoose.Types.ObjectId(String(excludeDetailId)) };
    }
    return countBySach(filter, sachIds);
}

function countActiveLoans(sachIds) {
    return countBySach(ON_LOAN_FILTER, sachIds);
}

module.exports = { countReservations, countActiveLoans, RESERVED_FILTER };
