const TaiKhoan = require("../models/TaiKhoan");

function normalizeEmail(value) {
    if (typeof value !== "string" || !value.trim()) return null;
    return value.trim().toLowerCase();
}

function normalizePhone(value) {
    if (typeof value !== "string" || !value.trim()) return null;
    const phone = value.trim().replace(/[^\d+]/g, "");
    return /^\+?\d{8,15}$/.test(phone) ? phone : null;
}

function isValidEmail(email) {
    return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
}

function getIdentifierFilter(identifier) {
    if (typeof identifier !== "string" || !identifier.trim()) return null;

    if (identifier.includes("@")) {
        const email = normalizeEmail(identifier);
        return email ? { email } : null;
    }

    const soDienThoai = normalizePhone(identifier);
    return soDienThoai ? { soDienThoai } : null;
}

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
