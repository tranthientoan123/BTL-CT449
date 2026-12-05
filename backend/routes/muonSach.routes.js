// /api/muon-sach: phiếu mượn và các bước duyệt → nhận sách → gia hạn → trả sách → thu phạt.
// Độc giả chỉ thấy và thao tác trên phiếu của mình (controller tự lọc theo tài khoản).
const express = require("express");
const muonSachController = require("../controllers/muonSachController");
const { requireAuth, authorize } = require("../utils/auth");

const router = express.Router();

router.use(requireAuth);
router.get("/", muonSachController.getAll);
router.get("/:id", muonSachController.getById);
router.post("/", muonSachController.create);

// Các bước xử lý phiếu: thủ thư/admin duyệt, giao sách, nhận trả, thu phạt; độc giả tự gia hạn.
router.put("/:id/duyet", authorize("admin", "nhanvien"), muonSachController.approve);
router.put("/:id/tu-choi", authorize("admin", "nhanvien"), muonSachController.reject);
router.put("/:id/nhan", authorize("admin", "nhanvien"), muonSachController.confirmPickup);
router.put("/:id/gia-han", authorize("docgia"), muonSachController.renew);
router.put("/:id/tra", authorize("admin", "nhanvien"), muonSachController.returnBook);
router.put("/:id/thanh-toan-phat", authorize("admin", "nhanvien"), muonSachController.payFine);

// Admin xóa phiếu; độc giả hủy yêu cầu chưa nhận sách của mình. Thủ thư không có quyền xóa.
router.delete("/:id", authorize("admin", "docgia"), muonSachController.remove);

module.exports = router;
