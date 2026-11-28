const { loadEnv, mongoUri } = require("../utils/env");
loadEnv();

const mongoose = require("mongoose");
const bcrypt = require("bcryptjs");
const NhanVien = require("../models/NhanVien");
const TaiKhoan = require("../models/TaiKhoan");
const { normalizeEmail, normalizePhone, isValidEmail } = require("../utils/auth");

// Chuyển mật khẩu nhân viên kiểu cũ (lưu trong hồ sơ) sang tài khoản đăng nhập riêng.
async function migrateEmployeeAccounts() {
    await mongoose.connect(mongoUri());

    const employees = await NhanVien.collection
        .find({ password: { $type: "string" } })
        .toArray();
    const employeeIds = employees.map(employee => employee._id);
    const existingAccounts = employeeIds.length
        ? await TaiKhoan.find({ nhanVienId: { $in: employeeIds } }).select("nhanVienId")
        : [];
    const existingIds = new Set(existingAccounts.map(account => String(account.nhanVienId)));
    const pending = employees.filter(employee => !existingIds.has(String(employee._id)));
    const invalidEmployees = [];

    for (const employee of pending) {
        const email = normalizeEmail(employee.email);
        const soDienThoai = normalizePhone(employee.soDienThoai);
        if (
            (!email && !soDienThoai) ||
            (email && !isValidEmail(email)) ||
            !employee.password
        ) {
            invalidEmployees.push(employee.msnv || String(employee._id));
        }
    }
    if (invalidEmployees.length) {
        throw new Error(
            `Bổ sung email/số điện thoại hợp lệ và mật khẩu cho nhân viên: ${invalidEmployees.join(", ")}`
        );
    }

    let migratedCount = 0;
    for (const employee of employees) {
        const alreadyExists = existingIds.has(String(employee._id));
        if (!alreadyExists) {
            const email = normalizeEmail(employee.email);
            const soDienThoai = normalizePhone(employee.soDienThoai);
            const isBcryptHash = /^\$2[aby]\$\d{2}\$/.test(employee.password);
            await TaiKhoan.create({
                email: email || undefined,
                soDienThoai: soDienThoai || undefined,
                passwordHash: isBcryptHash
                    ? employee.password
                    : await bcrypt.hash(employee.password, 12),
                vaiTro: "nhanvien",
                nhanVienId: employee._id
            });
            migratedCount += 1;
        }

        await NhanVien.collection.updateOne(
            { _id: employee._id },
            { $unset: { password: "" } }
        );
    }

    console.log(`Đã tạo ${migratedCount} tài khoản nhân viên và xóa mật khẩu cũ dạng rõ.`);
}

migrateEmployeeAccounts()
    .catch(error => {
        console.error("Không thể chuyển tài khoản nhân viên:", error.message);
        process.exitCode = 1;
    })
    .finally(() => mongoose.disconnect());
