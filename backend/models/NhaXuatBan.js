// Nhà xuất bản của sách.
const mongoose = require("mongoose");

const nhaXuatBanSchema = new mongoose.Schema({
    maNXB: {
        type: String,
        required: true,
        unique: true,
        trim: true
    },

    tenNXB: {
        type: String,
        required: true
    },

    diaChi: {
        type: String
    }
}, { collection: "nhaxuatbans" });

module.exports = mongoose.model("NhaXuatBan", nhaXuatBanSchema);
