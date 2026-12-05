// /api/auth: đăng ký, đăng nhập/đăng xuất, hồ sơ và mật khẩu của chính người đang đăng nhập.
const express = require("express");
const authController = require("../controllers/authController");
const { requireAuth } = require("../utils/auth");
const { imageUpload, handleUpload } = require("../utils/upload");

const router = express.Router();

// Phiên đăng nhập (công khai, trừ /me).
router.post("/register", authController.register);
router.post("/login", authController.login);
router.post("/logout", authController.logout);
router.get("/me", requireAuth, authController.me);

// Hồ sơ, mật khẩu và ảnh đại diện (multipart, trường "anh") của chính mình.
router.get("/ho-so", requireAuth, authController.getProfile);
router.put("/ho-so", requireAuth, authController.updateProfile);
router.put("/doi-mat-khau", requireAuth, authController.changePassword);
router.put("/anh-dai-dien", requireAuth, handleUpload(imageUpload.single("anh")), authController.setAvatar);
router.delete("/anh-dai-dien", requireAuth, authController.removeOwnAvatar);

// Quên mật khẩu: gửi link qua email, kiểm tra link, đặt mật khẩu mới.
router.post("/quen-mat-khau", authController.forgotPassword);
router.get("/dat-lai-mat-khau/kiem-tra", authController.checkResetToken);
router.post("/dat-lai-mat-khau", authController.resetPassword);

module.exports = router;
