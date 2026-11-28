const mongoose = require("mongoose");

const phieuMuonSchema = new mongoose.Schema(
    {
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

module.exports = mongoose.model("PhieuMuon", phieuMuonSchema);
