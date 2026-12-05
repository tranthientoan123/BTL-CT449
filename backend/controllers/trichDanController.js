// Trích dẫn hay từ sách: trích dẫn của ngày cho trang chủ độc giả và trang quản lý trích dẫn.
const mongoose = require("mongoose");
const TrichDan = require("../models/TrichDan");
const { escapeRegex } = require("../utils/sanitize");

const MAX_PAGE_SIZE = 50;
const MILLISECONDS_PER_DAY = 24 * 60 * 60 * 1000;
const NOT_FOUND = { message: "Không tìm thấy trích dẫn" };

// Thủ thư/admin xem được cả trích dẫn đang ẩn.
function isStaff(account) {
    return Boolean(account) && ["admin", "nhanvien"].includes(account.vaiTro);
}

// Lấy và kiểm tra các trường trích dẫn từ body; trả về { error } hoặc dữ liệu đã chuẩn hóa.
function pickQuoteFields(body) {
    body = body || {};
    const text = (value, max, label) => {
        if (value === undefined || value === null || value === "") return { value: null };
        if (typeof value !== "string") return { error: `${label} không hợp lệ` };
        const trimmed = value.trim();
        if (trimmed.length > max) return { error: `${label} tối đa ${max} ký tự` };
        return { value: trimmed || null };
    };
    const noiDung = text(body.noiDung, 500, "Nội dung");
    if (noiDung.error) return noiDung;
    if (!noiDung.value) return { error: "Nội dung trích dẫn là bắt buộc" };
    const tacGia = text(body.tacGia, 100, "Tác giả");
    if (tacGia.error) return tacGia;
    const nguon = text(body.nguon, 200, "Nguồn");
    if (nguon.error) return nguon;
    if (body.hienThi !== undefined && typeof body.hienThi !== "boolean") {
        return { error: "Trường hienThi phải là true hoặc false" };
    }
    const values = { noiDung: noiDung.value, tacGia: tacGia.value, nguon: nguon.value };
    if (typeof body.hienThi === "boolean") values.hienThi = body.hienThi;
    return { values };
}

// GET /api/trich-dan (công khai): trích dẫn đang hiển thị, tìm theo q (nội dung/tác giả), mới nhất trước.
// Thủ thư/admin gửi tatCa=true để lấy cả trích dẫn đang ẩn.
// Không truyền page: trả về mảng; có page: trả về { items, total, page, limit, totalPages }.
async function list(req, res) {
    try {
        const filter = {};
        if (!(req.query.tatCa === "true" && isStaff(req.account))) filter.hienThi = true;
        const q = typeof req.query.q === "string" ? req.query.q.trim().slice(0, 100) : "";
        if (q) {
            const pattern = new RegExp(escapeRegex(q), "i");
            filter.$or = [{ noiDung: pattern }, { tacGia: pattern }, { nguon: pattern }];
        }
        const query = TrichDan.find(filter).sort({ createdAt: -1, _id: -1 }).lean();
        if (req.query.page === undefined) {
            return res.json(await query);
        }

        const page = Math.max(1, Number.parseInt(req.query.page, 10) || 1);
        const limit = Math.min(MAX_PAGE_SIZE, Math.max(1, Number.parseInt(req.query.limit, 10) || 12));
        const [items, total] = await Promise.all([
            query.skip((page - 1) * limit).limit(limit),
            TrichDan.countDocuments(filter)
        ]);
        return res.json({ items, total, page, limit, totalPages: Math.ceil(total / limit) });
    } catch (error) {
        return res.status(500).json({ message: "Không thể tải trích dẫn", error: error.message });
    }
}

// Số thứ tự của ngày theo lịch (giờ máy chủ): cùng một ngày luôn ra cùng một số.
function dayNumber(date = new Date()) {
    return Math.floor(Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()) / MILLISECONDS_PER_DAY);
}

// GET /api/trich-dan/hom-nay (công khai): trích dẫn của ngày hôm nay (mọi người thấy cùng một câu,
// đổi mỗi ngày); ngauNhien=true lấy ngẫu nhiên một câu. Chưa có trích dẫn nào thì trả về null.
async function today(req, res) {
    try {
        const filter = { hienThi: true };
        const total = await TrichDan.countDocuments(filter);
        if (!total) return res.json(null);
        const index = req.query.ngauNhien === "true"
            ? Math.floor(Math.random() * total)
            : dayNumber() % total;
        const [quote] = await TrichDan.find(filter).sort({ createdAt: 1, _id: 1 }).skip(index).limit(1).lean();
        return res.json(quote || null);
    } catch (error) {
        return res.status(500).json({ message: "Không thể tải trích dẫn", error: error.message });
    }
}

// POST /api/trich-dan (thủ thư/admin): thêm trích dẫn.
async function create(req, res) {
    const result = pickQuoteFields(req.body);
    if (result.error) return res.status(400).json({ message: result.error });
    try {
        const quote = await TrichDan.create(result.values);
        return res.status(201).json(quote);
    } catch (error) {
        return res.status(400).json({ message: "Không thể thêm trích dẫn", error: error.message });
    }
}

// PUT /api/trich-dan/:id (thủ thư/admin): sửa nội dung, tác giả, nguồn hoặc ẩn/hiện trích dẫn.
async function update(req, res) {
    if (!mongoose.isValidObjectId(req.params.id)) return res.status(404).json(NOT_FOUND);
    const result = pickQuoteFields(req.body);
    if (result.error) return res.status(400).json({ message: result.error });
    try {
        const quote = await TrichDan.findByIdAndUpdate(
            req.params.id,
            { $set: result.values },
            { returnDocument: "after", runValidators: true }
        );
        if (!quote) return res.status(404).json(NOT_FOUND);
        return res.json(quote);
    } catch (error) {
        return res.status(400).json({ message: "Không thể cập nhật trích dẫn", error: error.message });
    }
}

// DELETE /api/trich-dan/:id: chỉ admin được xóa.
async function remove(req, res) {
    if (!mongoose.isValidObjectId(req.params.id)) return res.status(404).json(NOT_FOUND);
    try {
        const deleted = await TrichDan.findByIdAndDelete(req.params.id);
        if (!deleted) return res.status(404).json(NOT_FOUND);
        return res.json({ message: "Đã xóa trích dẫn" });
    } catch (error) {
        return res.status(500).json({ message: "Không thể xóa trích dẫn", error: error.message });
    }
}

module.exports = { list, today, create, update, remove };
