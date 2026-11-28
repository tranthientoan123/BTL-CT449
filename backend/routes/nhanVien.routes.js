const express = require("express");
const router = express.Router();

const nhanVienController = require ("../controllers/nhanVienController");
const { requireAuth, authorize } = require("../utils/auth");

router.use(requireAuth, authorize("admin"));
router.get("/", nhanVienController.getAll);

router.get("/:id", nhanVienController.getByID);

router.post("/", nhanVienController.create);

router.put("/:id", nhanVienController.update);

router.put("/:id/trang-thai-tai-khoan", nhanVienController.setAccountStatus);

router.delete("/:id", nhanVienController.remove);


module.exports = router;