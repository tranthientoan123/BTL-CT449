// /api/nhan-vien: quản lý nhân viên kèm tài khoản đăng nhập. Chỉ admin.
const express = require("express");
const nhanVienController = require("../controllers/nhanVienController");
const { requireAuth, authorize } = require("../utils/auth");

const router = express.Router();

router.use(requireAuth, authorize("admin"));
router.get("/", nhanVienController.getAll);
router.get("/:id", nhanVienController.getById);
router.post("/", nhanVienController.create);
router.put("/:id", nhanVienController.update);
router.delete("/:id", nhanVienController.remove);

module.exports = router;
