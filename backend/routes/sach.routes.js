const express = require("express");
const router = express.Router();

const sachController = require("../controllers/sachController");
const { requireAuth, authorize } = require("../utils/auth");
const { imageUpload, handleUpload } = require("../utils/upload");
const { MAX_ANH_PHU } = require("../models/Sach");

const staffOnly = [requireAuth, authorize("admin", "nhanvien")];
// Thao tác xóa chỉ dành cho admin.
const adminOnly = [requireAuth, authorize("admin")];

router.get("/", sachController.getAll);
router.get("/the-loai", sachController.getCategories);
router.get("/:id", sachController.getByID);

router.post("/", ...staffOnly, sachController.create);
router.put("/:id", ...staffOnly, sachController.update);
router.delete("/:id", ...adminOnly, sachController.remove);

// Ảnh sách (multipart/form-data, trường "anh").
router.put("/:id/anh-bia", ...staffOnly, handleUpload(imageUpload.single("anh")), sachController.setCover);
router.delete("/:id/anh-bia", ...adminOnly, sachController.removeCover);
router.post("/:id/anh-phu", ...staffOnly, handleUpload(imageUpload.array("anh", MAX_ANH_PHU)), sachController.addExtraImages);
router.delete("/:id/anh-phu/:tenTep", ...adminOnly, sachController.removeExtraImage);

module.exports = router;
