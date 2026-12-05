// Thông báo trong ứng dụng gửi tới một tài khoản (duyệt phiếu, nhắc hạn, quá hạn, phản hồi liên hệ...).
const mongoose = require("mongoose");

const LOAI_THONG_BAO = [
    "yeuCauMoi",
    "daDuyet",
    "tuChoi",
    "daNhanSach",
    "giaHan",
    "sapDenHan",
    "quaHan",
    "sapHetGiuCho",
    "quaHanNhan",
    "traSach",
    "thanhToanPhat",
    "taiKhoan",
    "lienHe",
    "yeuCauXoa",
    // Thủ thư ẩn / hiện lại đánh giá sách của độc giả.
    "danhGia",
    "heThong"
];

const thongBaoSchema = new mongoose.Schema(
    {
        taiKhoanId: {
            type: mongoose.Schema.Types.ObjectId,
            ref: "TaiKhoan",
            required: true
        },
        loai: {
            type: String,
            enum: LOAI_THONG_BAO,
            required: true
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
            maxlength: 2000
        },
        chiTietMuonId: {
            type: mongoose.Schema.Types.ObjectId,
            ref: "ChiTietMuon",
            default: null
        },
        // Hạn trả mà lời nhắc tham chiếu; sau khi gia hạn sẽ có lời nhắc mới.
        hanTra: {
            type: Date,
            default: null
        },
        daDoc: {
            type: Boolean,
            default: false
        }
    },
    {
        collection: "thongbaos",
        timestamps: true
    }
);

thongBaoSchema.index({ taiKhoanId: 1, createdAt: -1 });
// Mỗi hạn trả của một phiếu chỉ nhận một lần nhắc "sắp đến hạn"/"quá hạn".
thongBaoSchema.index(
    { taiKhoanId: 1, chiTietMuonId: 1, loai: 1, hanTra: 1 },
    {
        unique: true,
        partialFilterExpression: { loai: { $in: ["sapDenHan", "quaHan"] } }
    }
);

module.exports = mongoose.model("ThongBao", thongBaoSchema);
