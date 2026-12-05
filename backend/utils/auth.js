const TaiKhoan = require("../models/TaiKhoan");
const { fineStatus, fineLockMessage } = require("./borrowRules");

// Chuẩn hóa email: bỏ khoảng trắng, chuyển chữ thường; trả về null nếu trống.
function normalizeEmail(value) {
    if (typeof value !== "string" || !value.trim()) return null;
    return value.trim().toLowerCase();
}

// Chuẩn hóa số điện thoại: bỏ khoảng trắng, dấu chấm, gạch nối, ngoặc; đầu số +84 đổi thành 0.
// Hợp lệ khi chỉ còn 10–11 chữ số (yêu cầu FR-A1).
function normalizePhone(value) {
    if (typeof value !== "string" || !value.trim()) return null;
    let phone = value.trim().replace(/[\s.\-()]/g, "");
    if (phone.startsWith("+84")) phone = "0" + phone.slice(3);
    return /^\d{10,11}$/.test(phone) ? phone : null;
}

// Kiểm tra email có dạng ten@mien.duoi.
function isValidEmail(email) {
    return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
}

// Tạo điều kiện tìm tài khoản theo định danh đăng nhập: có "@" là email, ngược lại là số điện thoại.
function getIdentifierFilter(identifier) {
    if (typeof identifier !== "string" || !identifier.trim()) return null;

    if (identifier.includes("@")) {
        const email = normalizeEmail(identifier);
        return email ? { email } : null;
    }

    const soDienThoai = normalizePhone(identifier);
    return soDienThoai ? { soDienThoai } : null;
}

// Ghi `changes` vào tài khoản rồi lưu tài khoản và hồ sơ (độc giả/nhân viên) gắn với nó.
// Không có transaction nên nếu lưu hồ sơ lỗi thì trả tài khoản về giá trị cũ,
// để email/số điện thoại đăng nhập không lệch với thông tin trên hồ sơ.
async function saveAccountAndProfile(account, changes, profile) {
    const previous = {};
    for (const key of Object.keys(changes)) previous[key] = account.get(key);
    account.set(changes);
    await account.save();
    try {
        await profile.save();
    } catch (error) {
        account.set(previous);
        await account.save().catch(rollbackError => {
            console.error("Không thể hoàn tác tài khoản sau khi lưu hồ sơ thất bại:", rollbackError);
        });
        throw error;
    }
}

// Đọc tài khoản của phiên hiện tại. Trả về { account } khi phiên hợp lệ, { error } khi phiên
// không còn dùng được (tài khoản bị khóa/xóa, mật khẩu đã đổi — phiên bị hủy luôn), hoặc {} khi chưa đăng nhập.
async function loadSessionAccount(req) {
    const accountId = req.session && req.session.accountId;
    if (!accountId) return {};

    const account = await TaiKhoan.findById(accountId);
    if (!account || !account.active) {
        req.session.destroy(() => {});
        return { error: "Phiên đăng nhập không hợp lệ" };
    }
    // Phiên mở trước lần đổi/đặt lại mật khẩu gần nhất không còn hiệu lực.
    if (
        account.matKhauDoiLuc &&
        !(req.session.loginAt >= account.matKhauDoiLuc.getTime())
    ) {
        req.session.destroy(() => {});
        return { error: "Mật khẩu đã được thay đổi, vui lòng đăng nhập lại" };
    }
    // Khóa do nợ phạt quá hạn nộp có hiệu lực ngay với phiên đang mở, như khóa tay của admin.
    if (account.vaiTro === "docgia" && account.docGiaId) {
        const fines = await fineStatus(account.docGiaId);
        if (fines.locked) {
            req.session.destroy(() => {});
            return { error: fineLockMessage(fines) };
        }
    }
    return { account };
}

// Middleware bắt buộc đăng nhập: đọc tài khoản từ phiên, chặn tài khoản bị khóa, gắn vào req.account.
async function requireAuth(req, res, next) {
    try {
        const { account, error } = await loadSessionAccount(req);
        if (!account) {
            return res.status(401).json({ message: error || "Vui lòng đăng nhập" });
        }
        req.account = account;
        return next();
    } catch (error) {
        return next(error);
    }
}

// Middleware đăng nhập tùy chọn cho API công khai: có phiên hợp lệ thì gắn req.account,
// không có thì vẫn cho đi tiếp (req.account để trống) thay vì trả 401.
async function optionalAuth(req, res, next) {
    try {
        const { account } = await loadSessionAccount(req);
        if (account) req.account = account;
        return next();
    } catch (error) {
        return next(error);
    }
}

// Middleware phân quyền: chỉ cho các vai trò được liệt kê đi tiếp, còn lại trả 403.
function authorize(...roles) {
    return (req, res, next) => {
        if (!req.account || !roles.includes(req.account.vaiTro)) {
            return res.status(403).json({ message: "Bạn không có quyền thực hiện thao tác này" });
        }
        return next();
    };
}

module.exports = {
    normalizeEmail,
    normalizePhone,
    isValidEmail,
    getIdentifierFilter,
    saveAccountAndProfile,
    requireAuth,
    optionalAuth,
    authorize
};
