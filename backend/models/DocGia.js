// Hồ sơ độc giả. Tài khoản đăng nhập (TaiKhoan) trỏ tới hồ sơ qua docGiaId; tủ sách cá nhân lưu ngay trong hồ sơ.
const mongoose = require("mongoose");

const docGiaSchema = new mongoose.Schema({
    maDocGia: {
        type: String,
        required: true,
        unique: true,
        trim: true
    },

    hoLot: {
        type: String,
        required: true
    },

    ten: {
        type: String,
        required: true
    },

    ngaySinh: {
        type: Date
    },

    phai: {
        type: String
    },

    diaChi: {
        type: String
    },

    dienThoai: {
        type: String
    },

    email: {
        type: String,
        lowercase: true,
        trim: true
    },

    // Tủ sách cá nhân (My Shelf): các sách độc giả lưu lại để đọc/mượn sau, mới thêm ở cuối mảng.
    tuSach: {
        type: [{ type: mongoose.Schema.Types.ObjectId, ref: "Sach" }],
        default: []
    }
}, { collection: "docgias" });

module.exports = mongoose.model("DocGia", docGiaSchema);
