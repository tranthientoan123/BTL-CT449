// Xác thực và tài khoản của chính người dùng: đăng ký, đăng nhập/đăng xuất, hồ sơ, mật khẩu, ảnh đại diện.
const crypto = require("crypto");
const bcrypt = require("bcryptjs");
const DocGia = require("../models/DocGia");
const NhanVien = require("../models/NhanVien");
const TaiKhoan = require("../models/TaiKhoan");
const DatLaiMatKhau = require("../models/DatLaiMatKhau");
const { sendMail } = require("../utils/mailer");
const { saveAvatar, removeAvatar, UploadError } = require("../utils/upload");
const generateBusinessCode = require("../utils/generateBusinessCode");
const {
    normalizeEmail,
    normalizePhone,
    isValidEmail,
    getIdentifierFilter,
    saveAccountAndProfile
} = require("../utils/auth");
const { createLoginLimiter } = require("../utils/rateLimit");
const { validateReaderProfile, updateReaderProfile } = require("../utils/readerProfile");
const { sessionCookieOptions } = require("../utils/crossOrigin");
const { fineStatus, fineLockMessage } = require("../utils/borrowRules");

const PASSWORD_MIN_LENGTH = 8;
const PASSWORD_MAX_LENGTH = 128;
const loginLimiter = createLoginLimiter();
// Giới hạn thêm theo riêng IP (20 lần sai / 15 phút, mọi tài khoản cộng dồn) để chặn kiểu
// thử một mật khẩu trên rất nhiều tài khoản; giới hạn theo IP + tài khoản ở trên không bắt được kiểu này.
const loginIpLimiter = createLoginLimiter({ maxAttempts: 20 });
// Bản băm giả để so sánh khi không có tài khoản: thời gian phản hồi vẫn như khi sai mật khẩu,
// nên không đo được thời gian để đoán email/số điện thoại nào đã đăng ký.
const DUMMY_PASSWORD_HASH = bcrypt.hashSync(crypto.randomBytes(16).toString("hex"), 12);
// Giới hạn gửi email quên mật khẩu: 3 lần / 15 phút cho mỗi IP + email.
const forgotLimiter = createLoginLimiter({ maxAttempts: 3 });
const REMEMBER_ME_MS = 30 * 24 * 60 * 60 * 1000;
const RESET_TOKEN_TTL_MS = 30 * 60 * 1000;

// Mật khẩu hợp lệ khi là chuỗi dài từ PASSWORD_MIN_LENGTH đến PASSWORD_MAX_LENGTH ký tự.
function isValidPassword(password) {
    return typeof password === "string" &&
        password.length >= PASSWORD_MIN_LENGTH &&
        password.length <= PASSWORD_MAX_LENGTH;
}

// Băm SHA-256 token đặt lại mật khẩu; database chỉ lưu bản băm nên lộ dữ liệu cũng không dùng được token.
function hashToken(token) {
    return crypto.createHash("sha256").update(token).digest("hex");
}

// Tạo phiên mới (chống session fixation). ghiNho = true: cookie giữ 30 ngày;
// ngược lại cookie mất khi đóng trình duyệt.
function startSession(req, accountId, { ghiNho = false } = {}) {
    return new Promise((resolve, reject) => {
        req.session.regenerate(error => {
            if (error) return reject(error);
            req.session.accountId = String(accountId);
            req.session.loginAt = Date.now();
            req.session.cookie.maxAge = ghiNho ? REMEMBER_ME_MS : null;
            req.session.save(saveError => saveError ? reject(saveError) : resolve());
        });
    });
}

// Thông tin tài khoản trả về cho frontend (không kèm mật khẩu hay dữ liệu nhạy cảm).
function publicAccount(account, name) {
    return {
        id: String(account._id),
        vaiTro: account.vaiTro,
        ten: name,
        email: account.email || null,
        soDienThoai: account.soDienThoai || null,
        anhDaiDien: account.anhDaiDien || null,
        coHoSo: Boolean(account.docGiaId || account.nhanVienId)
    };
}

// POST /api/auth/register: độc giả tự đăng ký, tạo hồ sơ độc giả và tài khoản rồi đăng nhập luôn.
async function register(req, res) {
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
}

// Ghi một lần đăng nhập sai vào cả hai bộ đếm (theo IP + định danh và theo riêng IP).
// Đăng nhập đúng chỉ xóa bộ đếm theo IP + định danh: bộ đếm theo IP tự hết sau 15 phút,
// để kẻ tấn công không thể đăng nhập tài khoản của chính mình nhằm xóa bộ đếm.
function recordLoginFailure(ip, identifier) {
    loginLimiter.recordFailure(ip, identifier);
    loginIpLimiter.recordFailure(ip, "");
}

// POST /api/auth/login: đăng nhập bằng email hoặc số điện thoại, có giới hạn số lần nhập sai.
async function login(req, res) {
    const identifier = req.body && req.body.identifier;
    // Định danh rỗng: bộ đếm của loginIpLimiter chỉ tính theo IP.
    const retryAfter = Math.max(
        loginLimiter.retryAfter(req.ip, identifier),
        loginIpLimiter.retryAfter(req.ip, "")
    );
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
            recordLoginFailure(req.ip, identifier);
            return res.status(401).json({ message: "Thông tin đăng nhập không chính xác" });
        }

        const account = await TaiKhoan.findOne(filter).select("+passwordHash");
        // Luôn chạy bcrypt.compare (với bản băm giả khi không có tài khoản) để thời gian xử lý như nhau.
        const passwordOk = await bcrypt.compare(password, account ? account.passwordHash : DUMMY_PASSWORD_HASH);
        if (!account || !passwordOk) {
            recordLoginFailure(req.ip, identifier);
            return res.status(401).json({ message: "Thông tin đăng nhập không chính xác" });
        }
        if (!account.active) {
            return res.status(403).json({ message: "Tài khoản đã bị khóa. Vui lòng liên hệ thư viện." });
        }
        // Độc giả có khoản phạt quá hạn nộp bị khóa tự động; nộp đủ là đăng nhập lại được.
        if (account.vaiTro === "docgia" && account.docGiaId) {
            const fines = await fineStatus(account.docGiaId);
            if (fines.locked) {
                return res.status(403).json({ code: "FINE_LOCKED", message: fineLockMessage(fines) });
            }
        }
        loginLimiter.reset(req.ip, identifier);
        await TaiKhoan.updateOne({ _id: account._id }, { $set: { dangNhapGanNhat: new Date() } });

        let name = "";
        if (account.docGiaId) {
            const docGia = await DocGia.findById(account.docGiaId).select("hoLot ten");
            name = docGia ? `${docGia.hoLot} ${docGia.ten}`.trim() : "";
        } else if (account.nhanVienId) {
            const nhanVien = await NhanVien.findById(account.nhanVienId).select("hoTenNV");
            name = nhanVien ? nhanVien.hoTenNV : "";
        }

        await startSession(req, account._id, { ghiNho: req.body.ghiNho === true });
        return res.json({
            message: "Đăng nhập thành công",
            account: publicAccount(account, name)
        });
    } catch (error) {
        console.error("Không thể đăng nhập:", error);
        return res.status(500).json({ message: "Không thể đăng nhập lúc này" });
    }
}

// GET /api/auth/me: thông tin tài khoản đang đăng nhập kèm họ tên lấy từ hồ sơ độc giả/nhân viên.
async function me(req, res) {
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
}

// POST /api/auth/logout: hủy phiên trên server và xóa cookie phiên.
async function logout(req, res) {
    if (!req.session) return res.json({ message: "Đã đăng xuất" });
    req.session.destroy(error => {
        if (error) {
            console.error("Không thể kết thúc phiên đăng nhập:", error);
            return res.status(500).json({ message: "Không thể đăng xuất" });
        }
        res.clearCookie("qtlv.sid", { ...sessionCookieOptions(), path: "/" });
        return res.json({ message: "Đã đăng xuất" });
    });
}

// GET /api/auth/ho-so: hồ sơ của người đang đăng nhập (độc giả trả về DocGia, nhân viên trả về NhanVien).
async function getProfile(req, res) {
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
}

// Độc giả tự cập nhật hồ sơ cá nhân.
// Nhân viên/admin có hồ sơ nhân viên tự sửa họ tên, liên hệ, địa chỉ.
// Chức vụ và vai trò chỉ admin đổi được ở trang quản lý nhân viên.
async function updateStaffProfile(req, res) {
    const body = req.body || {};
    const hoTenNV = typeof body.hoTenNV === "string" ? body.hoTenNV.trim() : "";
    if (!hoTenNV || hoTenNV.length > 100) {
        return res.status(400).json({ message: "Họ tên là bắt buộc và tối đa 100 ký tự" });
    }
    const email = normalizeEmail(body.email);
    if (body.email && (!email || !isValidEmail(email))) {
        return res.status(400).json({ message: "Email không hợp lệ" });
    }
    const soDienThoai = normalizePhone(body.soDienThoai);
    if (body.soDienThoai && !soDienThoai) {
        return res.status(400).json({ message: "Số điện thoại không hợp lệ" });
    }
    if (!email && !soDienThoai) {
        return res.status(400).json({ message: "Cần giữ lại email hoặc số điện thoại để đăng nhập" });
    }
    const diaChi = typeof body.diaChi === "string" ? body.diaChi.trim() : "";
    if (diaChi.length > 300) {
        return res.status(400).json({ message: "Địa chỉ tối đa 300 ký tự" });
    }

    try {
        const nhanVien = await NhanVien.findById(req.account.nhanVienId);
        if (!nhanVien) return res.status(404).json({ message: "Không tìm thấy hồ sơ nhân viên" });

        nhanVien.hoTenNV = hoTenNV;
        nhanVien.email = email || undefined;
        nhanVien.soDienThoai = body.soDienThoai ? String(body.soDienThoai).trim() : undefined;
        nhanVien.diaChi = diaChi || undefined;
        await nhanVien.validate();

        await saveAccountAndProfile(req.account, {
            email: email || undefined,
            soDienThoai: soDienThoai || undefined
        }, nhanVien);
        return res.json({ message: "Đã cập nhật hồ sơ", hoSo: nhanVien });
    } catch (error) {
        if (error.code === 11000) {
            return res.status(409).json({ message: "Email hoặc số điện thoại đã được tài khoản khác sử dụng" });
        }
        console.error("Không thể cập nhật hồ sơ nhân viên:", error);
        return res.status(400).json({ message: "Không thể cập nhật hồ sơ" });
    }
}

// PUT /api/auth/ho-so: cập nhật hồ sơ của chính mình (nhân viên hoặc độc giả).
async function updateProfile(req, res) {
    if (req.account.nhanVienId) {
        return updateStaffProfile(req, res);
    }
    if (req.account.vaiTro !== "docgia" || !req.account.docGiaId) {
        return res.status(403).json({ message: "Tài khoản này không gắn hồ sơ để cập nhật" });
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
}

// PUT /api/auth/doi-mat-khau: đổi mật khẩu, bắt buộc nhập đúng mật khẩu hiện tại.
async function changePassword(req, res) {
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
        account.matKhauDoiLuc = new Date();
        await account.save();
        // Các phiên khác (thiết bị khác) bị đăng xuất; phiên hiện tại được giữ lại.
        req.session.loginAt = Date.now();
        await new Promise((resolve, reject) =>
            req.session.save(error => error ? reject(error) : resolve()));
        return res.json({ message: "Đã đổi mật khẩu" });
    } catch (error) {
        console.error("Không thể đổi mật khẩu:", error);
        return res.status(500).json({ message: "Không thể đổi mật khẩu" });
    }
}

// POST /api/auth/quen-mat-khau: gửi link đặt lại mật khẩu; luôn trả cùng một thông báo để không lộ email nào đã đăng ký.
async function forgotPassword(req, res) {
    const email = normalizeEmail(req.body && req.body.email);
    if (!email || !isValidEmail(email)) {
        return res.status(400).json({ message: "Hãy nhập email hợp lệ" });
    }
    const genericMessage = "Nếu email đã đăng ký, chúng tôi đã gửi hướng dẫn đặt lại mật khẩu. Liên kết có hiệu lực trong 30 phút.";

    const retryAfter = forgotLimiter.retryAfter(req.ip, email);
    if (retryAfter > 0) {
        res.set("Retry-After", String(retryAfter));
        return res.status(429).json({ message: `Bạn đã yêu cầu quá nhiều lần. Thử lại sau ${Math.ceil(retryAfter / 60)} phút.` });
    }
    forgotLimiter.recordFailure(req.ip, email);

    try {
        const account = await TaiKhoan.findOne({ email, active: true });
        if (account) {
            const token = crypto.randomBytes(32).toString("hex");
            await DatLaiMatKhau.deleteMany({ taiKhoanId: account._id, daDungLuc: null });
            await DatLaiMatKhau.create({
                taiKhoanId: account._id,
                tokenHash: hashToken(token),
                hetHan: new Date(Date.now() + RESET_TOKEN_TTL_MS)
            });
            const baseUrl = (process.env.APP_URL || `${req.protocol}://${req.get("host")}`).replace(/\/$/, "");
            const link = `${baseUrl}/dat-lai-mat-khau?token=${token}`;
            await sendMail({
                to: email,
                subject: "Đặt lại mật khẩu – Thư viện",
                text: `Bạn (hoặc ai đó) vừa yêu cầu đặt lại mật khẩu.\n\nMở liên kết sau trong 30 phút để đặt mật khẩu mới:\n${link}\n\nNếu không phải bạn yêu cầu, hãy bỏ qua email này.`
            });
        }
        return res.json({ message: genericMessage });
    } catch (error) {
        console.error("Không thể xử lý quên mật khẩu:", error);
        return res.status(500).json({ message: "Không thể gửi email lúc này, vui lòng thử lại sau" });
    }
}

// Tìm yêu cầu đặt lại mật khẩu còn hiệu lực (chưa dùng, chưa hết hạn) theo token trong liên kết email.
async function findValidResetToken(token) {
    if (typeof token !== "string" || !/^[a-f0-9]{64}$/.test(token)) return null;
    return DatLaiMatKhau.findOne({
        tokenHash: hashToken(token),
        daDungLuc: null,
        hetHan: { $gt: new Date() }
    });
}

// GET /api/auth/dat-lai-mat-khau/kiem-tra: kiểm tra liên kết đặt lại mật khẩu còn dùng được không.
async function checkResetToken(req, res) {
    try {
        const record = await findValidResetToken(req.query.token);
        if (!record) {
            return res.status(400).json({ message: "Liên kết đặt lại mật khẩu không hợp lệ hoặc đã hết hạn" });
        }
        return res.json({ hopLe: true });
    } catch (error) {
        return res.status(500).json({ message: "Không thể kiểm tra liên kết", error: error.message });
    }
}

// POST /api/auth/dat-lai-mat-khau: đặt mật khẩu mới bằng token, sau đó token không dùng lại được.
async function resetPassword(req, res) {
    const { token, matKhauMoi } = req.body || {};
    if (!isValidPassword(matKhauMoi)) {
        return res.status(400).json({ message: "Mật khẩu mới phải có từ 8 đến 128 ký tự" });
    }
    try {
        const record = await findValidResetToken(token);
        if (!record) {
            return res.status(400).json({ message: "Liên kết đặt lại mật khẩu không hợp lệ hoặc đã hết hạn" });
        }
        // Đánh dấu đã dùng trước (atomic) để một token không dùng được hai lần.
        const claimed = await DatLaiMatKhau.findOneAndUpdate(
            { _id: record._id, daDungLuc: null },
            { $set: { daDungLuc: new Date() } }
        );
        if (!claimed) {
            return res.status(400).json({ message: "Liên kết đặt lại mật khẩu đã được sử dụng" });
        }
        const account = await TaiKhoan.findById(record.taiKhoanId);
        if (!account || !account.active) {
            return res.status(400).json({ message: "Tài khoản không còn hoạt động" });
        }
        account.passwordHash = await bcrypt.hash(matKhauMoi, 12);
        account.matKhauDoiLuc = new Date();
        await account.save();
        await DatLaiMatKhau.deleteMany({ taiKhoanId: account._id, daDungLuc: null });
        return res.json({ message: "Đã đặt lại mật khẩu. Hãy đăng nhập bằng mật khẩu mới." });
    } catch (error) {
        console.error("Không thể đặt lại mật khẩu:", error);
        return res.status(500).json({ message: "Không thể đặt lại mật khẩu lúc này" });
    }
}

// PUT /api/auth/anh-dai-dien (multipart, trường "anh"): đặt hoặc thay ảnh đại diện của chính mình.
async function setAvatar(req, res) {
    let savedPath = null;
    try {
        if (!req.file) {
            return res.status(400).json({ message: "Hãy chọn một ảnh (trường \"anh\")" });
        }
        savedPath = await saveAvatar(req.file);
        const before = await TaiKhoan.findByIdAndUpdate(
            req.account._id,
            { $set: { anhDaiDien: savedPath } },
            { returnDocument: "before" }
        ).select("anhDaiDien").lean();
        if (before && before.anhDaiDien && before.anhDaiDien !== savedPath) {
            await removeAvatar(before.anhDaiDien);
        }
        return res.json({ anhDaiDien: savedPath });
    } catch (error) {
        if (savedPath) await removeAvatar(savedPath);
        if (error instanceof UploadError) return res.status(400).json({ message: error.message });
        return res.status(500).json({ message: "Không thể lưu ảnh đại diện", error: error.message });
    }
}

// DELETE /api/auth/anh-dai-dien: gỡ ảnh đại diện của chính mình.
async function removeOwnAvatar(req, res) {
    try {
        const before = await TaiKhoan.findByIdAndUpdate(
            req.account._id,
            { $set: { anhDaiDien: null } },
            { returnDocument: "before" }
        ).select("anhDaiDien").lean();
        if (before && before.anhDaiDien) await removeAvatar(before.anhDaiDien);
        return res.json({ anhDaiDien: null });
    } catch (error) {
        return res.status(500).json({ message: "Không thể gỡ ảnh đại diện", error: error.message });
    }
}

module.exports = {
    setAvatar,
    removeOwnAvatar,
    register,
    login,
    me,
    logout,
    getProfile,
    updateProfile,
    changePassword,
    forgotPassword,
    checkResetToken,
    resetPassword
};
