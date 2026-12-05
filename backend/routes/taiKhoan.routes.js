// /api/tai-khoan: quản lý tài khoản đăng nhập (khóa/mở, đặt lại mật khẩu, xóa). Chỉ admin.
const express = require("express");
const taiKhoanController = require("../controllers/taiKhoanController");
const { requireAuth, authorize } = require("../utils/auth");

const router = express.Router();

router.use(requireAuth, authorize("admin"));
router.get("/", taiKhoanController.list);
router.put("/:id/trang-thai", taiKhoanController.setStatus);
router.put("/:id/mat-khau", taiKhoanController.resetPassword);
router.delete("/:id", taiKhoanController.remove);

module.exports = router;
