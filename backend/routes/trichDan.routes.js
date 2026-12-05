// /api/trich-dan: trích dẫn hay từ sách. Ai cũng xem được; thủ thư/admin thêm, sửa; chỉ admin được xóa.
const express = require("express");
const trichDanController = require("../controllers/trichDanController");
const { requireAuth, optionalAuth, authorize } = require("../utils/auth");

const router = express.Router();

// optionalAuth để thủ thư/admin lấy được cả trích dẫn đang ẩn.
router.get("/", optionalAuth, trichDanController.list);
router.get("/hom-nay", trichDanController.today);
router.post("/", requireAuth, authorize("admin", "nhanvien"), trichDanController.create);
router.put("/:id", requireAuth, authorize("admin", "nhanvien"), trichDanController.update);
router.delete("/:id", requireAuth, authorize("admin"), trichDanController.remove);

module.exports = router;
