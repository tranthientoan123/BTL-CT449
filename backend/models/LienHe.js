// Tin nhắn "Liên hệ với chúng tôi" của độc giả; thủ thư/admin xem và phản hồi.
const mongoose = require("mongoose");

const lienHeSchema = new mongoose.Schema(
    {
        taiKhoanId: {
            type: mongoose.Schema.Types.ObjectId,
            ref: "TaiKhoan",
            required: true
        },
        hoTen: { type: String, trim: true, default: null },
        email: { type: String, trim: true, default: null },
        soDienThoai: { type: String, trim: true, default: null },
        chuDe: {
            type: String,
            enum: ["gopY", "hoiDap", "muonTra", "taiKhoan", "khac"],
            default: "khac"
        },
        tieuDe: {
            type: String,
            required: true,
            trim: true,
            maxlength: 200
        },
        noiDung: {
            type: String,
            required: true,
            trim: true,
            maxlength: 3000
        },
        trangThai: {
            type: String,
            enum: ["moi", "daPhanHoi"],
            default: "moi"
        },
        phanHoi: {
            type: String,
            trim: true,
            maxlength: 3000,
            default: null
        },
        nguoiPhanHoiId: {
            type: mongoose.Schema.Types.ObjectId,
            ref: "TaiKhoan",
            default: null
        },
        ngayPhanHoi: {
            type: Date,
            default: null
        }
    },
    {
        collection: "lienhes",
        timestamps: true
    }
);

lienHeSchema.index({ taiKhoanId: 1, createdAt: -1 });
lienHeSchema.index({ trangThai: 1, createdAt: -1 });

module.exports = mongoose.model("LienHe", lienHeSchema);
