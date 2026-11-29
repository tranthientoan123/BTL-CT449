import { startOfDay } from "./format";

// Backend trả sẵn trường trangThai cho mỗi phiếu: choDuyet, tuChoi, choNhanSach, dangMuon, quaHan, daTra, quaHanNhan.
// Nếu thiếu trangThai thì suy ra theo đúng thứ tự: có ngayTra → Đã trả; có ngayNhan → Đang mượn; còn lại → Chờ nhận.
export const STATUS = {
  choDuyet: { label: "Chờ duyệt", cls: "badge-purple", icon: "bi-hourglass" },
  choNhanSach: { label: "Chờ nhận", cls: "badge-lime", icon: "bi-clock" },
  dangMuon: { label: "Đang mượn", cls: "badge-blue", icon: "bi-book" },
  quaHan: { label: "Quá hạn", cls: "badge-red", icon: "bi-exclamation-triangle" },
  daTra: { label: "Đã trả", cls: "badge-green", icon: "bi-check-circle" },
  tuChoi: { label: "Đã từ chối", cls: "badge-gray", icon: "bi-x-circle" },
  // Đã duyệt nhưng không đến nhận trong 24 giờ giữ chỗ: phiếu tự hủy, phạt 5.000 đ.
  quaHanNhan: { label: "Quá hạn nhận", cls: "badge-amber", icon: "bi-hourglass-bottom" }
};

// Trạng thái của phiếu mượn: dùng trạng thái server trả về, nếu không có thì suy ra từ ngày nhận/ngày trả.
export function loanStatus(loan) {
  if (loan?.trangThai && STATUS[loan.trangThai]) return loan.trangThai;
  if (loan?.ngayTra) return "daTra";
  if (loan?.ngayNhan) return "dangMuon";
  return "choNhanSach";
}

// Chưa đến ngày hẹn nhận (ngayMuon) thì chưa được giao sách.
export function isBeforePickupDate(loan, today = new Date()) {
  if (!loan?.ngayMuon) return false;
  return startOfDay(today) < startOfDay(loan.ngayMuon);
}

// Số quyển còn có thể mượn của một sách (đã trừ quyển đang được giữ chỗ).
export const availableCopies = book => book?.soCoTheMuon ?? book?.soQuyen ?? 0;

export const TINH_TRANG_SACH = [
  { value: "tot", label: "Tốt" },
  { value: "huHaiNhe", label: "Hư hại nhẹ (phạt 15.000 đ)" },
  { value: "rach", label: "Rách (phạt bằng đơn giá sách)" }
];
