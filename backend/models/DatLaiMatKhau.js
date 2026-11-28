const mongoose = require("mongoose");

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

datLaiMatKhauSchema.index({ hetHan: 1 }, { expireAfterSeconds: 24 * 60 * 60 });
datLaiMatKhauSchema.index({ taiKhoanId: 1 });

module.exports = mongoose.model("DatLaiMatKhau", datLaiMatKhauSchema);
