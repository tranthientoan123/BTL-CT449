const express = require("express");
const controller = require("../controllers/yeuCauXoaTaiKhoanController");
const { requireAuth, authorize } = require("../utils/auth");

const router = express.Router();

router.use(requireAuth);
// Độc giả và nhân viên tự gửi / xem / rút yêu cầu của mình.
router.post("/", authorize("docgia", "nhanvien"), controller.create);
router.get("/cua-toi", controller.mine);
router.delete("/cua-toi", authorize("docgia", "nhanvien"), controller.cancelMine);
// Chỉ admin xem danh sách và duyệt / từ chối.
router.get("/", authorize("admin"), controller.list);
router.put("/:id/duyet", authorize("admin"), controller.approve);
router.put("/:id/tu-choi", authorize("admin"), controller.reject);

module.exports = router;
