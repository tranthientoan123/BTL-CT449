// /api/thong-bao: thông báo của người đang đăng nhập; thủ thư/admin gửi thông báo chung.
const express = require("express");
const thongBaoController = require("../controllers/thongBaoController");
const { requireAuth, authorize } = require("../utils/auth");

const router = express.Router();

router.use(requireAuth);
router.get("/", thongBaoController.getMine);
router.put("/da-doc-tat-ca", thongBaoController.markAllRead);
router.put("/:id/da-doc", thongBaoController.markRead);
router.post("/", authorize("admin", "nhanvien"), thongBaoController.broadcast);

module.exports = router;
