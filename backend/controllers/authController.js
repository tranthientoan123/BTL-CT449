const bcrypt = require("bcryptjs");
const DocGia = require("../models/DocGia");
const NhanVien = require("../models/NhanVien");
const TaiKhoan = require("../models/TaiKhoan");
const generateBusinessCode = require("../utils/generateBusinessCode");
const {
    normalizeEmail,
    normalizePhone,
    isValidEmail,
    getIdentifierFilter
} = require("../utils/auth");
const { createLoginLimiter } = require("../utils/rateLimit");
const { validateReaderProfile, updateReaderProfile } = require("../utils/readerProfile");

const PASSWORD_MIN_LENGTH = 8;
const PASSWORD_MAX_LENGTH = 128;
const loginLimiter = createLoginLimiter();

function isValidPassword(password) {
    return typeof password === "string" &&
        password.length >= PASSWORD_MIN_LENGTH &&
        password.length <= PASSWORD_MAX_LENGTH;
}

function startSession(req, accountId) {
    return new Promise((resolve, reject) => {
        req.session.regenerate(error => {
            if (error) return reject(error);
            req.session.accountId = String(accountId);
            req.session.save(saveError => saveError ? reject(saveError) : resolve());
        });
    });
}

function publicAccount(account, name) {
    return {
        id: String(account._id),
        vaiTro: account.vaiTro,
        ten: name,
        email: account.email || null,
        soDienThoai: account.soDienThoai || null
    };
}

const register = async (req, res) => {
    const email = normalizeEmail(req.body && req.body.email);
    const phoneInput = req.body && req.body.soDienThoai;
    const soDienThoai = normalizePhone(phoneInput);
    const password = req.body && req.body.password;

    if (req.body && req.body.email && !email) {
        return res.status(400).json({ message: "Email không hợp lệ" });
    }
    if (phoneInput && !soDienThoai) {
        return res.status(400).json({ message: "Số điện thoại không hợp lệ" });
    }
    if (email && !isValidEmail(email)) {
        return res.status(400).json({ message: "Email không hợp lệ" });
    }
    if (!email && !soDienThoai) {
        return res.status(400).json({ message: "Hãy nhập email hoặc số điện thoại" });
    }
    if (!isValidPassword(password)) {
        return res.status(400).json({ message: "Mật khẩu phải có từ 8 đến 128 ký tự" });
    }
    const profile = validateReaderProfile({ ...req.body, dienThoai: phoneInput });
    if (profile.error) {
        return res.status(400).json({ message: profile.error });
    }

    let docGia;
    let account;
    try {
        const identifiers = [];
        if (email) identifiers.push({ email });
        if (soDienThoai) identifiers.push({ soDienThoai });
        if (await TaiKhoan.exists({ $or: identifiers })) {
            return res.status(409).json({ message: "Email hoặc số điện thoại đã được đăng ký" });
        }

        docGia = await DocGia.create({
            maDocGia: await generateBusinessCode("docGia", "DG"),
            ...profile.values
        });

        account = await TaiKhoan.create({
            email: email || undefined,
            soDienThoai: soDienThoai || undefined,
            passwordHash: await bcrypt.hash(password, 12),
            vaiTro: "docgia",
            docGiaId: docGia._id
        });

        await startSession(req, account._id);
        return res.status(201).json({
            message: "Đăng ký thành công",
            account: publicAccount(account, `${docGia.hoLot} ${docGia.ten}`.trim())
        });
    } catch (error) {
        if (account) {
            await account.deleteOne().catch(cleanupError => {
                console.error("Không thể dọn tài khoản sau đăng ký thất bại:", cleanupError);
            });
        }
        if (docGia) {
            await docGia.deleteOne().catch(cleanupError => {
                console.error("Không thể dọn hồ sơ độc giả sau đăng ký thất bại:", cleanupError);
            });
        }
        if (error.code === 11000) {
            return res.status(409).json({ message: "Email, số điện thoại hoặc mã độc giả đã tồn tại" });
        }
        console.error("Không thể đăng ký tài khoản độc giả:", error);
        return res.status(400).json({ message: "Không thể đăng ký tài khoản" });
    }
};

const login = async (req, res) => {
    const identifier = req.body && req.body.identifier;
    const retryAfter = loginLimiter.retryAfter(req.ip, identifier);
    if (retryAfter > 0) {
        res.set("Retry-After", String(retryAfter));
        return res.status(429).json({
            message: `Đăng nhập sai quá nhiều lần. Vui lòng thử lại sau ${Math.ceil(retryAfter / 60)} phút.`
        });
    }

    try {
        const filter = getIdentifierFilter(identifier);
        const password = req.body && req.body.password;
        if (!filter || typeof password !== "string") {
            loginLimiter.recordFailure(req.ip, identifier);
            return res.status(401).json({ message: "Thông tin đăng nhập không chính xác" });
        }

        const account = await TaiKhoan.findOne(filter).select("+passwordHash");
        if (!account || !(await bcrypt.compare(password, account.passwordHash))) {
            loginLimiter.recordFailure(req.ip, identifier);
            return res.status(401).json({ message: "Thông tin đăng nhập không chính xác" });
        }
        if (!account.active) {
            return res.status(403).json({ message: "Tài khoản đã bị khóa. Vui lòng liên hệ thư viện." });
        }
        loginLimiter.reset(req.ip, identifier);

        let name = "";
        if (account.docGiaId) {
            const docGia = await DocGia.findById(account.docGiaId).select("hoLot ten");
            name = docGia ? `${docGia.hoLot} ${docGia.ten}`.trim() : "";
        } else if (account.nhanVienId) {
            const nhanVien = await NhanVien.findById(account.nhanVienId).select("hoTenNV");
            name = nhanVien ? nhanVien.hoTenNV : "";
        }

        await startSession(req, account._id);
        return res.json({
            message: "Đăng nhập thành công",
            account: publicAccount(account, name)
        });
    } catch (error) {
        console.error("Không thể đăng nhập:", error);
        return res.status(500).json({ message: "Không thể đăng nhập lúc này" });
    }
};

const me = async (req, res) => {
    try {
        let name = "";
        if (req.account.docGiaId) {
            const docGia = await DocGia.findById(req.account.docGiaId).select("hoLot ten");
            name = docGia ? `${docGia.hoLot} ${docGia.ten}`.trim() : "";
        } else if (req.account.nhanVienId) {
            const nhanVien = await NhanVien.findById(req.account.nhanVienId).select("hoTenNV");
            name = nhanVien ? nhanVien.hoTenNV : "";
        }
        return res.json({ account: publicAccount(req.account, name) });
    } catch (error) {
        console.error("Không thể đọc phiên đăng nhập:", error);
        return res.status(500).json({ message: "Không thể đọc thông tin tài khoản" });
    }
};

const logout = async (req, res) => {
    if (!req.session) return res.json({ message: "Đã đăng xuất" });
    req.session.destroy(error => {
        if (error) {
            console.error("Không thể kết thúc phiên đăng nhập:", error);
            return res.status(500).json({ message: "Không thể đăng xuất" });
        }
        res.clearCookie("qtlv.sid", {
            httpOnly: true,
            sameSite: "lax",
            secure: process.env.NODE_ENV === "production",
            path: "/"
        });
        return res.json({ message: "Đã đăng xuất" });
    });
};

// Hồ sơ của người đang đăng nhập: độc giả trả về DocGia, nhân viên trả về NhanVien.
const getProfile = async (req, res) => {
    try {
        if (req.account.docGiaId) {
            const docGia = await DocGia.findById(req.account.docGiaId).lean();
            if (!docGia) return res.status(404).json({ message: "Không tìm thấy hồ sơ độc giả" });
            return res.json({ vaiTro: req.account.vaiTro, hoSo: docGia });
        }
        if (req.account.nhanVienId) {
            const nhanVien = await NhanVien.findById(req.account.nhanVienId).lean();
            if (!nhanVien) return res.status(404).json({ message: "Không tìm thấy hồ sơ nhân viên" });
            return res.json({ vaiTro: req.account.vaiTro, hoSo: nhanVien });
        }
        return res.json({ vaiTro: req.account.vaiTro, hoSo: null });
    } catch (error) {
        console.error("Không thể đọc hồ sơ:", error);
        return res.status(500).json({ message: "Không thể đọc hồ sơ" });
    }
};

// Độc giả tự cập nhật hồ sơ cá nhân.
const updateProfile = async (req, res) => {
    if (req.account.vaiTro !== "docgia" || !req.account.docGiaId) {
        return res.status(403).json({ message: "Chỉ độc giả được tự cập nhật hồ sơ tại đây" });
    }
    try {
        const docGia = await DocGia.findById(req.account.docGiaId);
        if (!docGia) return res.status(404).json({ message: "Không tìm thấy hồ sơ độc giả" });

        const result = await updateReaderProfile(docGia, req.body);
        if (result.status) {
            return res.status(result.status).json({ message: result.message });
        }
        return res.json({ message: "Đã cập nhật hồ sơ", hoSo: result.docGia });
    } catch (error) {
        if (error.code === 11000) {
            return res.status(409).json({ message: "Email hoặc số điện thoại đã được tài khoản khác sử dụng" });
        }
        console.error("Không thể cập nhật hồ sơ:", error);
        return res.status(400).json({ message: "Không thể cập nhật hồ sơ" });
    }
};

const changePassword = async (req, res) => {
    const matKhauCu = req.body && req.body.matKhauCu;
    const matKhauMoi = req.body && req.body.matKhauMoi;
    if (typeof matKhauCu !== "string" || !matKhauCu) {
        return res.status(400).json({ message: "Hãy nhập mật khẩu hiện tại" });
    }
    if (!isValidPassword(matKhauMoi)) {
        return res.status(400).json({ message: "Mật khẩu mới phải có từ 8 đến 128 ký tự" });
    }
    if (matKhauCu === matKhauMoi) {
        return res.status(400).json({ message: "Mật khẩu mới phải khác mật khẩu hiện tại" });
    }

    try {
        const account = await TaiKhoan.findById(req.account._id).select("+passwordHash");
        if (!account || !(await bcrypt.compare(matKhauCu, account.passwordHash))) {
            return res.status(400).json({ message: "Mật khẩu hiện tại không đúng" });
        }
        account.passwordHash = await bcrypt.hash(matKhauMoi, 12);
        await account.save();
        return res.json({ message: "Đã đổi mật khẩu" });
    } catch (error) {
        console.error("Không thể đổi mật khẩu:", error);
        return res.status(500).json({ message: "Không thể đổi mật khẩu" });
    }
};

module.exports = {
    register,
    login,
    me,
    logout,
    getProfile,
    updateProfile,
    changePassword,
    loginLimiter
};
