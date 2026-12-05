// Chi tiết mượn: mỗi cuốn sách trong một phiếu mượn, mang toàn bộ vòng đời mượn trả
// (duyệt, giữ chỗ, nhận sách, hạn trả, gia hạn, trả sách, tiền phạt).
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
        // Hạn trả độc giả mong muốn khi gửi yêu cầu (FR-C2). Hạn chính thức (ngayHenTra)
        // được chốt lúc giao sách, mặc định giữ đúng số ngày mượn độc giả đã chọn.
        hanTraDuKien: {
            type: Date,
            default: null
        },
        // Thời điểm duyệt: xếp thứ tự các phiếu cùng giữ chỗ một sách (phiếu duyệt trước được ưu tiên khi duyệt đồng thời).
        ngayDuyet: {
            type: Date,
            default: null
        },
        // Hạn chót đến nhận sách (giữ chỗ 24 giờ), ghi lúc duyệt; quá hạn thì phiếu tự hủy.
        hanGiuCho: {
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
        // Phạt vì không đến nhận sách đã đặt trước trong thời gian giữ chỗ.
        tienPhatKhongNhan: {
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
            // quaHanNhan: đã duyệt nhưng độc giả không đến nhận trong thời gian giữ chỗ (tự hủy, có phạt).
            enum: ["choDuyet", "daDuyet", "tuChoi", "quaHanNhan"],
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
