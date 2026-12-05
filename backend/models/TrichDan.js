// Câu trích dẫn / danh ngôn hiển thị cho độc giả (trích dẫn hôm nay ở trang chủ, trang Trích dẫn).
// Thủ thư/admin thêm, sửa, ẩn; chỉ admin được xóa.
const mongoose = require("mongoose");

const trichDanSchema = new mongoose.Schema(
    {
        noiDung: {
            type: String,
            required: true,
            trim: true,
            maxlength: [500, "Nội dung trích dẫn tối đa 500 ký tự"]
        },
        tacGia: {
            type: String,
            trim: true,
            maxlength: [100, "Tác giả tối đa 100 ký tự"],
            default: null
        },
        // Nguồn: tên sách, bài viết... (không bắt buộc).
        nguon: {
            type: String,
            trim: true,
            maxlength: [200, "Nguồn tối đa 200 ký tự"],
            default: null
        },
        hienThi: {
            type: Boolean,
            default: true
        }
    },
    {
        collection: "trichdans",
        timestamps: true
    }
);

trichDanSchema.index({ hienThi: 1, createdAt: 1, _id: 1 });

module.exports = mongoose.model("TrichDan", trichDanSchema);
