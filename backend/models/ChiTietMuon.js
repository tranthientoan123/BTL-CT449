const mongoose = require("mongoose");

const chiTietMuonSchema = new mongoose.Schema(
    {
        phieuMuonId: {
            type: mongoose.Schema.Types.ObjectId,
            ref: "PhieuMuon",
            required: true
        },
        sachId: {
            type: mongoose.Schema.Types.ObjectId,
            ref: "Sach",
            required: true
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
        },
        ngayThanhToanPhat: {
            type: Date,
            default: null
        },
        nguoiThuPhatId: {
            type: mongoose.Schema.Types.ObjectId,
            ref: "TaiKhoan",
            default: null
        },
        trangThaiDuyet: {
            type: String,
            enum: ["choDuyet", "daDuyet", "tuChoi"],
            default: "choDuyet"
        },
        lyDoTuChoi: {
            type: String,
            trim: true,
            maxlength: 500,
            default: null
        },
        soLanGiaHan: {
            type: Number,
            min: 0,
            max: 1,
            default: 0
        },
        ngayGiaHanGanNhat: {
            type: Date,
            default: null
        },
        legacyMuonSachId: {
            type: mongoose.Schema.Types.ObjectId,
            default: null
        }
    },
    {
        collection: "chitietmuons",
        timestamps: true,
        autoCreate: false
    }
);

// Index cho các truy vấn thường dùng: chi tiết theo phiếu, theo sách (tồn kho/đặt trước),
// sách đang mượn theo hạn trả (nhắc hạn, thống kê) và phiếu mở theo nhân viên phụ trách.
chiTietMuonSchema.index({ phieuMuonId: 1 });
chiTietMuonSchema.index({ sachId: 1, ngayTra: 1, trangThaiDuyet: 1 });
chiTietMuonSchema.index({ ngayTra: 1, ngayHenTra: 1 });
chiTietMuonSchema.index({ nhanVienId: 1, ngayTra: 1 });

module.exports = mongoose.model("ChiTietMuon", chiTietMuonSchema);
