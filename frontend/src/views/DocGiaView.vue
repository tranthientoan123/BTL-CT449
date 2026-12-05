<script setup>
import CatalogPage from "../components/CatalogPage.vue";
import { docGiaService } from "../services/resources";
import { docGiaFields } from "../config/fields";
import { formatDate, formatMoney, fullName, toDateInput } from "../utils/format";

// Quản lý độc giả: dùng CatalogPage kèm số sách đang mượn của từng độc giả.
const columns = [
  { label: "Mã độc giả", value: d => d.maDocGia, class: "text-nowrap" },
  { label: "Họ tên", value: d => fullName(d) },
  { label: "Điện thoại", value: d => d.dienThoai || "—", class: "text-nowrap" },
  { label: "Đang mượn", value: d => d.soSachDangMuon ?? 0, class: "text-center" }
];
// Chuyển ngày sinh sang dạng yyyy-mm-dd cho ô chọn ngày.
const toForm = d => ({ ...d, ngaySinh: toDateInput(d.ngaySinh) });
// Gửi dữ liệu form độc giả (thêm mới khi item rỗng, ngược lại là cập nhật).
function save(v, item) {
  const data = {
    hoLot: v.hoLot, ten: v.ten, ngaySinh: v.ngaySinh || "", phai: v.phai || "",
    diaChi: v.diaChi || "", dienThoai: v.dienThoai || "", email: v.email || ""
  };
  return item ? docGiaService.update(item._id, data) : docGiaService.create(data);
}
// Tiền phạt còn nợ kèm hạn nộp gần nhất, hoặc phần đã quá hạn nộp.
function fineText(d) {
  if (!d.tienPhatChuaThanhToan) return formatMoney(0);
  if (d.khoaDoNoPhat) return `${formatMoney(d.tienPhatChuaThanhToan)} (quá hạn nộp: ${formatMoney(d.tienPhatQuaHan)})`;
  return d.hanNopPhat ? `${formatMoney(d.tienPhatChuaThanhToan)} (hạn nộp: hết ngày ${formatDate(d.hanNopPhat)})` : formatMoney(d.tienPhatChuaThanhToan);
}
// Trạng thái tài khoản; khóa do nợ phạt tự mở khi nộp đủ phần quá hạn.
function accountText(d) {
  if (!d.coTaiKhoan) return "Chưa có tài khoản";
  if (!d.taiKhoanHoatDong) return "Đã khóa";
  return d.khoaDoNoPhat ? "Bị khóa do nợ phạt quá hạn (tự mở khi nộp đủ)" : "Đang hoạt động";
}
// Các dòng hiển thị trong hộp thoại chi tiết độc giả.
const detailRows = d => [
  { label: "Mã độc giả", value: d.maDocGia },
  { label: "Họ tên", value: fullName(d) },
  { label: "Ngày sinh", value: formatDate(d.ngaySinh) },
  { label: "Giới tính", value: d.phai },
  { label: "Điện thoại", value: d.dienThoai },
  { label: "Email", value: d.email },
  { label: "Địa chỉ", value: d.diaChi },
  { label: "Số sách đang mượn", value: d.soSachDangMuon ?? 0 },
  { label: "Tiền phạt còn nợ", value: fineText(d) },
  { label: "Tài khoản", value: accountText(d) }
];
</script>

<template>
  <CatalogPage title="Độc giả" item-name="độc giả" add-label="Thêm độc giả" search-placeholder="Tìm theo mã, họ tên hoặc điện thoại"
    :load="docGiaService.list" :columns="columns" :search-text="d => `${d.maDocGia} ${fullName(d)} ${d.dienThoai || ''}`"
    :fields="docGiaFields" :to-form="toForm" :save="save" :detail-rows="detailRows"
    :remove="d => docGiaService.remove(d._id)" :item-label="d => `${d.maDocGia} – ${fullName(d)}`" />
</template>
