const Sach = require("../models/Sach");
const NhaXuatBan = require("../models/NhaXuatBan");
const mongoose = require("mongoose");
const ChiTietMuon = require("../models/ChiTietMuon");
const generateBusinessCode = require("../utils/generateBusinessCode");
const { escapeRegex } = require("../utils/sanitize");
const { countReservations, countActiveLoans } = require("../utils/bookAvailability");
const {
    saveBookImage,
    removeBookImages,
    isManagedBookImage,
    UploadError
} = require("../utils/upload");
const { MAX_ANH_PHU } = Sach;

const MAX_PAGE_SIZE = 100;

function isClientError(error) {
    return error instanceof mongoose.Error.ValidationError ||
        error instanceof mongoose.Error.CastError;
}

// Bổ sung số quyển đang được mượn, đã được đặt trước và còn có thể đặt.
async function withAvailability(books) {
    const ids = books.map(book => book._id);
    const [reservations, loans] = await Promise.all([
        countReservations(ids),
        countActiveLoans(ids)
    ]);
    return books.map(book => {
        const soDatTruoc = reservations.get(String(book._id)) || 0;
        return {
            ...book,
            soDangMuon: loans.get(String(book._id)) || 0,
            soDatTruoc,
            soCoTheMuon: Math.max(0, (book.soQuyen || 0) - soDatTruoc)
        };
    });
}

// Các trường thông tin sách nhân viên được nhập qua form (ảnh đi qua API riêng).
const EDITABLE_FIELDS = [
    "tenSach", "donGia", "soQuyen", "namXuatBan", "nhaXuatBanId", "nguonGocTacGia",
    "theLoai", "moTa", "isbn", "ngonNgu", "soTrang", "hinhThuc", "viTri"
];
const OPTIONAL_FIELDS = new Set([
    "namXuatBan", "nguonGocTacGia", "theLoai", "moTa", "isbn",
    "ngonNgu", "soTrang", "hinhThuc", "viTri"
]);

// Lấy các trường được phép từ body; chuỗi rỗng ở trường tùy chọn được hiểu là xóa giá trị.
function pickBookFields(body, { onlyPresent = false } = {}) {
    const values = {};
    for (const field of EDITABLE_FIELDS) {
        if (!(field in (body || {}))) {
            if (!onlyPresent) values[field] = undefined;
            continue;
        }
        const value = body[field];
        values[field] = OPTIONAL_FIELDS.has(field) && (value === "" || value === null)
            ? null
            : value;
    }
    return values;
}

// Tham số tùy chọn: q (tên/mã sách/tác giả/ISBN), theLoai, nhaXuatBanId, conSach=true, page, limit.
// Không truyền page: trả về mảng như trước; có page: trả về { items, total, page, limit, totalPages }.
function buildBookFilter(query) {
    const filter = {};
    const q = typeof query.q === "string" ? query.q.trim().slice(0, 100) : "";
    if (q) {
        const pattern = new RegExp(escapeRegex(q), "i");
        filter.$or = [
            { tenSach: pattern },
            { maSach: pattern },
            { nguonGocTacGia: pattern },
            { isbn: pattern }
        ];
    }
    if (typeof query.theLoai === "string" && query.theLoai.trim()) {
        filter.theLoai = query.theLoai.trim();
    }
    if (typeof query.nhaXuatBanId === "string" && query.nhaXuatBanId) {
        if (!mongoose.isValidObjectId(query.nhaXuatBanId)) return null;
        filter.nhaXuatBanId = query.nhaXuatBanId;
    }
    if (query.conSach === "true") {
        filter.soQuyen = { $gt: 0 };
    }
    return filter;
}

const getAll = async (req, res) =>{
    try {
        const filter = buildBookFilter(req.query);
        if (!filter) {
            return res.status(400).json({ message: "Mã nhà xuất bản không hợp lệ" });
        }

        const query = Sach.find(filter)
            .populate("nhaXuatBanId", "maNXB tenNXB")
            .sort({ maSach: 1 })
            .lean();

        if (req.query.page === undefined) {
            return res.status(200).json(await withAvailability(await query));
        }

        const page = Math.max(1, Number.parseInt(req.query.page, 10) || 1);
        const limit = Math.min(
            MAX_PAGE_SIZE,
            Math.max(1, Number.parseInt(req.query.limit, 10) || 20)
        );
        const [items, total] = await Promise.all([
            query.skip((page - 1) * limit).limit(limit),
            Sach.countDocuments(filter)
        ]);
        return res.status(200).json({
            items: await withAvailability(items),
            total,
            page,
            limit,
            totalPages: Math.ceil(total / limit)
        });
    } catch (error) {
        res.status(500).json({
            message: "Lỗi lấy danh sách sách",
            error: error.message
        });
    }
};

const getByID = async (req, res) =>{
    try {
        if (!mongoose.isValidObjectId(req.params.id)) {
            return res.status(404).json({ message: "Không tìm thấy sách" });
        }
        const sach = await Sach.findById(req.params.id)
            .populate("nhaXuatBanId", "maNXB tenNXB")
            .lean();

        if (!sach) {
            return res.status(404).json({
                message: "Không tìm thấy sách"
            });
        }

        const [result] = await withAvailability([sach]);
        res.status(200).json(result);

    } catch (error) {
        res.status(500).json({
            message: "Lỗi tìm sách",
            error: error.message
        });
    }
};


const create = async (req, res) =>{
    try {
        const nhaXuatBan = await NhaXuatBan.findById(req.body.nhaXuatBanId);
        if (!nhaXuatBan) {
            return res.status(400).json({ message: "Mã nhà xuất bản không tồn tại" });
        }

        const sach = new Sach({
            ...pickBookFields(req.body),
            maSach: await generateBusinessCode("sach", "S")
        });

        const result = await sach.save();

        res.status(201).json(result);

    } catch (error) {
        res.status(isClientError(error) ? 400 : 500).json({
            message: isClientError(error) ? "Dữ liệu sách không hợp lệ" : "Lỗi thêm sách",
            error: error.message
        });
    }
};

const update = async (req, res) =>{
    try {
        if (req.body.nhaXuatBanId) {
            const nhaXuatBan = await NhaXuatBan.findById(req.body.nhaXuatBanId);
            if (!nhaXuatBan) {
                return res.status(400).json({ message: "Mã nhà xuất bản không tồn tại" });
            }
        }

        if (!mongoose.isValidObjectId(req.params.id)) {
            return res.status(404).json({ message: "Không tìm thấy sách" });
        }

        // Chỉ cập nhật các trường có gửi lên; ảnh bìa/ảnh phụ đổi qua API ảnh riêng.
        const sach = await Sach.findByIdAndUpdate(
            req.params.id,
            { $set: pickBookFields(req.body, { onlyPresent: true }) },
            {
                returnDocument: "after",
                runValidators: true
            }
        );

        if (!sach) {
            return res.status(404).json({
                message: "Không tìm thấy sách"
            });
        }

        res.status(200).json(sach);

    } catch (error) {
        res.status(isClientError(error) ? 400 : 500).json({
            message: isClientError(error) ? "Dữ liệu sách không hợp lệ" : "Lỗi cập nhật sách",
            error: error.message
        });
    }
};

const remove = async (req, res) =>{
    try {
        if (!mongoose.isValidObjectId(req.params.id)) {
            return res.status(404).json({
                message: "Không tìm thấy sách"
            });
        }

        const coPhieuMuon = await ChiTietMuon.exists({ sachId: req.params.id });
        if (coPhieuMuon) {
            return res.status(409).json({
                message: "Không thể xóa sách đang có trong lịch sử mượn"
            });
        }

        const sach = await Sach.findByIdAndDelete(req.params.id);

        if (!sach) {
            return res.status(404).json({
                message: "Không tìm thấy sách"
            });
        }

        await removeBookImages([sach.anhBia, ...(sach.anhPhu || [])]);

        res.status(200).json({
            message: "Xóa sách thành công"
        });

    } catch (error) {
        res.status(500).json({
            message: "Lỗi xóa sách",
            error: error.message
        });
    }
};

// Danh sách thể loại đang có, dùng cho bộ lọc và gợi ý khi nhập.
const getCategories = async (req, res) => {
    try {
        const values = await Sach.distinct("theLoai", { theLoai: { $nin: [null, ""] } });
        res.json(values.sort((a, b) => a.localeCompare(b, "vi")));
    } catch (error) {
        res.status(500).json({ message: "Không thể lấy danh sách thể loại", error: error.message });
    }
};

async function findBookOr404(req, res) {
    if (!mongoose.isValidObjectId(req.params.id)) {
        res.status(404).json({ message: "Không tìm thấy sách" });
        return null;
    }
    const sach = await Sach.findById(req.params.id).select("anhBia anhPhu").lean();
    if (!sach) res.status(404).json({ message: "Không tìm thấy sách" });
    return sach;
}

// PUT /:id/anh-bia (multipart, trường "anh"): đặt hoặc thay ảnh bìa, xóa file ảnh cũ.
const setCover = async (req, res) => {
    let savedPath = null;
    try {
        if (!req.file) return res.status(400).json({ message: "Hãy chọn một ảnh bìa (trường \"anh\")" });
        if (!await findBookOr404(req, res)) return;

        savedPath = await saveBookImage(req.file);
        const before = await Sach.findByIdAndUpdate(
            req.params.id,
            { $set: { anhBia: savedPath } },
            { returnDocument: "before" }
        ).select("anhBia").lean();
        if (!before) {
            await removeBookImages([savedPath]);
            return res.status(404).json({ message: "Không tìm thấy sách" });
        }
        if (before.anhBia && before.anhBia !== savedPath) {
            await removeBookImages([before.anhBia]);
        }
        return res.json({ anhBia: savedPath });
    } catch (error) {
        if (savedPath) await removeBookImages([savedPath]);
        if (error instanceof UploadError) return res.status(400).json({ message: error.message });
        return res.status(500).json({ message: "Không thể lưu ảnh bìa", error: error.message });
    }
};

const removeCover = async (req, res) => {
    try {
        const sach = await findBookOr404(req, res);
        if (!sach) return;
        await Sach.updateOne({ _id: req.params.id }, { $set: { anhBia: null } });
        await removeBookImages([sach.anhBia]);
        return res.json({ anhBia: null });
    } catch (error) {
        return res.status(500).json({ message: "Không thể xóa ảnh bìa", error: error.message });
    }
};

// POST /:id/anh-phu (multipart, trường "anh", nhiều tệp): thêm ảnh phụ, tối đa MAX_ANH_PHU ảnh.
const addExtraImages = async (req, res) => {
    const savedPaths = [];
    try {
        const files = req.files || [];
        if (!files.length) return res.status(400).json({ message: "Hãy chọn ít nhất một ảnh (trường \"anh\")" });
        const sach = await findBookOr404(req, res);
        if (!sach) return;
        if ((sach.anhPhu || []).length + files.length > MAX_ANH_PHU) {
            return res.status(400).json({ message: `Mỗi sách tối đa ${MAX_ANH_PHU} ảnh phụ` });
        }

        for (const file of files) savedPaths.push(await saveBookImage(file));
        // Điều kiện số lượng được kiểm tra lại trong câu lệnh cập nhật để tránh hai lần tải cùng lúc vượt giới hạn.
        const updated = await Sach.findOneAndUpdate(
            {
                _id: req.params.id,
                $expr: {
                    $lte: [
                        { $add: [{ $size: { $ifNull: ["$anhPhu", []] } }, savedPaths.length] },
                        MAX_ANH_PHU
                    ]
                }
            },
            { $push: { anhPhu: { $each: savedPaths } } },
            { returnDocument: "after" }
        ).select("anhPhu").lean();
        if (!updated) {
            await removeBookImages(savedPaths);
            return res.status(409).json({ message: `Mỗi sách tối đa ${MAX_ANH_PHU} ảnh phụ` });
        }
        return res.status(201).json({ anhPhu: updated.anhPhu });
    } catch (error) {
        await removeBookImages(savedPaths);
        if (error instanceof UploadError) return res.status(400).json({ message: error.message });
        return res.status(500).json({ message: "Không thể lưu ảnh phụ", error: error.message });
    }
};

// DELETE /:id/anh-phu/:tenTep: xóa một ảnh phụ theo tên tệp.
const removeExtraImage = async (req, res) => {
    try {
        const publicPath = `/uploads/books/${req.params.tenTep}`;
        if (!isManagedBookImage(publicPath)) {
            return res.status(400).json({ message: "Tên tệp ảnh không hợp lệ" });
        }
        if (!await findBookOr404(req, res)) return;
        const updated = await Sach.findOneAndUpdate(
            { _id: req.params.id, anhPhu: publicPath },
            { $pull: { anhPhu: publicPath } },
            { returnDocument: "after" }
        ).select("anhPhu").lean();
        if (!updated) return res.status(404).json({ message: "Sách không có ảnh phụ này" });
        await removeBookImages([publicPath]);
        return res.json({ anhPhu: updated.anhPhu });
    } catch (error) {
        return res.status(500).json({ message: "Không thể xóa ảnh phụ", error: error.message });
    }
};

module.exports = {
    getAll,
    getById: getByID,
    getByID,
    getCategories,
    create,
    update,
    remove,
    setCover,
    removeCover,
    addExtraImages,
    removeExtraImage,
    pickBookFields
};
