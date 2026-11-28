import { startOfDay } from "./format";

export const STATUS = {
  choDuyet: { label: "Chờ duyệt", cls: "badge-purple", icon: "bi-hourglass" },
  choNhanSach: { label: "Chờ nhận", cls: "badge-lime", icon: "bi-clock" },
  dangMuon: { label: "Đang mượn", cls: "badge-blue", icon: "bi-book" },
  quaHan: { label: "Quá hạn", cls: "badge-red", icon: "bi-exclamation-triangle" },
  daTra: { label: "Đã trả", cls: "badge-green", icon: "bi-check-circle" },
  tuChoi: { label: "Đã từ chối", cls: "badge-gray", icon: "bi-x-circle" }
};

export function loanStatus(loan) {
  if (loan?.trangThai && STATUS[loan.trangThai]) return loan.trangThai;
  if (loan?.ngayTra) return "daTra";
  if (loan?.ngayNhan) return "dangMuon";
  return "choNhanSach";
}

export function isBeforePickupDate(loan, today = new Date()) {
  if (!loan?.ngayMuon) return false;
  return startOfDay(today) < startOfDay(loan.ngayMuon);
}

export const TINH_TRANG_SACH = [
  { value: "tot", label: "Tốt" },
  { value: "huHaiNhe", label: "Hư hại nhẹ (phạt 15.000 đ)" },
  { value: "rach", label: "Rách (phạt bằng đơn giá sách)" }
];
