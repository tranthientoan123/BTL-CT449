const mongoose = require("mongoose");

const theoDoiMuonSachSchema = new mongoose.Schema({
    docGiaId: {
        type: mongoose.Schema.Types.ObjectId,
        ref: "DocGia",
        required: true,
    },

    sachId: {
        type: mongoose.Schema.Types.ObjectId,
        ref: "Sach",
        required: true,
    },

    nhanVienId: {
        type: mongoose.Schema.Types.ObjectId,
        ref: "NhanVien",
        default: null
    },

    ngayMuon: {
        type: Date,
        required: true
    },

    ngayNhan: {
        type: Date,
        default: null
    },

    ngayHenTra: {
        type: Date,
        default: null
    },

    ngayTra: {
        type: Date,
        default: null
    },

    tinhTrangSach: {
        type: String,
        enum: ["tot", "huHaiNhe", "rach", null],
        default: null
    },

    tienPhatTre: {
        type: Number,
        default: 0,
        min: 0
    },

    tienPhatHuHai: {
        type: Number,
        default: 0,
        min: 0
    },

    tongTienPhat: {
        type: Number,
        default: 0,
        min: 0
    },

    trangThaiPhat: {
        type: String,
        enum: ["khongCo", "chuaThanhToan", "daThanhToan"],
        default: "khongCo"
    }
});

theoDoiMuonSachSchema.index(
    { docGiaId: 1, sachId: 1, ngayMuon: 1 },
    { unique: true }
);

module.exports = mongoose.model(
    "TheoDoiMuonSach",
    theoDoiMuonSachSchema
);
