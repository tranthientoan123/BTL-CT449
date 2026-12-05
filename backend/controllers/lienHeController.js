// Liên hệ/góp ý của độc giả gửi thư viện và phản hồi của thủ thư.
const mongoose = require("mongoose");
const LienHe = require("../models/LienHe");
const DocGia = require("../models/DocGia");
const { notifyAccounts, notifyStaff } = require("../utils/notifications");

const CHU_DE = ["gopY", "hoiDap", "muonTra", "taiKhoan", "khac"];
const MAX_PER_HOUR = 5;

// POST /api/lien-he: độc giả gửi liên hệ. Họ tên / email / điện thoại lấy từ hồ sơ để thư viện liên lạc lại.
async function create(req, res) {
    const body = req.body || {};
    const tieuDe = typeof body.tieuDe === "string" ? body.tieuDe.trim() : "";
    const noiDung = typeof body.noiDung === "string" ? body.noiDung.trim() : "";
    const chuDe = CHU_DE.includes(body.chuDe) ? body.chuDe : "khac";
    if (!tieuDe || tieuDe.length > 200) {
        return res.status(400).json({ message: "Tiêu đề là bắt buộc và tối đa 200 ký tự" });
    }
    if (noiDung.length < 10 || noiDung.length > 3000) {
        return res.status(400).json({ message: "Nội dung cần từ 10 đến 3000 ký tự" });
    }

    try {
        const recent = await LienHe.countDocuments({
            taiKhoanId: req.account._id,
            createdAt: { $gt: new Date(Date.now() - 60 * 60 * 1000) }
        });
        if (recent >= MAX_PER_HOUR) {
            return res.status(429).json({ message: "Bạn đã gửi quá nhiều tin nhắn, vui lòng thử lại sau" });
        }

        const docGia = req.account.docGiaId
            ? await DocGia.findById(req.account.docGiaId).select("hoLot ten dienThoai email").lean()
            : null;
        const lienHe = await LienHe.create({
            taiKhoanId: req.account._id,
            hoTen: docGia ? `${docGia.hoLot} ${docGia.ten}`.trim() : null,
            email: req.account.email || docGia?.email || null,
            soDienThoai: req.account.soDienThoai || docGia?.dienThoai || null,
            chuDe,
            tieuDe,
            noiDung
        });
        await notifyStaff({
            loai: "lienHe",
            tieuDe: "Có liên hệ mới từ độc giả",
            noiDung: `${lienHe.hoTen || "Độc giả"}: ${tieuDe}`
        });
        return res.status(201).json(lienHe);
    } catch (error) {
        return res.status(500).json({ message: "Không thể gửi liên hệ", error: error.message });
    }
}

// GET /api/lien-he/cua-toi: 50 liên hệ gần nhất mà tài khoản đang đăng nhập đã gửi.
async function mine(req, res) {
    try {
        const items = await LienHe.find({ taiKhoanId: req.account._id }).sort({ createdAt: -1 }).limit(50).lean();
        return res.json(items);
    } catch (error) {
        return res.status(500).json({ message: "Không thể tải liên hệ", error: error.message });
    }
}

// GET /api/lien-he (thủ thư/admin): danh sách liên hệ, lọc trangThai=moi|daPhanHoi.
async function list(req, res) {
    try {
        const filter = {};
        if (["moi", "daPhanHoi"].includes(req.query.trangThai)) filter.trangThai = req.query.trangThai;
        const items = await LienHe.find(filter).sort({ createdAt: -1 }).limit(500).lean();
        return res.json(items);
    } catch (error) {
        return res.status(500).json({ message: "Không thể tải liên hệ", error: error.message });
    }
}

// PUT /api/lien-he/:id/phan-hoi: nhân viên trả lời liên hệ và gửi thông báo cho người gửi.
async function reply(req, res) {
    const phanHoi = typeof req.body?.phanHoi === "string" ? req.body.phanHoi.trim() : "";
    if (!phanHoi || phanHoi.length > 3000) {
        return res.status(400).json({ message: "Nội dung phản hồi là bắt buộc và tối đa 3000 ký tự" });
    }
    if (!mongoose.isValidObjectId(req.params.id)) {
        return res.status(404).json({ message: "Không tìm thấy liên hệ" });
    }
    try {
        const lienHe = await LienHe.findByIdAndUpdate(
            req.params.id,
            { $set: { phanHoi, trangThai: "daPhanHoi", nguoiPhanHoiId: req.account._id, ngayPhanHoi: new Date() } },
            { returnDocument: "after", runValidators: true }
        );
        if (!lienHe) return res.status(404).json({ message: "Không tìm thấy liên hệ" });
        await notifyAccounts([lienHe.taiKhoanId], {
            loai: "lienHe",
            tieuDe: `Thư viện đã phản hồi: ${lienHe.tieuDe}`,
            noiDung: phanHoi.length > 300 ? `${phanHoi.slice(0, 300)}…` : phanHoi
        });
        return res.json(lienHe);
    } catch (error) {
        return res.status(500).json({ message: "Không thể gửi phản hồi", error: error.message });
    }
}

// DELETE /api/lien-he/:id: chỉ admin được xóa.
async function remove(req, res) {
    if (!mongoose.isValidObjectId(req.params.id)) {
        return res.status(404).json({ message: "Không tìm thấy liên hệ" });
    }
    try {
        const deleted = await LienHe.findByIdAndDelete(req.params.id);
        if (!deleted) return res.status(404).json({ message: "Không tìm thấy liên hệ" });
        return res.json({ message: "Đã xóa liên hệ" });
    } catch (error) {
        return res.status(500).json({ message: "Không thể xóa liên hệ", error: error.message });
    }
}

module.exports = { create, mine, list, reply, remove };
