// Thông báo trong ứng dụng: xem, đánh dấu đã đọc, gửi thông báo chung.
const mongoose = require("mongoose");
const ThongBao = require("../models/ThongBao");
const { notifyGroup, GROUPS } = require("../utils/notifications");

// GET /api/thong-bao: thông báo của tài khoản đang đăng nhập (mới nhất trước) kèm số chưa đọc.
async function getMine(req, res) {
    try {
        const limit = Math.min(100, Math.max(1, Number.parseInt(req.query.limit, 10) || 30));
        const filter = { taiKhoanId: req.account._id };
        if (req.query.chuaDoc === "true") filter.daDoc = false;

        const [items, chuaDoc] = await Promise.all([
            ThongBao.find(filter).sort({ createdAt: -1, _id: -1 }).limit(limit).lean(),
            ThongBao.countDocuments({ taiKhoanId: req.account._id, daDoc: false })
        ]);
        return res.json({ items, chuaDoc });
    } catch (error) {
        return res.status(500).json({ message: "Không thể tải thông báo", error: error.message });
    }
}

// PUT /api/thong-bao/:id/da-doc: đánh dấu đã đọc một thông báo của chính mình.
async function markRead(req, res) {
    if (!mongoose.isValidObjectId(req.params.id)) {
        return res.status(404).json({ message: "Không tìm thấy thông báo" });
    }
    try {
        const thongBao = await ThongBao.findOneAndUpdate(
            { _id: req.params.id, taiKhoanId: req.account._id },
            { $set: { daDoc: true } },
            { returnDocument: "after" }
        );
        if (!thongBao) return res.status(404).json({ message: "Không tìm thấy thông báo" });
        return res.json(thongBao);
    } catch (error) {
        return res.status(500).json({ message: "Không thể cập nhật thông báo", error: error.message });
    }
}

// PUT /api/thong-bao/da-doc-tat-ca: đánh dấu đã đọc mọi thông báo của chính mình.
async function markAllRead(req, res) {
    try {
        const result = await ThongBao.updateMany(
            { taiKhoanId: req.account._id, daDoc: false },
            { $set: { daDoc: true } }
        );
        return res.json({ message: "Đã đánh dấu tất cả là đã đọc", soLuong: result.modifiedCount });
    } catch (error) {
        return res.status(500).json({ message: "Không thể cập nhật thông báo", error: error.message });
    }
}

// POST /api/thong-bao (thủ thư/admin): gửi thông báo chung đến một nhóm: docgia, nhanvien hoặc tatca.
async function broadcast(req, res) {
    const body = req.body || {};
    const tieuDe = typeof body.tieuDe === "string" ? body.tieuDe.trim() : "";
    const noiDung = typeof body.noiDung === "string" ? body.noiDung.trim() : "";
    if (!GROUPS.includes(body.nhom)) {
        return res.status(400).json({ message: `Nhóm nhận phải là một trong: ${GROUPS.join(", ")}` });
    }
    if (!tieuDe || tieuDe.length > 200) {
        return res.status(400).json({ message: "Tiêu đề là bắt buộc và tối đa 200 ký tự" });
    }
    if (!noiDung || noiDung.length > 2000) {
        return res.status(400).json({ message: "Nội dung là bắt buộc và tối đa 2000 ký tự" });
    }

    try {
        const soLuong = await notifyGroup(body.nhom, { loai: "heThong", tieuDe, noiDung });
        return res.status(201).json({ message: `Đã gửi thông báo đến ${soLuong} tài khoản`, soLuong });
    } catch (error) {
        return res.status(500).json({ message: "Không thể gửi thông báo", error: error.message });
    }
}

module.exports = { getMine, markRead, markAllRead, broadcast };
