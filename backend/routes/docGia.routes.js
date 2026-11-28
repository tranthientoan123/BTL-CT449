const express = require("express");
const router = express.Router();

const docGiaController = require("../controllers/docGiaController");
const { requireAuth, authorize } = require("../utils/auth");

router.use(requireAuth, authorize("admin", "nhanvien"));
router.get("/", docGiaController.getAll);

router.get("/:id", docGiaController.getByID);

router.post("/", docGiaController.create);

router.put("/:id", docGiaController.update);

router.put("/:id/trang-thai-tai-khoan", docGiaController.setAccountStatus);

router.delete("/:id", docGiaController.remove);


module.exports = router;