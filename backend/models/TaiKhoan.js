// Tài khoản đăng nhập (email hoặc số điện thoại + mật khẩu băm bcrypt) và vai trò admin / nhanvien / docgia.
const mongoose = require("mongoose");

const taiKhoanSchema = new mongoose.Schema({
    email: {
        type: String,
        lowercase: true,
        trim: true,
        sparse: true,
        unique: true
    },

    soDienThoai: {
        type: String,
        trim: true,
        sparse: true,
        unique: true
    },

    passwordHash: {
        type: String,
        required: true,
        select: false
    },

    vaiTro: {
        type: String,
        enum: ["admin", "nhanvien", "docgia"],
        required: true
    },

    docGiaId: {
        type: mongoose.Schema.Types.ObjectId,
        ref: "DocGia"
    },

    nhanVienId: {
        type: mongoose.Schema.Types.ObjectId,
        ref: "NhanVien"
    },

    active: {
        type: Boolean,
        default: true
    },

    // Thời điểm đổi/đặt lại mật khẩu gần nhất: mọi phiên đăng nhập trước thời điểm này bị vô hiệu.
    matKhauDoiLuc: {
        type: Date,
        default: null
    },

    dangNhapGanNhat: {
        type: Date,
        default: null
    },

    // Đường dẫn ảnh đại diện do server quản lý (/uploads/avatars/...). Chỉ đổi qua API ảnh đại diện.
    anhDaiDien: {
        type: String,
        default: null
    }
}, { collection: "taikhoans", timestamps: true });

taiKhoanSchema.pre("validate", function() {
    if (!this.email && !this.soDienThoai) {
        throw new Error("Tài khoản phải có email hoặc số điện thoại");
    }
});

module.exports = mongoose.model("TaiKhoan", taiKhoanSchema);
