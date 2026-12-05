// Tủ sách cá nhân (My Shelf) của độc giả: danh sách sách muốn đọc, lưu trong hồ sơ DocGia.
const mongoose = require("mongoose");
const DocGia = require("../models/DocGia");
const Sach = require("../models/Sach");
const { withAvailability } = require("../utils/bookAvailability");

const MAX_TU_SACH = 100;

// Các thao tác tủ sách chỉ dành cho tài khoản có hồ sơ độc giả; trả 403 nếu chưa liên kết.
function requireReaderProfile(req, res) {
    if (req.account.docGiaId) return true;
    res.status(403).json({ message: "Tài khoản chưa liên kết hồ sơ độc giả" });
    return false;
}

// GET /api/tu-sach: các sách trong tủ sách của độc giả (mới thêm trước), kèm số quyển còn có thể mượn.
async function list(req, res) {
    if (!requireReaderProfile(req, res)) return;
    try {
        const docGia = await DocGia.findById(req.account.docGiaId).select("tuSach").lean();
        if (!docGia) return res.status(404).json({ message: "Không tìm thấy hồ sơ độc giả" });
        const ids = [...(docGia.tuSach || [])].reverse();
        const books = await Sach.find({ _id: { $in: ids } })
            .populate("nhaXuatBanId", "maNXB tenNXB")
            .lean();
        // Giữ đúng thứ tự trong tủ sách (find với $in không giữ thứ tự).
        const byId = new Map(books.map(book => [String(book._id), book]));
        const ordered = ids.map(id => byId.get(String(id))).filter(Boolean);
        return res.json(await withAvailability(ordered));
    } catch (error) {
        return res.status(500).json({ message: "Không thể tải tủ sách", error: error.message });
    }
}

// POST /api/tu-sach/:sachId: thêm sách vào tủ sách (thêm lại sách đã có thì không đổi gì).
async function add(req, res) {
    if (!requireReaderProfile(req, res)) return;
    if (!mongoose.isValidObjectId(req.params.sachId)) {
        return res.status(404).json({ message: "Không tìm thấy sách" });
    }
    try {
        if (!await Sach.exists({ _id: req.params.sachId })) {
            return res.status(404).json({ message: "Không tìm thấy sách" });
        }
        const sachId = new mongoose.Types.ObjectId(String(req.params.sachId));
        // Một lệnh có điều kiện: chưa có sách này và tủ chưa đầy, để hai lần bấm cùng lúc không vượt giới hạn.
        const updated = await DocGia.findOneAndUpdate(
            {
                _id: req.account.docGiaId,
                tuSach: { $ne: sachId },
                $expr: { $lt: [{ $size: { $ifNull: ["$tuSach", []] } }, MAX_TU_SACH] }
            },
            { $push: { tuSach: sachId } },
            { returnDocument: "after" }
        ).select("tuSach").lean();
        if (updated) {
            return res.status(201).json({ message: "Đã thêm vào tủ sách", tuSach: updated.tuSach });
        }

        const docGia = await DocGia.findById(req.account.docGiaId).select("tuSach").lean();
        if (!docGia) return res.status(404).json({ message: "Không tìm thấy hồ sơ độc giả" });
        if ((docGia.tuSach || []).some(id => String(id) === String(sachId))) {
            return res.json({ message: "Sách đã có trong tủ sách", tuSach: docGia.tuSach });
        }
        return res.status(409).json({ message: `Tủ sách tối đa ${MAX_TU_SACH} cuốn; hãy bỏ bớt sách cũ` });
    } catch (error) {
        return res.status(500).json({ message: "Không thể thêm vào tủ sách", error: error.message });
    }
}

// DELETE /api/tu-sach/:sachId: bỏ sách khỏi tủ sách.
async function remove(req, res) {
    if (!requireReaderProfile(req, res)) return;
    if (!mongoose.isValidObjectId(req.params.sachId)) {
        return res.status(404).json({ message: "Sách không có trong tủ sách" });
    }
    try {
        const sachId = new mongoose.Types.ObjectId(String(req.params.sachId));
        const updated = await DocGia.findOneAndUpdate(
            { _id: req.account.docGiaId, tuSach: sachId },
            { $pull: { tuSach: sachId } },
            { returnDocument: "after" }
        ).select("tuSach").lean();
        if (!updated) return res.status(404).json({ message: "Sách không có trong tủ sách" });
        return res.json({ message: "Đã bỏ khỏi tủ sách", tuSach: updated.tuSach });
    } catch (error) {
        return res.status(500).json({ message: "Không thể cập nhật tủ sách", error: error.message });
    }
}

module.exports = { list, add, remove };
