// /api/sach: danh mục sách, ảnh sách và đánh giá theo từng sách.
// Ai cũng xem được; thủ thư/admin thêm, sửa, đổi ảnh; chỉ admin được xóa.
const express = require("express");
const sachController = require("../controllers/sachController");
const danhGiaController = require("../controllers/danhGiaController");
const { requireAuth, optionalAuth, authorize } = require("../utils/auth");
const { imageUpload, handleUpload } = require("../utils/upload");
const { stripMongoOperators } = require("../utils/sanitize");
const { MAX_ANH_PHU } = require("../models/Sach");

const router = express.Router();
const staffOnly = [requireAuth, authorize("admin", "nhanvien")];
const adminOnly = [requireAuth, authorize("admin")];

router.get("/", sachController.getAll);
router.get("/the-loai", sachController.getCategories);
router.get("/:id", sachController.getById);

// Đánh giá của một sách: ai cũng xem được; độc giả đã mượn sách thì viết/sửa/xóa đánh giá của mình.
router.get("/:id/danh-gia", optionalAuth, danhGiaController.forBook);
router.put("/:id/danh-gia", requireAuth, authorize("docgia"), danhGiaController.saveMine);
router.delete("/:id/danh-gia", requireAuth, authorize("docgia"), danhGiaController.removeMine);

// Thêm sách: multipart/form-data gồm các trường thông tin và ảnh bìa bắt buộc (trường "anh").
// Body multipart do multer đọc sau bước làm sạch chung nên phải làm sạch lại.
router.post("/", ...staffOnly, handleUpload(imageUpload.single("anh")), stripMongoOperators, sachController.create);
router.put("/:id", ...staffOnly, sachController.update);
router.delete("/:id", ...adminOnly, sachController.remove);

// Ảnh sách (multipart/form-data, trường "anh"). Sách luôn phải có ảnh bìa nên chỉ được thay, không được xóa.
router.put("/:id/anh-bia", ...staffOnly, handleUpload(imageUpload.single("anh")), sachController.setCover);
router.post("/:id/anh-phu", ...staffOnly, handleUpload(imageUpload.array("anh", MAX_ANH_PHU)), sachController.addExtraImages);
router.delete("/:id/anh-phu/:tenTep", ...adminOnly, sachController.removeExtraImage);

module.exports = router;
