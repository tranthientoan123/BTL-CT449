const express = require ("express");
const router = express.Router();

const muonSachController = require ("../controllers/muonSachController");
const { requireAuth, authorize } = require("../utils/auth");

router.use(requireAuth);
router.get("/", muonSachController.getAll);
router.get("/:id", muonSachController.getByID);
router.post("/", muonSachController.create);
router.put("/:id/duyet", authorize("admin", "nhanvien"), muonSachController.approve);
router.put("/:id/tu-choi", authorize("admin", "nhanvien"), muonSachController.reject);
router.put("/:id/gia-han", authorize("docgia"), muonSachController.renew);
router.put("/:id/nhan", authorize("admin", "nhanvien"), muonSachController.confirmPickup);
router.put("/:id/tra", authorize("admin", "nhanvien"), muonSachController.returnBook);
router.put("/:id/thanh-toan-phat", authorize("admin", "nhanvien"), muonSachController.payFine);
// Admin xóa phiếu; độc giả hủy yêu cầu chưa nhận sách của mình. Thủ thư không có quyền xóa.
router.delete("/:id", authorize("admin", "docgia"), muonSachController.remove);

module.exports = router;
