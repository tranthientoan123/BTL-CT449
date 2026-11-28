const express = require("express");
const thongKeController = require("../controllers/thongKeController");
const { requireAuth, authorize } = require("../utils/auth");

const router = express.Router();

router.get("/", requireAuth, authorize("admin", "nhanvien"), thongKeController.getOverview);

module.exports = router;
