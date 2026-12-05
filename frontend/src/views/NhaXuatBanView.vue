<script setup>
import CatalogPage from "../components/CatalogPage.vue";
import { nhaXuatBanService } from "../services/resources";
import { nhaXuatBanFields } from "../config/fields";

// Quản lý nhà xuất bản: dùng CatalogPage.
const columns = [
  { label: "Mã NXB", value: n => n.maNXB, class: "text-nowrap" },
  { label: "Tên nhà xuất bản", value: n => n.tenNXB },
  { label: "Địa chỉ", value: n => n.diaChi || "—" }
];
// Mã NXB do backend tự sinh, form chỉ gửi tenNXB và diaChi.
const save = (v, item) => {
  const data = { tenNXB: v.tenNXB.trim(), diaChi: v.diaChi.trim() };
  return item ? nhaXuatBanService.update(item._id, data) : nhaXuatBanService.create(data);
};
</script>

<template>
  <CatalogPage title="Nhà xuất bản" item-name="nhà xuất bản" add-label="Thêm nhà xuất bản"
    search-placeholder="Tìm theo mã hoặc tên" :load="nhaXuatBanService.list" :columns="columns"
    :search-text="n => `${n.maNXB} ${n.tenNXB} ${n.diaChi || ''}`" :fields="nhaXuatBanFields" :save="save"
    :remove="n => nhaXuatBanService.remove(n._id)" :item-label="n => `“${n.tenNXB}”`" />
</template>
