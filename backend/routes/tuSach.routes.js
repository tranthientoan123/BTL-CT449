// /api/tu-sach: tủ sách cá nhân (My Shelf). Chỉ độc giả, mỗi người thao tác trên tủ sách của mình.
const express = require("express");
const tuSachController = require("../controllers/tuSachController");
const { requireAuth, authorize } = require("../utils/auth");

const router = express.Router();

router.use(requireAuth, authorize("docgia"));
router.get("/", tuSachController.list);
router.post("/:sachId", tuSachController.add);
router.delete("/:sachId", tuSachController.remove);

module.exports = router;
