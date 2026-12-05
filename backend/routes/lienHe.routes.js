// /api/lien-he: độc giả gửi liên hệ/góp ý; thủ thư/admin xem và phản hồi; chỉ admin được xóa.
const express = require("express");
const lienHeController = require("../controllers/lienHeController");
const { requireAuth, authorize } = require("../utils/auth");

const router = express.Router();

router.use(requireAuth);
router.post("/", authorize("docgia"), lienHeController.create);
router.get("/cua-toi", authorize("docgia"), lienHeController.mine);
router.get("/", authorize("admin", "nhanvien"), lienHeController.list);
router.put("/:id/phan-hoi", authorize("admin", "nhanvien"), lienHeController.reply);
router.delete("/:id", authorize("admin"), lienHeController.remove);

module.exports = router;
