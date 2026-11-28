const express = require("express");
const controller = require("../controllers/lienHeController");
const { requireAuth, authorize } = require("../utils/auth");

const router = express.Router();

router.use(requireAuth);
router.post("/", authorize("docgia"), controller.create);
router.get("/cua-toi", authorize("docgia"), controller.mine);
router.get("/", authorize("admin", "nhanvien"), controller.list);
router.put("/:id/phan-hoi", authorize("admin", "nhanvien"), controller.reply);
router.delete("/:id", authorize("admin"), controller.remove);

module.exports = router;
