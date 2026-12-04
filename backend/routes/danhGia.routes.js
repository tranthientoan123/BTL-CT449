const express = require("express");
const router = express.Router();

const controller = require("../controllers/danhGiaController");
const { requireAuth, authorize } = require("../utils/auth");

// Quản lý đánh giá: thủ thư/admin xem và ẩn/hiện; chỉ admin được xóa.
// (Độc giả xem/viết đánh giá qua /api/sach/:id/danh-gia.)
router.use(requireAuth);
router.get("/", authorize("admin", "nhanvien"), controller.list);
router.put("/:id/an", authorize("admin", "nhanvien"), controller.setHidden);
router.delete("/:id", authorize("admin"), controller.remove);

module.exports = router;
