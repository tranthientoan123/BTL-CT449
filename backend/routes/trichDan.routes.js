const express = require("express");
const router = express.Router();

const controller = require("../controllers/trichDanController");
const { requireAuth, optionalAuth, authorize } = require("../utils/auth");

// Xem trích dẫn: công khai (optionalAuth để thủ thư/admin lấy được cả trích dẫn đang ẩn).
router.get("/", optionalAuth, controller.list);
router.get("/hom-nay", controller.today);

// Thủ thư/admin thêm, sửa; chỉ admin được xóa.
router.post("/", requireAuth, authorize("admin", "nhanvien"), controller.create);
router.put("/:id", requireAuth, authorize("admin", "nhanvien"), controller.update);
router.delete("/:id", requireAuth, authorize("admin"), controller.remove);

module.exports = router;
