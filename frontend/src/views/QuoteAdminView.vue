<script setup>
import CatalogPage from "../components/CatalogPage.vue";
import { trichDanService } from "../services/resources";
import { trichDanFields } from "../config/fields";
import { formatDate } from "../utils/format";

// Quản lý trích dẫn (thủ thư/admin): dùng CatalogPage, có ẩn/hiện trích dẫn.
// Quản lý trích dẫn: thủ thư/admin thêm, sửa, ẩn/hiện; nút xóa chỉ hiện với admin (CatalogPage tự xử lý).
const columns = [
  { label: "Nội dung", value: q => (q.noiDung.length > 120 ? `${q.noiDung.slice(0, 120)}…` : q.noiDung) },
  { label: "Tác giả", value: q => q.tacGia || "Khuyết danh", class: "text-nowrap" },
  { label: "Trạng thái", slot: "status", class: "text-nowrap" },
  { label: "Ngày thêm", value: q => formatDate(q.createdAt), class: "text-nowrap" }
];
// Ô chọn trong form dùng chuỗi "true"/"false"; bỏ trống thì mặc định hiển thị.
const toForm = q => ({ ...q, tacGia: q.tacGia || "", nguon: q.nguon || "", hienThi: q.hienThi === false ? "false" : "true" });
const save = (v, item) => {
  const data = {
    noiDung: v.noiDung.trim(),
    tacGia: v.tacGia.trim() || null,
    nguon: v.nguon.trim() || null,
    hienThi: v.hienThi !== "false"
  };
  return item ? trichDanService.update(item._id, data) : trichDanService.create(data);
};
const detailRows = q => [
  { label: "Nội dung", value: q.noiDung },
  { label: "Tác giả", value: q.tacGia || "Khuyết danh" },
  { label: "Nguồn", value: q.nguon },
  { label: "Trạng thái", value: q.hienThi ? "Hiển thị" : "Ẩn" },
  { label: "Ngày thêm", value: formatDate(q.createdAt) }
];
</script>

<template>
  <CatalogPage title="Trích dẫn" item-name="trích dẫn" add-label="Thêm trích dẫn"
    search-placeholder="Tìm theo nội dung, tác giả hoặc nguồn" :load="() => trichDanService.list({ tatCa: 'true' })" :columns="columns"
    :search-text="q => `${q.noiDung} ${q.tacGia || ''} ${q.nguon || ''}`" :fields="trichDanFields" :to-form="toForm" :save="save"
    :detail-rows="detailRows" :remove="q => trichDanService.remove(q._id)" :item-label="q => `trích dẫn “${q.noiDung.slice(0, 40)}”`">
    <template #status="{ item }">
      <span class="status-badge" :class="item.hienThi ? 'badge-green' : 'badge-gray'">
        <span class="dot" aria-hidden="true"></span>{{ item.hienThi ? "Hiển thị" : "Ẩn" }}
      </span>
    </template>
  </CatalogPage>
</template>
