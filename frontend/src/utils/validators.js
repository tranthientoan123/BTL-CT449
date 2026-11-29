// Quy tắc kiểm tra phía giao diện, khớp với backend để báo lỗi ngay khi nhập.
export const PASSWORD_MIN = 8;
export const PASSWORD_MAX = 128;

// Kiểm tra email có dạng ten@mien.duoi.
export function isEmail(value) {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(String(value || "").trim());
}

// Số điện thoại 10–11 chữ số (cho phép khoảng trắng, dấu chấm, gạch, ngoặc và đầu số +84), khớp backend.
export function isPhone(value) {
  let phone = String(value || "").trim().replace(/[\s.\-()]/g, "");
  if (phone.startsWith("+84")) phone = "0" + phone.slice(3);
  return /^\d{10,11}$/.test(phone);
}

// Thông báo lỗi của mật khẩu (độ dài), chuỗi rỗng nếu hợp lệ.
export function passwordError(value) {
  if (!value) return "Hãy nhập mật khẩu";
  if (value.length < PASSWORD_MIN) return `Mật khẩu tối thiểu ${PASSWORD_MIN} ký tự`;
  if (value.length > PASSWORD_MAX) return `Mật khẩu tối đa ${PASSWORD_MAX} ký tự`;
  return "";
}

// Độ mạnh mật khẩu 0–4 để hiển thị thanh gợi ý (không chặn khi gửi).
export function passwordStrength(value = "") {
  let score = 0;
  if (value.length >= PASSWORD_MIN) score++;
  if (value.length >= 12) score++;
  if (/[a-z]/.test(value) && /[A-Z]/.test(value)) score++;
  if (/\d/.test(value) && /[^A-Za-z0-9]/.test(value)) score++;
  const levels = [
    { label: "Rất yếu", cls: "bg-danger" },
    { label: "Yếu", cls: "bg-danger" },
    { label: "Trung bình", cls: "bg-warning" },
    { label: "Khá", cls: "bg-info" },
    { label: "Mạnh", cls: "bg-success" }
  ];
  return { score, ...levels[score] };
}

// Ngày sinh không bắt buộc, nhưng nếu nhập thì phải là ngày hợp lệ và không ở tương lai.
export function birthDateError(value) {
  if (!value) return "";
  const date = new Date(value);
  if (Number.isNaN(date.getTime()) || date > new Date()) return "Ngày sinh không hợp lệ";
  return "";
}
