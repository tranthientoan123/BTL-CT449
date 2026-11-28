const mongoose = require("mongoose");

const yeuCauXoaTaiKhoanSchema = new mongoose.Schema(
    {
        taiKhoanId: {
            type: mongoose.Schema.Types.ObjectId,
            ref: "TaiKhoan",
            required: true
        },
        vaiTro: {
            type: String,
            enum: ["docgia", "nhanvien"],
            required: true
        },
        hoTen: { type: String, default: null },
        ma: { type: String, default: null },
        email: { type: String, default: null },
        soDienThoai: { type: String, default: null },
        lyDo: {
            type: String,
            trim: true,
            maxlength: 500,
            default: null
        },
        trangThai: {
            type: String,
            enum: ["choDuyet", "daDuyet", "tuChoi", "daHuy"],
            default: "choDuyet"
        },
        nguoiXuLyId: {
            type: mongoose.Schema.Types.ObjectId,
            ref: "TaiKhoan",
            default: null
        },
        ghiChuXuLy: {
            type: String,
            trim: true,
            maxlength: 500,
            default: null
        },
        ngayXuLy: {
            type: Date,
            default: null
        }
    },
    {
        collection: "yeucauxoataikhoans",
        timestamps: true
    }
);

yeuCauXoaTaiKhoanSchema.index({ trangThai: 1, createdAt: -1 });
yeuCauXoaTaiKhoanSchema.index(
    { taiKhoanId: 1 },
    { unique: true, partialFilterExpression: { trangThai: "choDuyet" } }
);

module.exports = mongoose.model("YeuCauXoaTaiKhoan", yeuCauXoaTaiKhoanSchema);
