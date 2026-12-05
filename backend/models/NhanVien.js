// Hồ sơ nhân viên thư viện (thủ thư hoặc admin). Tài khoản đăng nhập trỏ tới hồ sơ qua nhanVienId.
const mongoose = require("mongoose");

const nhanVienSchema = new mongoose.Schema({
    msnv: {
        type: String,
        required: true,
        unique: true,
        trim: true
    },

    hoTenNV: {
        type: String,
        required: true
    },

    email: {
        type: String,
        lowercase: true,
        trim: true
    },

    chucVu: {
        type: String
    },

    diaChi: {
        type: String
    },

    soDienThoai: {
        type: String
    }
}, { collection: "nhanviens" });

module.exports = mongoose.model("NhanVien", nhanVienSchema);
