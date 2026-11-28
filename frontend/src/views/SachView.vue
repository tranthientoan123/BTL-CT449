<script setup>
import { onMounted, ref } from "vue";
import CatalogPage from "../components/CatalogPage.vue";
import { nhaXuatBanService, sachService } from "../services/resources";
import { sachFields } from "../config/fields";
import { formatMoney } from "../utils/format";

// Lựa chọn nhà xuất bản tải từ API thật; giá trị là _id để gửi theo trường nhaXuatBanId.
const options = ref({ nhaXuatBan: [] });
onMounted(async () => {
  try {
    const list = await nhaXuatBanService.list();
    options.value = { nhaXuatBan: list.map(n => ({ value: n._id, label: `${n.maNXB} – ${n.tenNXB}` })) };
  } catch { /* Form vẫn mở được, ô chọn sẽ trống và lỗi lưu sẽ hiện từ backend */ }
});

const columns = [
  { label: "Mã sách", value: s => s.maSach, class: "text-nowrap" },
  { label: "Tên sách", value: s => s.tenSach },
  { label: "Nhà xuất bản", value: s => s.nhaXuatBanId?.tenNXB || "—" },
  { label: "Số quyển hiện có", value: s => `${s.soQuyen}${s.soCoTheMuon !== undefined && s.soCoTheMuon !== s.soQuyen ? ` (có thể mượn: ${s.soCoTheMuon})` : ""}`, class: "text-nowrap" },
  { label: "Đơn giá", value: s => formatMoney(s.donGia), class: "text-end text-nowrap" }
];

// Khi sửa: chọn sẵn nhà xuất bản hiện tại bằng _id của object đã populate.
const toForm = s => ({ ...s, nhaXuatBanId: s.nhaXuatBanId?._id || s.nhaXuatBanId || "" });

const num = v => (v === "" || v === null || v === undefined ? "" : Number(v));
function save(v, item) {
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
  return item ? sachService.update(item._id, data) : sachService.create(data);
}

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
  <CatalogPage title="Sách" item-name="sách" add-label="Thêm sách" search-placeholder="Tìm theo mã hoặc tên sách"
    :load="() => sachService.list()" :columns="columns" :search-text="s => `${s.maSach} ${s.tenSach}`"
    :fields="sachFields" :options="options" :to-form="toForm" :save="save" :detail-rows="detailRows"
    :remove="s => sachService.remove(s._id)" :item-label="s => `“${s.tenSach}”`" />
</template>
