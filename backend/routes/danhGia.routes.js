// /api/danh-gia: quản lý đánh giá sách. Thủ thư/admin xem và ẩn/hiện, chỉ admin được xóa.
// Độc giả xem/viết đánh giá qua /api/sach/:id/danh-gia (sach.routes.js).
const express = require("express");
const danhGiaController = require("../controllers/danhGiaController");
const { requireAuth, authorize } = require("../utils/auth");

const router = express.Router();

router.use(requireAuth);
router.get("/", authorize("admin", "nhanvien"), danhGiaController.list);
router.put("/:id/an", authorize("admin", "nhanvien"), danhGiaController.setHidden);
router.delete("/:id", authorize("admin"), danhGiaController.remove);

module.exports = router;
