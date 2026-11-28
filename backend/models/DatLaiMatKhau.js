const mongoose = require("mongoose");

// Yêu cầu đặt lại mật khẩu qua email. Chỉ lưu mã băm SHA-256 của token, không lưu token gốc.
const datLaiMatKhauSchema = new mongoose.Schema(
    {
        taiKhoanId: {
            type: mongoose.Schema.Types.ObjectId,
            ref: "TaiKhoan",
            required: true
        },
        tokenHash: {
            type: String,
            required: true,
            unique: true
        },
        hetHan: {
            type: Date,
            required: true
        },
        daDungLuc: {
            type: Date,
            default: null
        }
    },
    {
        collection: "datlaimatkhaus",
        timestamps: true
    }
);

// MongoDB tự xóa bản ghi sau khi hết hạn 1 ngày.
datLaiMatKhauSchema.index({ hetHan: 1 }, { expireAfterSeconds: 24 * 60 * 60 });
datLaiMatKhauSchema.index({ taiKhoanId: 1 });

module.exports = mongoose.model("DatLaiMatKhau", datLaiMatKhauSchema);
