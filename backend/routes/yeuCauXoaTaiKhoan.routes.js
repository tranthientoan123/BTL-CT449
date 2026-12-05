// /api/yeu-cau-xoa-tai-khoan: độc giả/nhân viên xin xóa tài khoản của mình; admin duyệt hoặc từ chối.
const express = require("express");
const yeuCauXoaTaiKhoanController = require("../controllers/yeuCauXoaTaiKhoanController");
const { requireAuth, authorize } = require("../utils/auth");

const router = express.Router();

router.use(requireAuth);

// Độc giả và nhân viên tự gửi / xem / rút yêu cầu của mình.
router.post("/", authorize("docgia", "nhanvien"), yeuCauXoaTaiKhoanController.create);
router.get("/cua-toi", yeuCauXoaTaiKhoanController.mine);
router.delete("/cua-toi", authorize("docgia", "nhanvien"), yeuCauXoaTaiKhoanController.cancelMine);

// Chỉ admin xem danh sách và duyệt / từ chối.
router.get("/", authorize("admin"), yeuCauXoaTaiKhoanController.list);
router.put("/:id/duyet", authorize("admin"), yeuCauXoaTaiKhoanController.approve);
router.put("/:id/tu-choi", authorize("admin"), yeuCauXoaTaiKhoanController.reject);

module.exports = router;
