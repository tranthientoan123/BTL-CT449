const express = require("express");
const router = express.Router();

const nhaXuatBanController = require ("../controllers/nhaXuatBanController");
const { requireAuth, authorize } = require("../utils/auth");

router.get("/", nhaXuatBanController.getAll);
router.get("/:id", nhaXuatBanController.getByID);

router.post("/", requireAuth, authorize("admin", "nhanvien"), nhaXuatBanController.create);
router.put("/:id", requireAuth, authorize("admin", "nhanvien"), nhaXuatBanController.update);
router.delete("/:id", requireAuth, authorize("admin", "nhanvien"), nhaXuatBanController.remove);


module.exports = router;