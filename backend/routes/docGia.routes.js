// /api/doc-gia: quản lý hồ sơ độc giả. Thủ thư/admin xem, thêm, sửa; chỉ admin được xóa.
const express = require("express");
const docGiaController = require("../controllers/docGiaController");
const { requireAuth, authorize } = require("../utils/auth");

const router = express.Router();

router.use(requireAuth, authorize("admin", "nhanvien"));
router.get("/", docGiaController.getAll);
router.get("/:id", docGiaController.getById);
router.post("/", docGiaController.create);
router.put("/:id", docGiaController.update);
router.delete("/:id", authorize("admin"), docGiaController.remove);

module.exports = router;
