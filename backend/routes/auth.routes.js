const express = require("express");
const authController = require("../controllers/authController");
const { requireAuth } = require("../utils/auth");

const router = express.Router();

router.post("/register", authController.register);
router.post("/login", authController.login);
router.post("/logout", authController.logout);
router.get("/me", requireAuth, authController.me);
router.get("/ho-so", requireAuth, authController.getProfile);
router.put("/ho-so", requireAuth, authController.updateProfile);
router.put("/doi-mat-khau", requireAuth, authController.changePassword);

module.exports = router;
