<script setup>
import { computed, ref } from "vue";
import { useRouter } from "vue-router";
import { auth } from "../stores/auth";
import { pageSearch } from "../stores/pageSearch";
import BookCover from "./BookCover.vue";
import { docGiaService, muonSachService, sachService } from "../services/resources";
import { fullName, normalizeText } from "../utils/format";

// Ô tìm nhanh trên thanh trên cùng: độc giả tìm sách; thủ thư/admin tìm thêm độc giả và phiếu mượn,
// chọn kết quả thì chuyển tới trang tương ứng đã lọc sẵn.
// Tìm nhanh: thủ thư/admin tìm sách, độc giả, phiếu mượn; độc giả tìm sách.
// Dữ liệu tải khi bấm vào ô lần đầu và được giữ 60 giây.
// Khi đang ở trang danh sách (PageHeader có search), ô này lọc trực tiếp dữ liệu của trang đó.
const CACHE_MS = 60 * 1000;
const MAX_PER_GROUP = 5;

const router = useRouter();
const query = ref("");
const open = ref(false);
const loading = ref(false);
const activeIndex = ref(-1);
const data = ref({ books: [], readers: [], loans: [] });
let loadedAt = 0;

const pageMode = computed(() => pageSearch.owner !== null);
const placeholder = computed(() => {
  if (pageMode.value) return pageSearch.placeholder;
  return auth.isStaff ? "Tìm sách, độc giả, phiếu mượn…" : "Tìm sách theo tên, tác giả…";
});

// Tải sách, độc giả và phiếu mượn để tìm ngay trên trình duyệt.
// Dữ liệu được dùng lại trong CACHE_MS để không gọi server mỗi lần gõ phím.
async function ensureData() {
  if (Date.now() - loadedAt < CACHE_MS || loading.value) return;
  loading.value = true;
  try {
    const [books, readers, loans] = await Promise.all([
      sachService.list(),
      auth.isStaff ? docGiaService.list() : [],
      auth.isStaff ? muonSachService.list() : []
    ]);
    data.value = { books, readers, loans };
    loadedAt = Date.now();
  } catch {
    /* Lỗi mạng: giữ dữ liệu cũ, không chặn việc gõ */
  } finally {
    loading.value = false;
  }
}

const groups = computed(() => {
  const q = normalizeText(query.value.trim());
  if (!q) return [];
  const match = text => normalizeText(text).includes(q);
  const result = [];

  const books = data.value.books
    .filter(b => match(`${b.maSach} ${b.tenSach} ${b.nguonGocTacGia || ""} ${b.isbn || ""}`))
    .slice(0, MAX_PER_GROUP)
    .map(b => ({
      key: `s-${b._id}`, icon: "bi-book", cover: b.anhBia || null, isBook: true, title: b.tenSach, sub: `${b.maSach} · ${b.nguonGocTacGia || "Chưa rõ tác giả"}`,
      to: auth.isStaff ? { path: "/sach", query: { q: b.maSach } } : { path: "/tra-cuu", query: { q: b.tenSach } }
    }));
  if (books.length) result.push({ label: "Sách", items: books });

  const readers = data.value.readers
    .filter(d => match(`${d.maDocGia} ${fullName(d)} ${d.dienThoai || ""} ${d.email || ""}`))
    .slice(0, MAX_PER_GROUP)
    .map(d => ({
      key: `d-${d._id}`, icon: "bi-person", title: fullName(d), sub: `${d.maDocGia} · ${d.dienThoai || d.email || ""}`,
      to: { path: "/doc-gia", query: { q: d.maDocGia } }
    }));
  if (readers.length) result.push({ label: "Độc giả", items: readers });

  const loans = data.value.loans
    .filter(l => match(`${l.maPhieu || ""} ${fullName(l.docGiaId)} ${l.sachId?.tenSach || ""}`))
    .slice(0, MAX_PER_GROUP)
    .map(l => ({
      key: `p-${l._id}`, icon: "bi-journal-text", title: `${l.maPhieu || "Phiếu"} · ${l.sachId?.tenSach || "—"}`, sub: fullName(l.docGiaId),
      to: { path: "/phieu-muon", query: { q: l.maPhieu || l.sachId?.tenSach || "" } }
    }));
  if (loans.length) result.push({ label: "Phiếu mượn", items: loans });
  return result;
});
const flatItems = computed(() => groups.value.flatMap(g => g.items));

// Mở trang của kết quả được chọn và đóng danh sách gợi ý.
function go(item) {
  if (!item) return;
  open.value = false;
  query.value = "";
  activeIndex.value = -1;
  router.push(item.to);
}

// Điều khiển danh sách gợi ý bằng bàn phím: mũi tên lên/xuống để chọn, Enter để mở, Esc để đóng.
function onKeydown(event) {
  if (event.key === "ArrowDown") {
    event.preventDefault();
    open.value = true;
    activeIndex.value = Math.min(flatItems.value.length - 1, activeIndex.value + 1);
  } else if (event.key === "ArrowUp") {
    event.preventDefault();
    activeIndex.value = Math.max(0, activeIndex.value - 1);
  } else if (event.key === "Enter") {
    event.preventDefault();
    go(flatItems.value[activeIndex.value] || flatItems.value[0]);
  } else if (event.key === "Escape") {
    open.value = false;
  }
}
// Mỗi lần gõ: mở danh sách gợi ý và tải dữ liệu nếu chưa có.
function onInput() {
  open.value = true;
  activeIndex.value = -1;
  ensureData();
}
// Đóng danh sách sau khi rời ô (trễ một chút để kịp nhận cú bấm vào kết quả).
function onBlur() {
  setTimeout(() => { open.value = false; }, 150);
}
</script>

<template>
  <div class="global-search" role="search">
    <i class="bi bi-search search-icon" aria-hidden="true"></i>
    <input v-if="pageMode" v-model="pageSearch.value" type="search" class="form-control search-input"
      :placeholder="placeholder" :aria-label="placeholder" autocomplete="off" />
    <input v-else v-model="query" type="search" class="form-control search-input" :placeholder="placeholder" :aria-label="placeholder"
      aria-autocomplete="list" :aria-expanded="open && query.trim().length > 0" autocomplete="off"
      @focus="ensureData(); open = true" @input="onInput" @keydown="onKeydown" @blur="onBlur" />
    <div v-if="open && query.trim()" class="search-results" role="listbox">
      <div v-if="loading && !flatItems.length" class="px-3 py-2 text-muted small">Đang tải…</div>
      <div v-else-if="!flatItems.length" class="px-3 py-2 text-muted small">Không tìm thấy kết quả cho “{{ query.trim() }}”.</div>
      <template v-for="group in groups" :key="group.label">
        <div class="result-group">{{ group.label }}</div>
        <button v-for="item in group.items" :key="item.key" type="button" class="result-item" role="option"
          :class="{ active: flatItems[activeIndex]?.key === item.key }" :aria-selected="flatItems[activeIndex]?.key === item.key"
          @mousedown.prevent="go(item)">
          <BookCover v-if="item.isBook" :src="item.cover" :title="item.title" size="xs" />
          <i v-else class="bi" :class="item.icon" aria-hidden="true"></i>
          <span class="min-w-0">
            <span class="d-block fw-semibold text-truncate">{{ item.title }}</span>
            <span class="d-block small text-muted text-truncate">{{ item.sub }}</span>
          </span>
        </button>
      </template>
    </div>
  </div>
</template>
