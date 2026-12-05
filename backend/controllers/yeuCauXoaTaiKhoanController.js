// Yêu cầu xóa tài khoản: độc giả/nhân viên gửi, admin duyệt (xóa tài khoản và hồ sơ) hoặc từ chối.
const mongoose = require("mongoose");
const bcrypt = require("bcryptjs");
const YeuCauXoaTaiKhoan = require("../models/YeuCauXoaTaiKhoan");
const TaiKhoan = require("../models/TaiKhoan");
const DocGia = require("../models/DocGia");
const NhanVien = require("../models/NhanVien");
const ChiTietMuon = require("../models/ChiTietMuon");
const { notifyAccounts, notifyAdmins } = require("../utils/notifications");
const { deleteAccountWithProfile, readerObligations, openLoansFilter } = require("../utils/accountDeletion");
const { sendMail } = require("../utils/mailer");

// Lưu lại họ tên và mã hồ sơ tại thời điểm gửi yêu cầu, để vẫn hiển thị được sau khi hồ sơ đã bị xóa.
async function profileSnapshot(account) {
    if (account.docGiaId) {
        const docGia = await DocGia.findById(account.docGiaId).select("maDocGia hoLot ten").lean();
        return { hoTen: docGia ? `${docGia.hoLot} ${docGia.ten}`.trim() : null, ma: docGia?.maDocGia || null };
    }
    if (account.nhanVienId) {
        const nhanVien = await NhanVien.findById(account.nhanVienId).select("msnv hoTenNV").lean();
        return { hoTen: nhanVien?.hoTenNV || null, ma: nhanVien?.msnv || null };
    }
    return { hoTen: null, ma: null };
}

// POST /api/yeu-cau-xoa-tai-khoan: độc giả / nhân viên gửi yêu cầu xóa tài khoản của chính mình (xác nhận bằng mật khẩu).
async function create(req, res) {
    const { matKhau } = req.body || {};
    const lyDo = typeof req.body?.lyDo === "string" ? req.body.lyDo.trim() : "";
    if (typeof matKhau !== "string" || !matKhau) {
        return res.status(400).json({ message: "Hãy nhập mật khẩu để xác nhận" });
    }
    if (lyDo.length > 500) {
        return res.status(400).json({ message: "Lý do tối đa 500 ký tự" });
    }

    try {
        const account = await TaiKhoan.findById(req.account._id).select("+passwordHash");
        if (!await bcrypt.compare(matKhau, account.passwordHash)) {
            return res.status(400).json({ message: "Mật khẩu không đúng" });
        }
        if (await YeuCauXoaTaiKhoan.exists({ taiKhoanId: account._id, trangThai: "choDuyet" })) {
            return res.status(409).json({ message: "Bạn đã có một yêu cầu xóa tài khoản đang chờ duyệt" });
        }
        // Độc giả phải trả hết sách và thanh toán phạt trước khi xin xóa tài khoản.
        if (account.docGiaId) {
            const { dangMuon, tienPhatNo } = await readerObligations(account.docGiaId);
            if (dangMuon || tienPhatNo) {
                return res.status(409).json({
                    message: "Bạn cần trả hết sách đang mượn và thanh toán tiền phạt trước khi yêu cầu xóa tài khoản"
                });
            }
        }

        const yeuCau = await YeuCauXoaTaiKhoan.create({
            taiKhoanId: account._id,
            vaiTro: account.vaiTro === "docgia" ? "docgia" : "nhanvien",
            ...(await profileSnapshot(account)),
            email: account.email || null,
            soDienThoai: account.soDienThoai || null,
            lyDo: lyDo || null
        });
        await notifyAdmins({
            loai: "yeuCauXoa",
            tieuDe: "Có yêu cầu xóa tài khoản mới",
            noiDung: `${yeuCau.hoTen || yeuCau.email || yeuCau.soDienThoai} (${yeuCau.vaiTro === "docgia" ? "độc giả" : "nhân viên"}) yêu cầu xóa tài khoản.${lyDo ? ` Lý do: ${lyDo}` : ""}`
        });
        return res.status(201).json(yeuCau);
    } catch (error) {
        if (error.code === 11000) {
            return res.status(409).json({ message: "Bạn đã có một yêu cầu xóa tài khoản đang chờ duyệt" });
        }
        return res.status(500).json({ message: "Không thể gửi yêu cầu xóa tài khoản", error: error.message });
    }
}

// GET /api/yeu-cau-xoa-tai-khoan/cua-toi: yêu cầu gần nhất của chính mình (null nếu chưa có).
async function mine(req, res) {
    try {
        const yeuCau = await YeuCauXoaTaiKhoan.findOne({ taiKhoanId: req.account._id })
            .sort({ createdAt: -1, _id: -1 }).lean();
        return res.json(yeuCau);
    } catch (error) {
        return res.status(500).json({ message: "Không thể tải yêu cầu", error: error.message });
    }
}

// DELETE /api/yeu-cau-xoa-tai-khoan/cua-toi: người gửi rút lại yêu cầu đang chờ duyệt.
async function cancelMine(req, res) {
    try {
        const yeuCau = await YeuCauXoaTaiKhoan.findOneAndUpdate(
            { taiKhoanId: req.account._id, trangThai: "choDuyet" },
            { $set: { trangThai: "daHuy", ngayXuLy: new Date() } },
            { returnDocument: "after" }
        );
        if (!yeuCau) return res.status(404).json({ message: "Không có yêu cầu nào đang chờ duyệt" });
        return res.json(yeuCau);
    } catch (error) {
        return res.status(500).json({ message: "Không thể hủy yêu cầu", error: error.message });
    }
}

// GET /api/yeu-cau-xoa-tai-khoan (admin): danh sách yêu cầu (lọc trangThai), kèm tình trạng hiện tại để quyết định.
async function list(req, res) {
    try {
        const filter = {};
        if (["choDuyet", "daDuyet", "tuChoi", "daHuy"].includes(req.query.trangThai)) {
            filter.trangThai = req.query.trangThai;
        }
        const items = await YeuCauXoaTaiKhoan.find(filter).sort({ createdAt: -1, _id: -1 }).lean();
        const accounts = await TaiKhoan.find({ _id: { $in: items.map(item => item.taiKhoanId) } })
            .select("docGiaId nhanVienId").lean();
        const accountById = new Map(accounts.map(account => [String(account._id), account]));

        const result = [];
        for (const item of items) {
            const account = accountById.get(String(item.taiKhoanId));
            const tinhTrang = { conTaiKhoan: Boolean(account) };
            if (item.trangThai === "choDuyet" && account?.docGiaId) {
                const { dangMuon, tienPhatNo } = await readerObligations(account.docGiaId);
                Object.assign(tinhTrang, { dangMuon, tienPhatNo });
            }
            if (item.trangThai === "choDuyet" && account?.nhanVienId) {
                tinhTrang.soPhieuPhuTrach = await ChiTietMuon.countDocuments(openLoansFilter(account.nhanVienId));
                tinhTrang.nhanVienId = account.nhanVienId;
            }
            result.push({ ...item, tinhTrang });
        }
        return res.json(result);
    } catch (error) {
        return res.status(500).json({ message: "Không thể tải danh sách yêu cầu", error: error.message });
    }
}

// Tìm yêu cầu xóa tài khoản đang chờ xử lý theo :id; nếu không có thì tự trả lỗi và trả về null.
async function findPending(req, res) {
    if (!mongoose.isValidObjectId(req.params.id)) {
        res.status(404).json({ message: "Không tìm thấy yêu cầu" });
        return null;
    }
    const yeuCau = await YeuCauXoaTaiKhoan.findById(req.params.id);
    if (!yeuCau) {
        res.status(404).json({ message: "Không tìm thấy yêu cầu" });
        return null;
    }
    if (yeuCau.trangThai !== "choDuyet") {
        res.status(409).json({ message: "Yêu cầu này đã được xử lý" });
        return null;
    }
    return yeuCau;
}

// PUT /api/yeu-cau-xoa-tai-khoan/:id/duyet: admin duyệt, xóa tài khoản (và hồ sơ nếu được). Nhân viên còn phụ trách phiếu cần replacementNhanVienId.
async function approve(req, res) {
    try {
        const yeuCau = await findPending(req, res);
        if (!yeuCau) return;
        const account = await TaiKhoan.findById(yeuCau.taiKhoanId);
        if (!account) {
            yeuCau.trangThai = "daDuyet";
            yeuCau.ngayXuLy = new Date();
            yeuCau.nguoiXuLyId = req.account._id;
            yeuCau.ghiChuXuLy = "Tài khoản đã không còn tồn tại";
            await yeuCau.save();
            return res.json(yeuCau);
        }

        const result = await deleteAccountWithProfile(account, {
            replacementNhanVienId: req.body && req.body.replacementNhanVienId
        });
        if (!result.ok) {
            return res.status(result.status).json({
                message: result.message,
                ...(result.code ? { code: result.code, count: result.count } : {})
            });
        }

        yeuCau.trangThai = "daDuyet";
        yeuCau.ngayXuLy = new Date();
        yeuCau.nguoiXuLyId = req.account._id;
        yeuCau.ghiChuXuLy = result.hoSoDaXoa
            ? "Đã xóa tài khoản và hồ sơ"
            : "Đã xóa tài khoản; hồ sơ độc giả được giữ lại vì có lịch sử mượn";
        await yeuCau.save();

        if (yeuCau.email) {
            await sendMail({
                to: yeuCau.email,
                subject: "Tài khoản thư viện đã được xóa",
                text: "Yêu cầu xóa tài khoản của bạn đã được duyệt. Tài khoản đã bị xóa khỏi hệ thống thư viện."
            }).catch(error => console.error("Không thể gửi email xác nhận xóa tài khoản:", error));
        }
        return res.json({ ...yeuCau.toObject(), soPhieuBanGiao: result.soPhieuBanGiao || 0 });
    } catch (error) {
        return res.status(500).json({ message: "Không thể duyệt yêu cầu", error: error.message });
    }
}

// PUT /api/yeu-cau-xoa-tai-khoan/:id/tu-choi: admin từ chối yêu cầu xóa, bắt buộc kèm lý do.
async function reject(req, res) {
    const lyDo = typeof req.body?.lyDo === "string" ? req.body.lyDo.trim() : "";
    if (!lyDo || lyDo.length > 500) {
        return res.status(400).json({ message: "Lý do từ chối là bắt buộc và tối đa 500 ký tự" });
    }
    try {
        const yeuCau = await findPending(req, res);
        if (!yeuCau) return;
        yeuCau.trangThai = "tuChoi";
        yeuCau.ngayXuLy = new Date();
        yeuCau.nguoiXuLyId = req.account._id;
        yeuCau.ghiChuXuLy = lyDo;
        await yeuCau.save();
        await notifyAccounts([yeuCau.taiKhoanId], {
            loai: "yeuCauXoa",
            tieuDe: "Yêu cầu xóa tài khoản bị từ chối",
            noiDung: `Lý do: ${lyDo}`
        });
        return res.json(yeuCau);
    } catch (error) {
        return res.status(500).json({ message: "Không thể từ chối yêu cầu", error: error.message });
    }
}

module.exports = { create, mine, cancelMine, list, approve, reject };
