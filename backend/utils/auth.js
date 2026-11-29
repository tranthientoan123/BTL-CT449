const TaiKhoan = require("../models/TaiKhoan");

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

// Middleware bắt buộc đăng nhập: đọc tài khoản từ phiên, chặn tài khoản bị khóa, gắn vào req.account.
async function requireAuth(req, res, next) {
    try {
        const accountId = req.session && req.session.accountId;
        if (!accountId) {
            return res.status(401).json({ message: "Vui lòng đăng nhập" });
        }

        const account = await TaiKhoan.findById(accountId);
        if (!account || !account.active) {
            req.session.destroy(() => {});
            return res.status(401).json({ message: "Phiên đăng nhập không hợp lệ" });
        }
        // Phiên mở trước lần đổi/đặt lại mật khẩu gần nhất không còn hiệu lực.
        if (
            account.matKhauDoiLuc &&
            !(req.session.loginAt >= account.matKhauDoiLuc.getTime())
        ) {
            req.session.destroy(() => {});
            return res.status(401).json({ message: "Mật khẩu đã được thay đổi, vui lòng đăng nhập lại" });
        }

        req.account = account;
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
    requireAuth,
    authorize
};
