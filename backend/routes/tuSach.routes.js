const express = require("express");
const router = express.Router();

const controller = require("../controllers/tuSachController");
const { requireAuth, authorize } = require("../utils/auth");

// Tủ sách cá nhân (My Shelf): chỉ độc giả, mỗi người thao tác trên tủ sách của mình.
router.use(requireAuth, authorize("docgia"));
router.get("/", controller.list);
router.post("/:sachId", controller.add);
router.delete("/:sachId", controller.remove);

module.exports = router;
