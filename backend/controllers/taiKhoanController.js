// Quản lý tài khoản đăng nhập (chỉ admin): tìm kiếm, khóa/mở khóa, đặt lại mật khẩu, xóa.
const mongoose = require("mongoose");
const bcrypt = require("bcryptjs");
const TaiKhoan = require("../models/TaiKhoan");
const DocGia = require("../models/DocGia");
const NhanVien = require("../models/NhanVien");
const YeuCauXoaTaiKhoan = require("../models/YeuCauXoaTaiKhoan");
const { notifyAccounts } = require("../utils/notifications");
const { deleteAccountRecord, deleteAccountWithProfile } = require("../utils/accountDeletion");
const { fineStatus, fineStatusByReader } = require("../utils/borrowRules");

const ROLES = ["admin", "nhanvien", "docgia"];

// GET /api/tai-khoan: danh sách mọi tài khoản kèm tên/mã hồ sơ liên kết.
// Tham số: vaiTro (admin|nhanvien|docgia), trangThai (hoatDong|khoa), q (email, số điện thoại, họ tên, mã).
// "khoa" gồm cả tài khoản admin khóa tay và độc giả bị khóa tự động vì nợ phạt quá hạn nộp.
async function list(req, res) {
    try {
        const filter = {};
        if (ROLES.includes(req.query.vaiTro)) filter.vaiTro = req.query.vaiTro;

        const accounts = await TaiKhoan.find(filter).sort({ createdAt: -1, _id: -1 }).lean();
        const [readers, staff, fines] = await Promise.all([
            DocGia.find({ _id: { $in: accounts.map(a => a.docGiaId).filter(Boolean) } }).select("maDocGia hoLot ten").lean(),
            NhanVien.find({ _id: { $in: accounts.map(a => a.nhanVienId).filter(Boolean) } }).select("msnv hoTenNV").lean(),
            fineStatusByReader()
        ]);
        const readerById = new Map(readers.map(r => [String(r._id), r]));
        const staffById = new Map(staff.map(s => [String(s._id), s]));

        let items = accounts.map(account => {
            const reader = account.docGiaId && readerById.get(String(account.docGiaId));
            const employee = account.nhanVienId && staffById.get(String(account.nhanVienId));
            const fine = account.vaiTro === "docgia" && account.docGiaId && fines.get(String(account.docGiaId));
            return {
                _id: account._id,
                email: account.email || null,
                soDienThoai: account.soDienThoai || null,
                vaiTro: account.vaiTro,
                active: account.active !== false,
                khoaDoNoPhat: Boolean(fine && fine.locked),
                tienPhatQuaHan: fine ? fine.noQuaHan : 0,
                createdAt: account.createdAt || null,
                dangNhapGanNhat: account.dangNhapGanNhat || null,
                hoTen: reader ? `${reader.hoLot} ${reader.ten}`.trim() : employee ? employee.hoTenNV : null,
                ma: reader ? reader.maDocGia : employee ? employee.msnv : null,
                docGiaId: account.docGiaId || null,
                nhanVienId: account.nhanVienId || null,
                anhDaiDien: account.anhDaiDien || null,
                laToi: String(account._id) === String(req.account._id)
            };
        });

        if (req.query.trangThai === "hoatDong") items = items.filter(item => item.active && !item.khoaDoNoPhat);
        if (req.query.trangThai === "khoa") items = items.filter(item => !item.active || item.khoaDoNoPhat);

        const q = typeof req.query.q === "string" ? req.query.q.trim().toLowerCase() : "";
        if (q) {
            items = items.filter(item =>
                [item.email, item.soDienThoai, item.hoTen, item.ma]
                    .some(value => value && value.toLowerCase().includes(q))
            );
        }
        return res.json(items);
    } catch (error) {
        return res.status(500).json({ message: "Không thể lấy danh sách tài khoản", error: error.message });
    }
}

// Tìm tài khoản theo :id trên URL; nếu không có thì tự trả 404 và trả về null.
async function findAccount(req, res) {
    if (!mongoose.isValidObjectId(req.params.id)) {
        res.status(404).json({ message: "Không tìm thấy tài khoản" });
        return null;
    }
    const account = await TaiKhoan.findById(req.params.id).select("+passwordHash");
    if (!account) res.status(404).json({ message: "Không tìm thấy tài khoản" });
    return account;
}

// PUT /api/tai-khoan/:id/trang-thai: khóa / mở khóa; không tự khóa mình, không khóa admin cuối cùng đang hoạt động.
async function setStatus(req, res) {
    const active = req.body && req.body.active;
    if (typeof active !== "boolean") {
        return res.status(400).json({ message: "Trường active phải là true hoặc false" });
    }
    try {
        const account = await findAccount(req, res);
        if (!account) return;
        if (!active) {
            if (String(account._id) === String(req.account._id)) {
                return res.status(409).json({ message: "Không thể tự khóa tài khoản của mình" });
            }
            if (account.vaiTro === "admin" && account.active &&
                await TaiKhoan.countDocuments({ vaiTro: "admin", active: true }) <= 1) {
                return res.status(409).json({ message: "Không thể khóa admin duy nhất đang hoạt động" });
            }
        }
        // Khóa do nợ phạt không gỡ bằng tay được: tự mở khi thủ thư ghi nhận độc giả đã nộp đủ phần quá hạn.
        const fineLocked = active && account.vaiTro === "docgia" && account.docGiaId &&
            (await fineStatus(account.docGiaId)).locked;
        if (fineLocked && account.active) {
            return res.status(409).json({
                message: "Tài khoản đang bị khóa do nợ phạt quá hạn nộp; tài khoản tự mở khi độc giả nộp đủ tiền phạt."
            });
        }
        account.active = active;
        await account.save();
        if (fineLocked) {
            return res.json({
                message: "Đã gỡ khóa của admin, nhưng tài khoản vẫn bị khóa do nợ phạt quá hạn cho đến khi nộp đủ.",
                active
            });
        }
        if (active) {
            await notifyAccounts([account._id], {
                loai: "taiKhoan",
                tieuDe: "Tài khoản đã được mở khóa",
                noiDung: "Tài khoản của bạn đã được mở khóa và có thể sử dụng bình thường."
            });
        }
        return res.json({ message: active ? "Đã mở khóa tài khoản" : "Đã khóa tài khoản", active });
    } catch (error) {
        return res.status(500).json({ message: "Không thể cập nhật trạng thái tài khoản", error: error.message });
    }
}

// PUT /api/tai-khoan/:id/mat-khau: admin đặt mật khẩu mới (ví dụ người dùng chỉ có số điện thoại, không tự đặt lại qua email được).
async function resetPassword(req, res) {
    const matKhauMoi = req.body && req.body.matKhauMoi;
    if (typeof matKhauMoi !== "string" || matKhauMoi.length < 8 || matKhauMoi.length > 128) {
        return res.status(400).json({ message: "Mật khẩu mới phải có từ 8 đến 128 ký tự" });
    }
    try {
        const account = await findAccount(req, res);
        if (!account) return;
        if (String(account._id) === String(req.account._id)) {
            return res.status(409).json({ message: "Hãy đổi mật khẩu của chính bạn ở trang Tài khoản" });
        }
        account.passwordHash = await bcrypt.hash(matKhauMoi, 12);
        account.matKhauDoiLuc = new Date();
        await account.save();
        await notifyAccounts([account._id], {
            loai: "taiKhoan",
            tieuDe: "Mật khẩu đã được đặt lại",
            noiDung: "Quản trị viên đã đặt lại mật khẩu cho tài khoản của bạn. Hãy đổi mật khẩu sau khi đăng nhập."
        });
        return res.json({ message: "Đã đặt lại mật khẩu; các phiên đăng nhập cũ của tài khoản đã bị đăng xuất" });
    } catch (error) {
        return res.status(500).json({ message: "Không thể đặt lại mật khẩu", error: error.message });
    }
}

// DELETE /api/tai-khoan/:id: admin xóa trực tiếp một tài khoản (kèm hồ sơ theo ràng buộc nghiệp vụ).
// Nhân viên còn phụ trách phiếu cần body.replacementNhanVienId.
async function remove(req, res) {
    try {
        const account = await findAccount(req, res);
        if (!account) return;
        if (String(account._id) === String(req.account._id)) {
            return res.status(409).json({ message: "Không thể tự xóa tài khoản của mình" });
        }
        if (!account.docGiaId && !account.nhanVienId) {
            if (account.vaiTro === "admin" &&
                await TaiKhoan.countDocuments({ vaiTro: "admin", active: true, _id: { $ne: account._id } }) === 0) {
                return res.status(409).json({ message: "Không thể xóa admin duy nhất" });
            }
            await deleteAccountRecord(account);
            return res.json({ message: "Đã xóa tài khoản" });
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
        // Yêu cầu xóa đang chờ của tài khoản này coi như đã được xử lý.
        await YeuCauXoaTaiKhoan.updateMany(
            { taiKhoanId: account._id, trangThai: "choDuyet" },
            { $set: { trangThai: "daDuyet", ngayXuLy: new Date(), nguoiXuLyId: req.account._id, ghiChuXuLy: "Admin xóa trực tiếp" } }
        );
        return res.json({
            message: result.hoSoDaXoa ? "Đã xóa tài khoản và hồ sơ" : "Đã xóa tài khoản; hồ sơ độc giả được giữ lại vì có lịch sử mượn"
        });
    } catch (error) {
        return res.status(500).json({ message: "Không thể xóa tài khoản", error: error.message });
    }
}

module.exports = { list, setStatus, resetPassword, remove };
