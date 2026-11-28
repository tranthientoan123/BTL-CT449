const express = require("express");
const router = express.Router();

const docGiaController = require("../controllers/docGiaController");
const { requireAuth, authorize } = require("../utils/auth");

router.use(requireAuth, authorize("admin", "nhanvien"));
router.get("/", docGiaController.getAll);

router.get("/:id", docGiaController.getById);

router.post("/", docGiaController.create);

router.put("/:id", docGiaController.update);

// Khóa / mở khóa tài khoản là việc quản lý tài khoản: chỉ admin.
router.put("/:id/trang-thai-tai-khoan", authorize("admin"), docGiaController.setAccountStatus);

// Chỉ admin được xóa độc giả.
router.delete("/:id", authorize("admin"), docGiaController.remove);

module.exports = router;
