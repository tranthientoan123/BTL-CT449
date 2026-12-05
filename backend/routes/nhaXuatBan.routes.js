// /api/nha-xuat-ban: ai cũng xem được; thủ thư/admin thêm, sửa; chỉ admin được xóa.
const express = require("express");
const nhaXuatBanController = require("../controllers/nhaXuatBanController");
const { requireAuth, authorize } = require("../utils/auth");

const router = express.Router();

router.get("/", nhaXuatBanController.getAll);
router.get("/:id", nhaXuatBanController.getById);
router.post("/", requireAuth, authorize("admin", "nhanvien"), nhaXuatBanController.create);
router.put("/:id", requireAuth, authorize("admin", "nhanvien"), nhaXuatBanController.update);
router.delete("/:id", requireAuth, authorize("admin"), nhaXuatBanController.remove);

module.exports = router;
