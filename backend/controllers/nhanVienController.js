const NhanVien = require("../models/NhanVien");
const ChiTietMuon = require("../models/ChiTietMuon");
const TaiKhoan = require("../models/TaiKhoan");
const { deleteAccountRecord } = require("../utils/accountDeletion");
const bcrypt = require("bcryptjs");
const mongoose = require("mongoose");
const generateBusinessCode = require("../utils/generateBusinessCode");
const {
    normalizeEmail,
    normalizePhone,
    isValidEmail
} = require("../utils/auth");

// Kiểm tra email, số điện thoại và mật khẩu của tài khoản nhân viên
// (requirePassword = true khi thêm mới). Trả về { error } hoặc dữ liệu đã chuẩn hóa.
function validateAccountDetails(body, requirePassword) {
    body = body || {};
    const email = normalizeEmail(body.email);
    const soDienThoai = normalizePhone(body.soDienThoai);
    if (body.email && (!email || !isValidEmail(email))) {
        return { error: "Email không hợp lệ" };
    }
    if (body.soDienThoai && !soDienThoai) {
        return { error: "Số điện thoại không hợp lệ" };
    }
    if (!email && !soDienThoai) {
        return { error: "Nhân viên cần có email hoặc số điện thoại để đăng nhập" };
    }
    if (
        (requirePassword || body.password) &&
        (typeof body.password !== "string" || body.password.length < 8 || body.password.length > 128)
    ) {
        return { error: "Mật khẩu phải có từ 8 đến 128 ký tự" };
    }
    return { email, soDienThoai };
}

// GET /api/nhan-vien: danh sách nhân viên kèm vai trò và trạng thái tài khoản.
async function getAll(req, res) {
    try {
        const nhanViens = await NhanVien.find().lean();
        const accounts = await TaiKhoan.find({
            nhanVienId: { $in: nhanViens.map(nhanVien => nhanVien._id) }
        }).select("nhanVienId vaiTro active").lean();
        const accountsByEmployee = new Map(accounts.map(account => [
            String(account.nhanVienId),
            account
        ]));
        res.json(nhanViens.map(nhanVien => {
            const account = accountsByEmployee.get(String(nhanVien._id));
            return {
                ...nhanVien,
                vaiTro: account ? account.vaiTro : "nhanvien",
                taiKhoanHoatDong: account ? account.active !== false : false
            };
        }));
    } catch (error) {
        res.status(500).json({
            message: "Lỗi lấy danh sách nhân viên",
            error: error.message
        });
    }
}

// GET /api/nhan-vien/:id: chi tiết một nhân viên.
async function getById(req, res) {
    try {
        const nhanVien = await NhanVien.findById(req.params.id);

        if (!nhanVien) {
            return res.status(404).json({
                message: "Không tìm thấy nhân viên"
            });
        }

        const account = await TaiKhoan.findOne({ nhanVienId: nhanVien._id }).select("vaiTro active");
        return res.json({
            ...nhanVien.toObject(),
            vaiTro: account ? account.vaiTro : "nhanvien",
            taiKhoanHoatDong: account ? account.active !== false : false
        });
    } catch (error) {
        res.status(500).json({
            message: "Lỗi tìm nhân viên",
            error: error.message
        });
    }
}

// POST /api/nhan-vien: admin thêm nhân viên, tạo luôn tài khoản đăng nhập (mật khẩu được băm bcrypt).
async function create(req, res) {
    const accountDetails = validateAccountDetails(req.body, true);
    if (accountDetails.error) {
        return res.status(400).json({ message: accountDetails.error });
    }
    const vaiTro = req.body && req.body.vaiTro ? req.body.vaiTro : "nhanvien";
    if (!["admin", "nhanvien"].includes(vaiTro)) {
        return res.status(400).json({ message: "Vai trò nhân viên không hợp lệ" });
    }

    let nhanVien;
    try {
        nhanVien = new NhanVien ({
            msnv: await generateBusinessCode("nhanVien", "NV"),
            hoTenNV: req.body.hoTenNV,
            email: accountDetails.email || undefined,
            chucVu: req.body.chucVu,
            diaChi: req.body.diaChi,
            soDienThoai: req.body.soDienThoai
        });

        const result = await nhanVien.save();
        await TaiKhoan.create({
            email: accountDetails.email || undefined,
            soDienThoai: accountDetails.soDienThoai || undefined,
            passwordHash: await bcrypt.hash(req.body.password, 12),
            vaiTro,
            nhanVienId: result._id
        });
        return res.status(201).json({ ...result.toObject(), vaiTro });
    } catch (error) {
        if (nhanVien && nhanVien._id) {
            await NhanVien.deleteOne({ _id: nhanVien._id }).catch(cleanupError => {
                console.error("Không thể dọn hồ sơ nhân viên sau khi tạo tài khoản thất bại:", cleanupError);
            });
        }
        return res.status(error.code === 11000 ? 409 : 400).json({
            message: error.code === 11000
                ? "Email, số điện thoại hoặc mã nhân viên đã tồn tại"
                : "Không thể thêm nhân viên"
        });
    }
}

// PUT /api/nhan-vien/:id: cập nhật hồ sơ và tài khoản nhân viên; đổi mật khẩu nếu có nhập mật khẩu mới.
// Không cho hạ quyền admin cuối cùng để hệ thống luôn còn người quản trị.
async function update(req, res) {
    const accountDetails = validateAccountDetails(req.body, false);
    if (accountDetails.error) {
        return res.status(400).json({ message: accountDetails.error });
    }
    const requestedRole = req.body && req.body.vaiTro;
    if (requestedRole && !["admin", "nhanvien"].includes(requestedRole)) {
        return res.status(400).json({ message: "Vai trò nhân viên không hợp lệ" });
    }

    try {
        const nhanVien = await NhanVien.findById(req.params.id);
        if (!nhanVien) {
            return res.status(404).json({
                message: "Không tìm thấy nhân viên"
            });
        }

        const account = await TaiKhoan.findOne({ nhanVienId: nhanVien._id }).select("+passwordHash");
        if (!account) {
            return res.status(409).json({
                message: "Tài khoản nhân viên chưa được chuyển đổi; hãy chạy migration tài khoản"
            });
        }
        const vaiTro = requestedRole || account.vaiTro;
        if (
            account.vaiTro === "admin" &&
            vaiTro !== "admin" &&
            await TaiKhoan.countDocuments({ vaiTro: "admin", active: true }) <= 1
        ) {
            return res.status(409).json({
                message: "Không thể hạ quyền admin duy nhất"
            });
        }

        nhanVien.hoTenNV = req.body.hoTenNV;
        nhanVien.email = accountDetails.email || undefined;
        nhanVien.chucVu = req.body.chucVu;
        nhanVien.diaChi = req.body.diaChi;
        nhanVien.soDienThoai = req.body.soDienThoai;
        await nhanVien.validate();

        account.email = accountDetails.email || undefined;
        account.soDienThoai = accountDetails.soDienThoai || undefined;
        account.vaiTro = vaiTro;
        if (req.body.password) {
            account.passwordHash = await bcrypt.hash(req.body.password, 12);
        }
        await account.save();
        await nhanVien.save();

        return res.json({ ...nhanVien.toObject(), vaiTro });

    } catch (error) {
        return res.status(error.code === 11000 ? 409 : 400).json({
            message: "Không thể cập nhật nhân viên",
        });
    }
}

// DELETE /api/nhan-vien/:id: xóa nhân viên. Nếu còn phụ trách phiếu chưa xong thì phải chọn người nhận bàn giao.
async function remove(req, res) {
    try {
        const nhanVienId = req.params.id;

        if (!mongoose.isValidObjectId(nhanVienId)) {
            return res.status(400).json({
                message: "ID nhân viên không hợp lệ"
            });
        }

        const nhanVien = await NhanVien.findById(nhanVienId);
        if (!nhanVien) {
            return res.status(404).json({
                message: "Không tìm thấy nhân viên"
            });
        }

        // Phiếu còn mở: chưa trả sách và không bị từ chối
        // (chờ duyệt, chờ nhận sách hoặc đang mượn).
        const filterPhieuChuaTra = {
            nhanVienId: nhanVien._id,
            ngayTra: null,
            trangThaiDuyet: { $nin: ["tuChoi", "quaHanNhan"] }
        };

        const soPhieuChuaTra =
            await ChiTietMuon.countDocuments(filterPhieuChuaTra);
        const account = await TaiKhoan.findOne({ nhanVienId: nhanVien._id });
        if (
            account &&
            account.vaiTro === "admin" &&
            await TaiKhoan.countDocuments({ vaiTro: "admin", active: true }) <= 1
        ) {
            return res.status(409).json({
                message: "Không thể xóa admin duy nhất"
            });
        }

        if (soPhieuChuaTra > 0) {
            const replacementId =
                req.body && req.body.replacementNhanVienId;

            if (!replacementId) {
                return res.status(409).json({
                    code: "REPLACEMENT_REQUIRED",
                    message: "Hãy chọn nhân viên thay thế",
                    count: soPhieuChuaTra
                });
            }

            if (!mongoose.isValidObjectId(replacementId)) {
                return res.status(400).json({
                    message: "ID nhân viên thay thế không hợp lệ"
                });
            }

            if (String(replacementId) === String(nhanVien._id)) {
                return res.status(400).json({
                    message: "Nhân viên thay thế phải khác nhân viên bị xóa"
                });
            }

            const nhanVienThayThe =
                await NhanVien.findById(replacementId);

            if (!nhanVienThayThe) {
                return res.status(404).json({
                    message: "Không tìm thấy nhân viên thay thế"
                });
            }

            const ketQuaChuyenPhieu = await ChiTietMuon.updateMany(
                filterPhieuChuaTra,
                { $set: { nhanVienId: nhanVienThayThe._id } }
            );

            if (ketQuaChuyenPhieu.modifiedCount !== soPhieuChuaTra) {
                return res.status(409).json({
                    message: "Danh sách phiếu đã thay đổi. Hãy thử xóa lại."
                });
            }
        }

        await TaiKhoan.updateOne(
            { nhanVienId: nhanVien._id },
            { $set: { active: false } }
        );
        await nhanVien.deleteOne();
        if (account) await deleteAccountRecord(account);

        return res.json({
            message: "Xóa nhân viên thành công",
            transferredCount: soPhieuChuaTra
        });
    } catch (error) {
        return res.status(500).json({
            message: "Không thể xóa nhân viên",
            error: error.message
        });
    }
}

// Khóa hoặc mở khóa tài khoản đăng nhập của nhân viên (body: { active: boolean }).
async function setAccountStatus(req, res) {
    const active = req.body && req.body.active;
    if (typeof active !== "boolean") {
        return res.status(400).json({ message: "Trường active phải là true hoặc false" });
    }
    if (!mongoose.isValidObjectId(req.params.id)) {
        return res.status(404).json({ message: "Không tìm thấy nhân viên" });
    }

    try {
        const account = await TaiKhoan.findOne({ nhanVienId: req.params.id });
        if (!account) {
            return res.status(404).json({ message: "Không tìm thấy tài khoản của nhân viên" });
        }
        if (!active) {
            if (String(account._id) === String(req.account._id)) {
                return res.status(409).json({ message: "Không thể tự khóa tài khoản của mình" });
            }
            if (
                account.vaiTro === "admin" &&
                account.active &&
                await TaiKhoan.countDocuments({ vaiTro: "admin", active: true }) <= 1
            ) {
                return res.status(409).json({ message: "Không thể khóa admin duy nhất đang hoạt động" });
            }
        }

        account.active = active;
        await account.save();
        return res.json({
            message: active ? "Đã mở khóa tài khoản nhân viên" : "Đã khóa tài khoản nhân viên",
            active
        });
    } catch (error) {
        return res.status(500).json({
            message: "Không thể cập nhật trạng thái tài khoản",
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
    remove
};
