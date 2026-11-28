const DocGia = require("../models/DocGia");
const mongoose = require("mongoose");
const PhieuMuon = require("../models/PhieuMuon");
const ChiTietMuon = require("../models/ChiTietMuon");
const TaiKhoan = require("../models/TaiKhoan");
const { deleteAccountRecord } = require("../utils/accountDeletion");
const generateBusinessCode = require("../utils/generateBusinessCode");
const { validateReaderProfile, updateReaderProfile } = require("../utils/readerProfile");
const { notifyReader } = require("../utils/notifications");

// Tổng hợp cho từng độc giả: trạng thái tài khoản, số sách đang mượn, tiền phạt chưa thanh toán.
async function readerSummaries(docGiaIds) {
    const [accounts, headers] = await Promise.all([
        TaiKhoan.find({ docGiaId: { $in: docGiaIds } }).select("docGiaId active").lean(),
        PhieuMuon.find({ docGiaId: { $in: docGiaIds } }).select("docGiaId").lean()
    ]);
    const readerByHeader = new Map(headers.map(header => [String(header._id), String(header.docGiaId)]));
    const details = headers.length
        ? await ChiTietMuon.find({
            phieuMuonId: { $in: headers.map(header => header._id) },
            $or: [
                { ngayNhan: { $ne: null }, ngayTra: null },
                { trangThaiPhat: "chuaThanhToan" }
            ]
        }).select("phieuMuonId ngayNhan ngayTra trangThaiPhat tongTienPhat").lean()
        : [];

    const summaries = new Map(docGiaIds.map(id => [String(id), {
        coTaiKhoan: false,
        taiKhoanHoatDong: false,
        soSachDangMuon: 0,
        tienPhatChuaThanhToan: 0
    }]));
    for (const account of accounts) {
        const summary = summaries.get(String(account.docGiaId));
        if (!summary) continue;
        summary.coTaiKhoan = true;
        summary.taiKhoanHoatDong = summary.taiKhoanHoatDong || account.active !== false;
    }
    for (const detail of details) {
        const summary = summaries.get(readerByHeader.get(String(detail.phieuMuonId)));
        if (!summary) continue;
        if (detail.ngayNhan && !detail.ngayTra) summary.soSachDangMuon += 1;
        if (detail.trangThaiPhat === "chuaThanhToan") {
            summary.tienPhatChuaThanhToan += detail.tongTienPhat || 0;
        }
    }
    return summaries;
}

// GET /api/doc-gia: danh sách độc giả kèm tóm tắt tình trạng mượn và tiền phạt.
async function getAll(req, res) {
    try {
        const docGias = await DocGia.find().lean();
        const summaries = await readerSummaries(docGias.map(docGia => docGia._id));
        res.json(docGias.map(docGia => ({
            ...docGia,
            ...summaries.get(String(docGia._id))
        })));
    } catch (error) {
        res.status(500).json({
            message: "Lỗi lấy danh sách độc giả",
            error: error.message
        });
    }
}

// GET /api/doc-gia/:id: chi tiết một độc giả.
async function getById(req, res) {
    try {
        if (!mongoose.isValidObjectId(req.params.id)) {
            return res.status(404).json({ message: "Không tìm thấy độc giả" });
        }
        const docGia = await DocGia.findById(req.params.id).lean();

        if (!docGia) {
            return res.status(404).json({
                message: "Không tìm thấy độc giả"
            });
        }

        const summaries = await readerSummaries([docGia._id]);
        res.json({ ...docGia, ...summaries.get(String(docGia._id)) });
    } catch (error) {
        res.status(500).json({
            message: "Lỗi tìm độc giả",
            error: error.message
        });
    }
}

// POST /api/doc-gia: nhân viên thêm độc giả mới (mã độc giả được cấp tự động).
async function create(req, res) {
    const profile = validateReaderProfile(req.body);
    if (profile.error) {
        return res.status(400).json({ message: profile.error });
    }

    try {
        const docGia = new DocGia({
            maDocGia: await generateBusinessCode("docGia", "DG"),
            ...profile.values
        });

        const result = await docGia.save();

        res.status(201).json(result);
    } catch (error) {
        res.status(error.code === 11000 ? 409 : 400).json({
            message: error.code === 11000 ? "Mã độc giả đã tồn tại" : "Không thể thêm độc giả",
            error: error.message
        });
    }
}

// PUT /api/doc-gia/:id: cập nhật hồ sơ độc giả.
async function update(req, res) {
    try {
        if (!mongoose.isValidObjectId(req.params.id)) {
            return res.status(404).json({ message: "Không tìm thấy độc giả" });
        }
        const docGia = await DocGia.findById(req.params.id);
        if (!docGia) {
            return res.status(404).json({
                message: "Không tìm thấy độc giả"
            });
        }

        const result = await updateReaderProfile(docGia, req.body);
        if (result.status) {
            return res.status(result.status).json({ message: result.message });
        }
        return res.json(result.docGia);
    } catch (error) {
        return res.status(error.code === 11000 ? 409 : 400).json({
            message: error.code === 11000
                ? "Email hoặc số điện thoại đã được tài khoản khác sử dụng"
                : "Không thể cập nhật độc giả",
        });
    }
}

// Khóa hoặc mở khóa tài khoản đăng nhập của độc giả (body: { active: boolean }).
async function setAccountStatus(req, res) {
    const active = req.body && req.body.active;
    if (typeof active !== "boolean") {
        return res.status(400).json({ message: "Trường active phải là true hoặc false" });
    }
    if (!mongoose.isValidObjectId(req.params.id)) {
        return res.status(404).json({ message: "Không tìm thấy độc giả" });
    }

    try {
        const docGia = await DocGia.findById(req.params.id).select("_id");
        if (!docGia) {
            return res.status(404).json({ message: "Không tìm thấy độc giả" });
        }
        const result = await TaiKhoan.updateMany(
            { docGiaId: docGia._id },
            { $set: { active } }
        );
        if (result.matchedCount === 0) {
            return res.status(409).json({ message: "Độc giả này chưa có tài khoản đăng nhập" });
        }
        if (active) {
            await notifyReader(docGia._id, {
                loai: "taiKhoan",
                tieuDe: "Tài khoản đã được mở khóa",
                noiDung: "Tài khoản của bạn đã được thư viện mở khóa và có thể sử dụng bình thường."
            });
        }
        return res.json({
            message: active ? "Đã mở khóa tài khoản độc giả" : "Đã khóa tài khoản độc giả",
            active
        });
    } catch (error) {
        return res.status(500).json({
            message: "Không thể cập nhật trạng thái tài khoản",
            error: error.message
        });
    }
}

// DELETE /api/doc-gia/:id: chỉ xóa được độc giả chưa có lịch sử mượn; xóa luôn tài khoản đăng nhập của độc giả.
async function remove(req, res) {
    try {
        if (!mongoose.isValidObjectId(req.params.id)) {
            return res.status(404).json({
                message: "Không tìm thấy độc giả"
            });
        }

        const coPhieuMuon = await PhieuMuon.exists({ docGiaId: req.params.id });
        if (coPhieuMuon) {
            return res.status(409).json({
                message: "Không thể xóa độc giả đang có lịch sử mượn sách"
            });
        }

        const docGia = await DocGia.findById(req.params.id);

        if (!docGia) {
            return res.status(404).json({
                message: "Không tìm thấy độc giả"
            });
        }

        await TaiKhoan.updateMany(
            { docGiaId: docGia._id },
            { $set: { active: false } }
        );
        await docGia.deleteOne();
        for (const account of await TaiKhoan.find({ docGiaId: docGia._id })) {
            await deleteAccountRecord(account);
        }

        res.json({
            message: "Xóa độc giả thành công"
        });
    } catch (error) {
        res.status(500).json({
            message: "Lỗi xóa độc giả",
            error: error.message
        });
    }
}

module.exports = {
    getAll,
    getById,
    create,
    update,
    setAccountStatus,
    remove,
    readerSummaries
};
