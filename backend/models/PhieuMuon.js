const mongoose = require("mongoose");

const phieuMuonSchema = new mongoose.Schema(
    {
        // Mã phiếu nghiệp vụ, ví dụ PM711 (cấp tự động khi tạo phiếu).
        maPhieu: {
            type: String,
            trim: true,
            default: null
        },
        docGiaId: {
            type: mongoose.Schema.Types.ObjectId,
            ref: "DocGia",
            required: true
        },
        nguonDuLieu: {
            type: String,
            enum: ["legacy", "app"],
            default: "app"
        },
        legacyMuonSachId: {
            type: mongoose.Schema.Types.ObjectId,
            default: null
        }
    },
    {
        collection: "phieumuons",
        timestamps: true,
        autoCreate: false
    }
);

phieuMuonSchema.index({ docGiaId: 1 });
phieuMuonSchema.index(
    { maPhieu: 1 },
    { unique: true, partialFilterExpression: { maPhieu: { $type: "string" } } }
);

module.exports = mongoose.model("PhieuMuon", phieuMuonSchema);
