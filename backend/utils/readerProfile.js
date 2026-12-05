// Kiểm tra và cập nhật hồ sơ độc giả, dùng chung cho trang Tài khoản của độc giả và trang quản lý độc giả.
const TaiKhoan = require("../models/TaiKhoan");
const { normalizeEmail, normalizePhone, isValidEmail, saveAccountAndProfile } = require("./auth");

const GENDERS = ["Nam", "Nữ", "Khác"];

// Kiểm tra một trường chữ không bắt buộc: trống thì bỏ qua, quá dài hoặc sai kiểu thì báo lỗi.
function optionalText(value, maxLength) {
    if (value === undefined || value === null || value === "") return { value: undefined };
    if (typeof value !== "string") return { error: true };
    const trimmed = value.trim();
    if (trimmed.length > maxLength) return { error: true };
    return { value: trimmed || undefined };
}

// Kiểm tra và chuẩn hóa dữ liệu hồ sơ độc giả gửi lên từ form.
function validateReaderProfile(body) {
    body = body || {};
    const hoLot = typeof body.hoLot === "string" ? body.hoLot.trim() : "";
    const ten = typeof body.ten === "string" ? body.ten.trim() : "";
    if (!hoLot || !ten) {
        return { error: "Họ lót và tên là bắt buộc" };
    }
    if (hoLot.length > 100 || ten.length > 50) {
        return { error: "Họ lót hoặc tên quá dài" };
    }

    let ngaySinh;
    if (body.ngaySinh) {
        ngaySinh = new Date(body.ngaySinh);
        if (Number.isNaN(ngaySinh.getTime()) || ngaySinh > new Date()) {
            return { error: "Ngày sinh không hợp lệ" };
        }
    }

    let phai;
    if (body.phai) {
        if (!GENDERS.includes(body.phai)) {
            return { error: `Giới tính phải là một trong: ${GENDERS.join(", ")}` };
        }
        phai = body.phai;
    }

    const diaChi = optionalText(body.diaChi, 300);
    if (diaChi.error) return { error: "Địa chỉ không hợp lệ (tối đa 300 ký tự)" };

    const email = normalizeEmail(body.email);
    if (body.email && (!email || !isValidEmail(email))) {
        return { error: "Email không hợp lệ" };
    }
    const soDienThoai = normalizePhone(body.dienThoai);
    if (body.dienThoai && !soDienThoai) {
        return { error: "Số điện thoại không hợp lệ" };
    }

    return {
        values: {
            hoLot,
            ten,
            ngaySinh,
            phai,
            diaChi: diaChi.value,
            dienThoai: body.dienThoai ? String(body.dienThoai).trim() : undefined,
            email: email || undefined
        },
        email,
        soDienThoai
    };
}

// Cập nhật hồ sơ độc giả và đồng bộ email/số điện thoại đăng nhập của tài khoản liên kết.
async function updateReaderProfile(docGia, body) {
    const result = validateReaderProfile(body);
    if (result.error) return { status: 400, message: result.error };

    Object.assign(docGia, result.values);
    await docGia.validate();

    const account = await TaiKhoan.findOne({ docGiaId: docGia._id });
    if (account) {
        if (!result.email && !result.soDienThoai) {
            return {
                status: 400,
                message: "Tài khoản cần giữ lại email hoặc số điện thoại để đăng nhập"
            };
        }
        await saveAccountAndProfile(account, {
            email: result.email || undefined,
            soDienThoai: result.soDienThoai || undefined
        }, docGia);
        return { docGia };
    }

    await docGia.save();
    return { docGia };
}

module.exports = { validateReaderProfile, updateReaderProfile };
