// Bộ đếm tăng dần theo tên (sach, docGia, phieuMuon...) dùng để cấp mã nghiệp vụ như S711, PM712.
const mongoose = require("mongoose");

const counterSchema = new mongoose.Schema({
    _id: {
        type: String,
        required: true
    },
    seq: {
        type: Number,
        required: true
    }
}, {
    versionKey: false,
    collection: "counters"
});

module.exports = mongoose.model("Counter", counterSchema);
