<script setup>
import { onMounted, ref } from "vue";
import CatalogPage from "../components/CatalogPage.vue";
import BookCover from "../components/BookCover.vue";
import { nhaXuatBanService, sachService } from "../services/resources";
import { sachFields } from "../config/fields";
import { formatMoney } from "../utils/format";

// Quản lý sách: dùng CatalogPage, kèm ảnh bìa, chọn nhà xuất bản/thể loại và số quyển còn có thể mượn.
// Lựa chọn cho form: nhà xuất bản (giá trị là _id, gửi theo trường nhaXuatBanId) và danh sách thể loại.
const options = ref({ nhaXuatBan: [], theLoai: [] });
onMounted(async () => {
  const [publishers, categories] = await Promise.allSettled([nhaXuatBanService.list(), sachService.categories()]);
  // Lỗi tải: form vẫn mở được, ô chọn trống và lỗi lưu sẽ hiện từ backend
  options.value = {
    nhaXuatBan: publishers.status === "fulfilled" ? publishers.value.map(n => ({ value: n._id, label: `${n.maNXB} – ${n.tenNXB}` })) : [],
    theLoai: categories.status === "fulfilled" ? categories.value.map(name => ({ value: name, label: name })) : []
  };
});

const columns = [
  { label: "Mã sách", value: s => s.maSach, class: "text-nowrap" },
  { label: "Sách", value: s => s.tenSach, slot: "book" },
  { label: "Thể loại", value: s => s.theLoai || "—", class: "text-nowrap" },
  { label: "Nhà xuất bản", value: s => s.nhaXuatBanId?.tenNXB || "—" },
  { label: "Số quyển hiện có", value: s => `${s.soQuyen}${s.soCoTheMuon !== undefined && s.soCoTheMuon !== s.soQuyen ? ` (có thể mượn: ${s.soCoTheMuon})` : ""}`, class: "text-nowrap" },
  { label: "Đơn giá", value: s => formatMoney(s.donGia), class: "text-end text-nowrap" }
];

// Khi sửa: chọn sẵn nhà xuất bản hiện tại bằng _id của object đã populate.
const toForm = s => ({ ...s, nhaXuatBanId: s.nhaXuatBanId?._id || s.nhaXuatBanId || "" });

// Đổi giá trị ô nhập số sang Number; ô trống giữ chuỗi rỗng để server hiểu là bỏ trống.
const num = v => (v === "" || v === null || v === undefined ? "" : Number(v));
// Lưu sách: thêm mới gửi kèm ảnh bìa; khi sửa thì cập nhật thông tin rồi thay ảnh bìa nếu đã chọn ảnh mới.
async function save(v, item) {
  const data = {
    tenSach: String(v.tenSach).trim(),
    nhaXuatBanId: v.nhaXuatBanId,
    donGia: num(v.donGia),
    soQuyen: num(v.soQuyen),
    namXuatBan: num(v.namXuatBan),
    soTrang: num(v.soTrang),
    nguonGocTacGia: v.nguonGocTacGia ?? "",
    theLoai: v.theLoai ?? "",
    isbn: v.isbn ?? "",
    ngonNgu: v.ngonNgu ?? "",
    hinhThuc: v.hinhThuc ?? "",
    viTri: v.viTri ?? "",
    moTa: v.moTa ?? ""
  };
  // Thêm mới: gửi thông tin kèm ảnh bìa (bắt buộc) trong một request.
  if (!item) return sachService.create(data, v.anhBia);
  // Sửa: cập nhật thông tin, rồi thay ảnh bìa nếu người dùng chọn ảnh mới.
  const updated = await sachService.update(item._id, data);
  if (v.anhBia instanceof File) await sachService.setCover(item._id, v.anhBia);
  return updated;
}

// Các dòng hiển thị trong hộp thoại chi tiết sách.
const detailRows = s => [
  { label: "Mã sách", value: s.maSach },
  { label: "Tên sách", value: s.tenSach },
  { label: "Tác giả / nguồn gốc", value: s.nguonGocTacGia },
  { label: "Nhà xuất bản", value: s.nhaXuatBanId?.tenNXB },
  { label: "Năm xuất bản", value: s.namXuatBan },
  { label: "Thể loại", value: s.theLoai },
  { label: "Số quyển trong kho", value: s.soQuyen },
  { label: "Đang được mượn", value: s.soDangMuon },
  { label: "Đã đặt trước", value: s.soDatTruoc },
  { label: "Có thể mượn", value: s.soCoTheMuon },
  { label: "Đơn giá", value: formatMoney(s.donGia) },
  { label: "ISBN", value: s.isbn },
  { label: "Vị trí", value: s.viTri }
];
</script>

<template>
  <CatalogPage title="Sách" item-name="sách" add-label="Thêm sách" search-placeholder="Tìm theo mã, tên sách hoặc tác giả"
    :load="() => sachService.list()" :columns="columns" :search-text="s => `${s.maSach} ${s.tenSach} ${s.nguonGocTacGia || ''} ${s.theLoai || ''}`"
    :fields="sachFields" :options="options" :to-form="toForm" :save="save" :detail-rows="detailRows"
    :remove="s => sachService.remove(s._id)" :item-label="s => `“${s.tenSach}”`">
    <template #book="{ item }">
      <div class="book-title-cell">
        <BookCover :src="item.anhBia" :title="item.tenSach" size="xs" />
        <span class="min-w-0">
          <span class="d-block fw-semibold text-truncate">{{ item.tenSach }}</span>
          <span class="d-block small text-muted text-truncate">{{ item.nguonGocTacGia || "Chưa rõ tác giả" }}</span>
        </span>
      </div>
    </template>
    <template #detail-aside="{ item }">
      <BookCover :src="item.anhBia" :title="item.tenSach" size="md" />
    </template>
  </CatalogPage>
</template>
