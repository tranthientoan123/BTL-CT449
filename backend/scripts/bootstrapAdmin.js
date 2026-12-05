// Tạo tài khoản admin đầu tiên khi database chưa có admin:
//   npm run bootstrap:admin   (đọc ADMIN_EMAIL / ADMIN_PHONE / ADMIN_PASSWORD trong .env)
const { loadEnv, mongoUri } = require("../utils/env");
loadEnv();

const mongoose = require("mongoose");
const bcrypt = require("bcryptjs");
const TaiKhoan = require("../models/TaiKhoan");
const { normalizeEmail, normalizePhone, isValidEmail } = require("../utils/auth");

// Tạo tài khoản admin đầu tiên từ biến môi trường ADMIN_EMAIL / ADMIN_PHONE / ADMIN_PASSWORD.
async function bootstrapAdmin() {
    const email = normalizeEmail(process.env.ADMIN_EMAIL);
    const soDienThoai = normalizePhone(process.env.ADMIN_PHONE);
    const password = process.env.ADMIN_PASSWORD;

    if (process.env.ADMIN_EMAIL && (!email || !isValidEmail(email))) {
        throw new Error("ADMIN_EMAIL không hợp lệ");
    }
    if (process.env.ADMIN_PHONE && !soDienThoai) {
        throw new Error("ADMIN_PHONE không hợp lệ");
    }
    if (!email && !soDienThoai) {
        throw new Error("Cần đặt ADMIN_EMAIL hoặc ADMIN_PHONE");
    }
    if (typeof password !== "string" || password.length < 8) {
        throw new Error("ADMIN_PASSWORD phải có ít nhất 8 ký tự");
    }
    await mongoose.connect(mongoUri());
    if (await TaiKhoan.exists({ vaiTro: "admin" })) {
        throw new Error("Đã có tài khoản admin; không tạo thêm bằng script này");
    }

    await TaiKhoan.create({
        email: email || undefined,
        soDienThoai: soDienThoai || undefined,
        passwordHash: await bcrypt.hash(password, 12),
        vaiTro: "admin"
    });
    console.log("Đã tạo tài khoản admin đầu tiên.");
}

bootstrapAdmin()
    .catch(error => {
        console.error("Không thể tạo admin:", error.message);
        process.exitCode = 1;
    })
    .finally(() => mongoose.disconnect());
