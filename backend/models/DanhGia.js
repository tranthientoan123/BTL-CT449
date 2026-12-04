const mongoose = require("mongoose");

// Đánh giá (review) của độc giả về một đầu sách: số sao và bình luận.
// Mỗi độc giả chỉ có một đánh giá cho mỗi sách (gửi lại là sửa đánh giá cũ).
const danhGiaSchema = new mongoose.Schema(
    {
        sachId: {
            type: mongoose.Schema.Types.ObjectId,
            ref: "Sach",
            required: true
        },
        docGiaId: {
            type: mongoose.Schema.Types.ObjectId,
            ref: "DocGia",
            required: true
        },
        soSao: {
            type: Number,
            required: true,
            min: [1, "Số sao từ 1 đến 5"],
            max: [5, "Số sao từ 1 đến 5"],
            validate: {
                validator: Number.isInteger,
                message: "Số sao phải là số nguyên"
            }
        },
        binhLuan: {
            type: String,
            trim: true,
            maxlength: [1000, "Bình luận tối đa 1000 ký tự"],
            default: ""
        },
        // Thủ thư/admin ẩn đánh giá vi phạm: không hiển thị và không tính vào điểm trung bình.
        an: {
            type: Boolean,
            default: false
        },
        lyDoAn: {
            type: String,
            trim: true,
            maxlength: 300,
            default: null
        },
        nguoiAnId: {
            type: mongoose.Schema.Types.ObjectId,
            ref: "TaiKhoan",
            default: null
        }
    },
    {
        collection: "danhgias",
        timestamps: true
    }
);

danhGiaSchema.index({ sachId: 1, docGiaId: 1 }, { unique: true });
danhGiaSchema.index({ sachId: 1, an: 1, updatedAt: -1 });
danhGiaSchema.index({ an: 1, updatedAt: -1 });

module.exports = mongoose.model("DanhGia", danhGiaSchema);
