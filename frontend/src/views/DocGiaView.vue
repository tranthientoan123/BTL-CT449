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
  { label: "Tiền phạt còn nợ", value: formatMoney(d.tienPhatChuaThanhToan || 0) },
  { label: "Tài khoản", value: d.coTaiKhoan ? (d.taiKhoanHoatDong ? "Đang hoạt động" : "Đã khóa") : "Chưa có tài khoản" }
];
</script>

<template>
  <CatalogPage title="Độc giả" item-name="độc giả" add-label="Thêm độc giả" search-placeholder="Tìm theo mã, họ tên hoặc điện thoại"
    :load="docGiaService.list" :columns="columns" :search-text="d => `${d.maDocGia} ${fullName(d)} ${d.dienThoai || ''}`"
    :fields="docGiaFields" :to-form="toForm" :save="save" :detail-rows="detailRows"
    :remove="d => docGiaService.remove(d._id)" :item-label="d => `${d.maDocGia} – ${fullName(d)}`" />
</template>
