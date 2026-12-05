// Quản lý sách: danh mục có lọc/phân trang, thêm/sửa/xóa, ảnh bìa và ảnh phụ.
const Sach = require("../models/Sach");
const NhaXuatBan = require("../models/NhaXuatBan");
const mongoose = require("mongoose");
const ChiTietMuon = require("../models/ChiTietMuon");
const generateBusinessCode = require("../utils/generateBusinessCode");
const { escapeRegex } = require("../utils/sanitize");
const { countReservations, withAvailability } = require("../utils/bookAvailability");
const { removeBookReviews } = require("../utils/reviews");
const DocGia = require("../models/DocGia");
const {
    saveBookImage,
    removeBookImages,
    isManagedBookImage,
    UploadError
} = require("../utils/upload");
const { MAX_ANH_PHU } = Sach;

const MAX_PAGE_SIZE = 100;

// Lỗi do dữ liệu gửi lên sai (validate hoặc ép kiểu) thì trả 400, còn lại là lỗi server.
function isClientError(error) {
    return error instanceof mongoose.Error.ValidationError ||
        error instanceof mongoose.Error.CastError;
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

// Id các sách mà số phiếu đã duyệt chưa nhận (đặt trước) đã bằng hoặc vượt số quyển trong kho.
async function fullyReservedBookIds() {
    const reservations = await countReservations();
    if (!reservations.size) return [];
    const books = await Sach.find({ _id: { $in: [...reservations.keys()] } }).select("soQuyen").lean();
    return books.filter(book => (book.soQuyen || 0) <= reservations.get(String(book._id))).map(book => book._id);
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

// GET /api/sach: danh sách sách có lọc (tên, thể loại, nhà xuất bản, còn sách) và phân trang.
async function getAll(req, res) {
    try {
        const filter = buildBookFilter(req.query);
        if (!filter) {
            return res.status(400).json({ message: "Mã nhà xuất bản không hợp lệ" });
        }
        // "Còn sách" nghĩa là còn quyển để đặt mượn: bỏ các sách mà mọi quyển trong kho đã có người đặt trước.
        if (req.query.conSach === "true") {
            filter._id = { $nin: await fullyReservedBookIds() };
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
}

// GET /api/sach/:id: chi tiết một sách kèm nhà xuất bản và số quyển còn có thể mượn.
async function getById(req, res) {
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
}

// POST /api/sach (multipart): thông tin sách + ảnh bìa bắt buộc (trường "anh").
// Kiểm tra dữ liệu trước rồi mới lưu ảnh và cấp mã, để dữ liệu sai không để lại file rác hay làm nhảy mã sách.
async function create(req, res) {
    let savedPath = null;
    try {
        if (!req.file) {
            return res.status(400).json({ message: "Sách phải có ảnh bìa: hãy chọn một ảnh JPEG, PNG, WebP hoặc GIF" });
        }
        const nhaXuatBan = await NhaXuatBan.findById(req.body.nhaXuatBanId);
        if (!nhaXuatBan) {
            return res.status(400).json({ message: "Mã nhà xuất bản không tồn tại" });
        }

        const sach = new Sach(pickBookFields(req.body));
        await sach.validate({ pathsToSkip: ["maSach"] });

        savedPath = await saveBookImage(req.file);
        sach.anhBia = savedPath;
        sach.maSach = await generateBusinessCode("sach", "S");
        const result = await sach.save();

        res.status(201).json(result);

    } catch (error) {
        if (savedPath) await removeBookImages([savedPath]);
        if (error instanceof UploadError) return res.status(400).json({ message: error.message });
        res.status(isClientError(error) ? 400 : 500).json({
            message: isClientError(error) ? "Dữ liệu sách không hợp lệ" : "Lỗi thêm sách",
            error: error.message
        });
    }
}

// PUT /api/sach/:id: cập nhật thông tin sách (ảnh bìa đổi qua route riêng).
async function update(req, res) {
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

        // soQuyen là số quyển đang nằm trong kho; các phiếu đã duyệt chưa nhận sách đang giữ chỗ trên số này.
        // Không cho giảm xuống dưới số đang giữ chỗ, nếu không độc giả đã được duyệt sẽ không còn sách để nhận.
        if ("soQuyen" in req.body && Number.isFinite(Number(req.body.soQuyen))) {
            const reserved = (await countReservations([req.params.id])).get(String(req.params.id)) || 0;
            if (Number(req.body.soQuyen) < reserved) {
                return res.status(409).json({
                    message: `Số quyển trong kho không được nhỏ hơn ${reserved} (số phiếu đã duyệt đang chờ độc giả đến nhận)`
                });
            }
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
}

// DELETE /api/sach/:id: chỉ xóa được sách chưa có trong lịch sử mượn; xóa luôn các file ảnh của sách.
async function remove(req, res) {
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
        // Dọn dữ liệu gắn với sách: đánh giá và sách trong tủ sách cá nhân của độc giả.
        await removeBookReviews(sach._id);
        await DocGia.updateMany({ tuSach: sach._id }, { $pull: { tuSach: sach._id } });

        res.status(200).json({
            message: "Xóa sách thành công"
        });

    } catch (error) {
        res.status(500).json({
            message: "Lỗi xóa sách",
            error: error.message
        });
    }
}

// GET /api/sach/the-loai: danh sách thể loại của thư viện (dùng cho ô chọn khi thêm/sửa sách).
// ?coSach=true: chỉ các thể loại đang có sách (dùng cho bộ lọc), giữ thứ tự của danh sách.
async function getCategories(req, res) {
    try {
        if (req.query.coSach !== "true") return res.json(Sach.THE_LOAI);
        const used = new Set(await Sach.distinct("theLoai", { theLoai: { $nin: [null, ""] } }));
        res.json(Sach.THE_LOAI.filter(name => used.has(name)));
    } catch (error) {
        res.status(500).json({ message: "Không thể lấy danh sách thể loại", error: error.message });
    }
}

// Tìm sách theo :id trên URL; nếu không có thì tự trả 404 và trả về null.
async function findBookOr404(req, res) {
    if (!mongoose.isValidObjectId(req.params.id)) {
        res.status(404).json({ message: "Không tìm thấy sách" });
        return null;
    }
    const sach = await Sach.findById(req.params.id).select("anhBia anhPhu").lean();
    if (!sach) res.status(404).json({ message: "Không tìm thấy sách" });
    return sach;
}

// PUT /api/sach/:id/anh-bia (multipart, trường "anh"): đặt hoặc thay ảnh bìa, xóa file ảnh cũ.
async function setCover(req, res) {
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
}

// POST /api/sach/:id/anh-phu (multipart, trường "anh", nhiều tệp): thêm ảnh phụ, tối đa MAX_ANH_PHU ảnh.
async function addExtraImages(req, res) {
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
}

// DELETE /api/sach/:id/anh-phu/:tenTep: xóa một ảnh phụ theo tên tệp.
async function removeExtraImage(req, res) {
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
}

module.exports = {
    getAll,
    getById,
    getCategories,
    create,
    update,
    remove,
    setCover,
    addExtraImages,
    removeExtraImage
};
