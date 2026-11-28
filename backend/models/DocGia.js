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
    }
}, { collection: "docgias" });

module.exports = mongoose.model("DocGia", docGiaSchema);
