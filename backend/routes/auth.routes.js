const express = require("express");
const authController = require("../controllers/authController");
const { requireAuth } = require("../utils/auth");
const { imageUpload, handleUpload } = require("../utils/upload");

const router = express.Router();

router.post("/register", authController.register);
router.post("/login", authController.login);
router.post("/logout", authController.logout);
router.get("/me", requireAuth, authController.me);
router.get("/ho-so", requireAuth, authController.getProfile);
router.put("/ho-so", requireAuth, authController.updateProfile);
router.put("/doi-mat-khau", requireAuth, authController.changePassword);
// Ảnh đại diện của chính mình (multipart/form-data, trường "anh").
router.put("/anh-dai-dien", requireAuth, handleUpload(imageUpload.single("anh")), authController.setAvatar);
router.delete("/anh-dai-dien", requireAuth, authController.removeOwnAvatar);
router.post("/quen-mat-khau", authController.forgotPassword);
router.get("/dat-lai-mat-khau/kiem-tra", authController.checkResetToken);
router.post("/dat-lai-mat-khau", authController.resetPassword);

module.exports = router;
