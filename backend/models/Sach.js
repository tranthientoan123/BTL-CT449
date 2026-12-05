// Sách (đầu sách): thông tin mô tả, số quyển trong kho, ảnh bìa/ảnh phụ và điểm đánh giá trung bình.
const mongoose = require("mongoose");

const HINH_THUC = ["Bìa mềm", "Bìa cứng", "Ebook", "Khác"];

// Danh sách thể loại sách của thư viện (thứ tự hiển thị trong ô chọn và bộ lọc).
const THE_LOAI = [
    "Văn học Việt Nam", "Văn học nước ngoài", "Văn học kinh điển", "Thơ", "Tản văn – Tiểu luận",
    "Trinh thám", "Kinh dị", "Khoa học viễn tưởng – Kỳ ảo", "Lãng mạn",
    "Văn học thiếu nhi", "Truyện tranh thiếu nhi", "Manga – Comic", "Kiến thức thiếu nhi",
    "Danh nhân – Tiểu sử", "Hồi ký – Tự truyện", "Lịch sử", "Triết học", "Tâm lý học", "Kỹ năng sống",
    "Kinh tế – Kinh doanh", "Khoa học phổ thông", "Công nghệ thông tin", "Y học – Sức khỏe", "Nuôi dạy con",
    "Tôn giáo – Tâm linh", "Văn hóa – Xã hội", "Nghệ thuật", "Ngoại ngữ", "Giáo trình – Tham khảo", "Khác"
];
const MAX_ANH_PHU = 5;

const sachSchema = new mongoose.Schema({
    maSach: {
        type: String,
        required: true,
        unique: true,
        trim: true
    },

    tenSach: {
        type: String,
        required: true
    },

    donGia: {
        type: Number,
        required: true,
        min: [0, "Đơn giá không được âm"]
    },

    soQuyen: {
        type: Number,
        required: true,
        min: [0, "Số quyển không được âm"],
        validate: {
            validator: Number.isInteger,
            message: "Số quyển phải là số nguyên"
        }
    },

    namXuatBan: {
        type: Number
    },

    nhaXuatBanId: {
        type: mongoose.Schema.Types.ObjectId,
        ref: "NhaXuatBan",
        required: true,
    },

    // Tác giả / nguồn gốc của sách.
    nguonGocTacGia: {
        type: String,
        trim: true
    },

    // Chỉ nhận một trong các thể loại của THE_LOAI (để trống nếu chưa phân loại).
    theLoai: {
        type: String,
        trim: true,
        validate: {
            validator: value => value == null || value === "" || THE_LOAI.includes(value),
            message: "Thể loại không có trong danh sách thể loại của thư viện"
        }
    },

    moTa: {
        type: String,
        trim: true,
        maxlength: [5000, "Mô tả tối đa 5000 ký tự"]
    },

    // ISBN-10 hoặc ISBN-13, lưu dạng đã bỏ dấu gạch và khoảng trắng.
    isbn: {
        type: String,
        trim: true,
        set: value => typeof value === "string" ? value.replace(/[\s-]/g, "").toUpperCase() : value,
        validate: {
            validator: value => !value || /^(\d{9}[\dX]|\d{13})$/.test(value),
            message: "ISBN phải gồm 10 hoặc 13 chữ số"
        }
    },

    ngonNgu: {
        type: String,
        trim: true,
        maxlength: [50, "Ngôn ngữ tối đa 50 ký tự"]
    },

    soTrang: {
        type: Number,
        min: [1, "Số trang phải lớn hơn 0"],
        validate: {
            validator: value => value == null || Number.isInteger(value),
            message: "Số trang phải là số nguyên"
        }
    },

    hinhThuc: {
        type: String,
        enum: {
            values: HINH_THUC,
            message: `Hình thức phải là một trong: ${HINH_THUC.join(", ")}`
        }
    },

    // Vị trí trên kệ, ví dụ "Tầng 1, Kệ A, Ngăn 3".
    viTri: {
        type: String,
        trim: true,
        maxlength: [100, "Vị trí tối đa 100 ký tự"]
    },

    // Đường dẫn ảnh do server quản lý (/uploads/books/...). Chỉ thay đổi qua API ảnh.
    anhBia: {
        type: String,
        default: null
    },

    anhPhu: {
        type: [String],
        default: [],
        validate: {
            validator: value => value.length <= MAX_ANH_PHU,
            message: `Tối đa ${MAX_ANH_PHU} ảnh phụ`
        }
    },

    // Điểm đánh giá trung bình (1–5, làm tròn 1 chữ số) và số đánh giá đang hiển thị.
    // Do server tính lại mỗi khi đánh giá thay đổi (utils/reviews.js), không nhập qua form.
    diemTrungBinh: {
        type: Number,
        default: 0
    },
    soDanhGia: {
        type: Number,
        default: 0
    }
}, {
    // Tên collection do Mongoose tự đặt từ trước; khai báo cố định để không phụ thuộc quy tắc số nhiều.
    collection: "saches",
    timestamps: true
});

module.exports = mongoose.model("Sach", sachSchema);
module.exports.THE_LOAI = THE_LOAI;
module.exports.MAX_ANH_PHU = MAX_ANH_PHU;
