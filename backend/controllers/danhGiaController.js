// Đánh giá sách: độc giả đã mượn sách thì chấm sao/bình luận; thủ thư ẩn/hiện, admin xóa.
const mongoose = require("mongoose");
const DanhGia = require("../models/DanhGia");
const Sach = require("../models/Sach");
const { refreshBookRating, hasBorrowed } = require("../utils/reviews");
const { notifyReader } = require("../utils/notifications");

const MAX_COMMENT_LENGTH = 1000;
const MAX_PAGE_SIZE = 50;

// Họ tên người đánh giá để hiển thị (đánh giá đã populate docGiaId).
function reviewerName(review) {
    const docGia = review.docGiaId;
    if (!docGia || typeof docGia !== "object") return "Độc giả";
    return `${docGia.hoLot || ""} ${docGia.ten || ""}`.trim() || "Độc giả";
}

// Đánh giá trả về cho trang chi tiết sách: không kèm id độc giả, chỉ họ tên và cờ "của tôi".
function toPublicReview(review, docGiaId) {
    const ownerId = review.docGiaId && review.docGiaId._id ? review.docGiaId._id : review.docGiaId;
    return {
        _id: review._id,
        soSao: review.soSao,
        binhLuan: review.binhLuan,
        createdAt: review.createdAt,
        updatedAt: review.updatedAt,
        nguoiDanhGia: reviewerName(review),
        laCuaToi: Boolean(docGiaId) && String(ownerId) === String(docGiaId)
    };
}

// Kiểm tra số sao (số nguyên 1–5) và bình luận (tối đa 1000 ký tự); trả về { error } hoặc dữ liệu đã chuẩn hóa.
function validateReview(body) {
    const soSao = Number(body && body.soSao);
    if (!Number.isInteger(soSao) || soSao < 1 || soSao > 5) {
        return { error: "Số sao phải là số nguyên từ 1 đến 5" };
    }
    const raw = body && body.binhLuan;
    if (raw !== undefined && raw !== null && typeof raw !== "string") {
        return { error: "Bình luận không hợp lệ" };
    }
    const binhLuan = typeof raw === "string" ? raw.trim() : "";
    if (binhLuan.length > MAX_COMMENT_LENGTH) {
        return { error: `Bình luận tối đa ${MAX_COMMENT_LENGTH} ký tự` };
    }
    return { soSao, binhLuan };
}

// GET /api/sach/:id/danh-gia (công khai): điểm trung bình và danh sách đánh giá đang hiển thị, có phân trang.
// Độc giả đã đăng nhập nhận thêm đánh giá của chính mình (cuaToi) và có được đánh giá hay không (coTheDanhGia).
async function forBook(req, res) {
    if (!mongoose.isValidObjectId(req.params.id)) {
        return res.status(404).json({ message: "Không tìm thấy sách" });
    }
    try {
        const sach = await Sach.findById(req.params.id).select("diemTrungBinh soDanhGia").lean();
        if (!sach) return res.status(404).json({ message: "Không tìm thấy sách" });

        const page = Math.max(1, Number.parseInt(req.query.page, 10) || 1);
        const limit = Math.min(MAX_PAGE_SIZE, Math.max(1, Number.parseInt(req.query.limit, 10) || 10));
        const filter = { sachId: sach._id, an: false };
        const [items, total] = await Promise.all([
            DanhGia.find(filter)
                .populate("docGiaId", "hoLot ten")
                .sort({ updatedAt: -1, _id: -1 })
                .skip((page - 1) * limit)
                .limit(limit)
                .lean(),
            DanhGia.countDocuments(filter)
        ]);

        const docGiaId = req.account && req.account.vaiTro === "docgia" ? req.account.docGiaId : null;
        let cuaToi = null;
        let coTheDanhGia = false;
        if (docGiaId) {
            const mine = await DanhGia.findOne({ sachId: sach._id, docGiaId }).populate("docGiaId", "hoLot ten").lean();
            cuaToi = mine ? { ...toPublicReview(mine, docGiaId), an: mine.an, lyDoAn: mine.lyDoAn } : null;
            coTheDanhGia = Boolean(mine) || await hasBorrowed(docGiaId, sach._id);
        }

        return res.json({
            diemTrungBinh: sach.diemTrungBinh || 0,
            soDanhGia: sach.soDanhGia || 0,
            items: items.map(item => toPublicReview(item, docGiaId)),
            total,
            page,
            limit,
            totalPages: Math.ceil(total / limit),
            cuaToi,
            coTheDanhGia
        });
    } catch (error) {
        return res.status(500).json({ message: "Không thể tải đánh giá", error: error.message });
    }
}

// PUT /api/sach/:id/danh-gia: độc giả viết hoặc sửa đánh giá của mình (chỉ khi đã từng mượn sách này).
// Đánh giá đã bị thủ thư ẩn thì vẫn sửa được nhưng vẫn bị ẩn cho đến khi thủ thư hiện lại.
async function saveMine(req, res) {
    if (!req.account.docGiaId) {
        return res.status(403).json({ message: "Tài khoản chưa liên kết hồ sơ độc giả" });
    }
    if (!mongoose.isValidObjectId(req.params.id)) {
        return res.status(404).json({ message: "Không tìm thấy sách" });
    }
    const review = validateReview(req.body);
    if (review.error) return res.status(400).json({ message: review.error });

    try {
        if (!await Sach.exists({ _id: req.params.id })) {
            return res.status(404).json({ message: "Không tìm thấy sách" });
        }
        const filter = { sachId: req.params.id, docGiaId: req.account.docGiaId };
        const existing = await DanhGia.exists(filter);
        if (!existing && !await hasBorrowed(req.account.docGiaId, req.params.id)) {
            return res.status(403).json({ message: "Bạn chỉ có thể đánh giá sách đã từng mượn" });
        }

        const saved = await DanhGia.findOneAndUpdate(
            filter,
            { $set: { soSao: review.soSao, binhLuan: review.binhLuan } },
            { upsert: true, returnDocument: "after", runValidators: true, setDefaultsOnInsert: true }
        );
        const rating = await refreshBookRating(req.params.id);
        return res.status(existing ? 200 : 201).json({ danhGia: saved, ...rating });
    } catch (error) {
        // Hai lần gửi cùng lúc có thể cùng tạo mới: lần sau vướng unique index, báo người dùng gửi lại.
        if (error.code === 11000) {
            return res.status(409).json({ message: "Đánh giá vừa được lưu bởi một thao tác khác, vui lòng thử lại" });
        }
        return res.status(500).json({ message: "Không thể lưu đánh giá", error: error.message });
    }
}

// DELETE /api/sach/:id/danh-gia: độc giả xóa đánh giá của chính mình.
async function removeMine(req, res) {
    if (!req.account.docGiaId) {
        return res.status(403).json({ message: "Tài khoản chưa liên kết hồ sơ độc giả" });
    }
    if (!mongoose.isValidObjectId(req.params.id)) {
        return res.status(404).json({ message: "Không tìm thấy đánh giá" });
    }
    try {
        const deleted = await DanhGia.findOneAndDelete({ sachId: req.params.id, docGiaId: req.account.docGiaId });
        if (!deleted) return res.status(404).json({ message: "Bạn chưa đánh giá sách này" });
        const rating = await refreshBookRating(req.params.id);
        return res.json({ message: "Đã xóa đánh giá", ...rating });
    } catch (error) {
        return res.status(500).json({ message: "Không thể xóa đánh giá", error: error.message });
    }
}

// GET /api/danh-gia (thủ thư/admin): mọi đánh giá, mới nhất trước. Lọc trangThai=hienThi|an, sachId.
async function list(req, res) {
    try {
        const filter = {};
        if (req.query.trangThai === "hienThi") filter.an = false;
        if (req.query.trangThai === "an") filter.an = true;
        if (typeof req.query.sachId === "string" && req.query.sachId) {
            if (!mongoose.isValidObjectId(req.query.sachId)) {
                return res.status(400).json({ message: "Mã sách không hợp lệ" });
            }
            filter.sachId = req.query.sachId;
        }
        const items = await DanhGia.find(filter)
            .populate("sachId", "maSach tenSach anhBia")
            .populate("docGiaId", "maDocGia hoLot ten")
            .sort({ updatedAt: -1, _id: -1 })
            .limit(500)
            .lean();
        return res.json(items);
    } catch (error) {
        return res.status(500).json({ message: "Không thể tải danh sách đánh giá", error: error.message });
    }
}

// PUT /api/danh-gia/:id/an (thủ thư/admin): ẩn đánh giá vi phạm (kèm lý do, báo cho độc giả) hoặc hiện lại.
async function setHidden(req, res) {
    const an = req.body && req.body.an;
    if (typeof an !== "boolean") {
        return res.status(400).json({ message: "Trường an phải là true hoặc false" });
    }
    const lyDoAn = typeof req.body.lyDoAn === "string" ? req.body.lyDoAn.trim() : "";
    if (an && (!lyDoAn || lyDoAn.length > 300)) {
        return res.status(400).json({ message: "Lý do ẩn là bắt buộc và tối đa 300 ký tự" });
    }
    if (!mongoose.isValidObjectId(req.params.id)) {
        return res.status(404).json({ message: "Không tìm thấy đánh giá" });
    }
    try {
        const review = await DanhGia.findByIdAndUpdate(
            req.params.id,
            { $set: an
                ? { an: true, lyDoAn, nguoiAnId: req.account._id }
                : { an: false, lyDoAn: null, nguoiAnId: null } },
            { returnDocument: "after", runValidators: true }
        ).populate("sachId", "tenSach");
        if (!review) return res.status(404).json({ message: "Không tìm thấy đánh giá" });

        await refreshBookRating(review.sachId._id);
        await notifyReader(review.docGiaId, an
            ? {
                loai: "danhGia",
                tieuDe: "Đánh giá của bạn đã bị ẩn",
                noiDung: `Đánh giá về "${review.sachId.tenSach}" đã bị ẩn. Lý do: ${lyDoAn}`
            }
            : {
                loai: "danhGia",
                tieuDe: "Đánh giá của bạn đã được hiển thị lại",
                noiDung: `Đánh giá về "${review.sachId.tenSach}" đã được hiển thị lại.`
            });
        return res.json(review);
    } catch (error) {
        return res.status(500).json({ message: "Không thể cập nhật đánh giá", error: error.message });
    }
}

// DELETE /api/danh-gia/:id: chỉ admin được xóa đánh giá của độc giả.
async function remove(req, res) {
    if (!mongoose.isValidObjectId(req.params.id)) {
        return res.status(404).json({ message: "Không tìm thấy đánh giá" });
    }
    try {
        const deleted = await DanhGia.findByIdAndDelete(req.params.id);
        if (!deleted) return res.status(404).json({ message: "Không tìm thấy đánh giá" });
        await refreshBookRating(deleted.sachId);
        return res.json({ message: "Đã xóa đánh giá" });
    } catch (error) {
        return res.status(500).json({ message: "Không thể xóa đánh giá", error: error.message });
    }
}

module.exports = { forBook, saveMine, removeMine, list, setHidden, remove };
