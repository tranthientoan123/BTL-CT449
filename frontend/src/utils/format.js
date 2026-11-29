// Ngày theo định dạng Việt Nam: dd/mm/yyyy
export function formatDate(value) {
  if (!value) return "—";
  const d = new Date(value);
  return Number.isNaN(d.getTime()) ? "—" : d.toLocaleDateString("vi-VN");
}

// Ngày giờ ngắn kiểu Việt Nam (vd. 14:30 30/11/2026); trống thì hiện "—".
export function formatDateTime(value) {
  if (!value) return "—";
  const d = new Date(value);
  return Number.isNaN(d.getTime()) ? "—" : d.toLocaleString("vi-VN", { dateStyle: "short", timeStyle: "short" });
}

// Định dạng tiền Việt Nam (vd. 15.000 ₫); trống thì hiện "—".
export function formatMoney(value) {
  if (value === null || value === undefined || value === "") return "—";
  return Number(value).toLocaleString("vi-VN", { style: "currency", currency: "VND" });
}

// Chuỗi "YYYY-MM-DD" theo giờ máy (dùng cho input type="date" và gửi lên backend).
export function toDateInput(value = new Date()) {
  if (!value) return "";
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return "";
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${d.getFullYear()}-${m}-${day}`;
}

// Cộng thêm số ngày theo lịch.
export function addDays(date, days) {
  const d = new Date(date);
  d.setDate(d.getDate() + days);
  return d;
}

// Mốc 0 giờ của một ngày (mặc định hôm nay).
export function startOfDay(value = new Date()) {
  const d = new Date(value);
  d.setHours(0, 0, 0, 0);
  return d;
}

// Họ tên đầy đủ của độc giả (họ lót + tên).
export function fullName(docGia) {
  if (!docGia || typeof docGia !== "object") return "—";
  return `${docGia.hoLot || ""} ${docGia.ten || ""}`.trim() || "—";
}

// Bỏ dấu để tìm kiếm tiếng Việt không phân biệt dấu/hoa thường.
export function normalizeText(value) {
  return String(value ?? "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/đ/g, "d").replace(/Đ/g, "D")
    .toLowerCase();
}
