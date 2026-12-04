<script setup>
import { computed, onMounted, ref } from "vue";
import { useRouter } from "vue-router";
import LoadState from "../components/LoadState.vue";
import BookCover from "../components/BookCover.vue";
import BookShelf from "../components/BookShelf.vue";
import { auth } from "../stores/auth";
import { muonSachService, sachService, thongBaoService, trichDanService } from "../services/resources";
import { errorMessage } from "../services/api";
import { formatDate, formatMoney, startOfDay } from "../utils/format";
import { loanStatus } from "../utils/loanStatus";
import { LIBRARY_INFO } from "../config/library";

const SHELF_SIZE = 12;
const router = useRouter();
const loans = ref([]);
const books = ref([]);
const notices = ref([]);
const loading = ref(true);
const error = ref("");

// Tải phiếu mượn, sách và thông báo cho trang chủ độc giả.
async function load() {
  loading.value = true;
  error.value = "";
  try {
    const [l, b, n] = await Promise.all([
      muonSachService.list(),
      sachService.list(),
      thongBaoService.list({ limit: 4 })
    ]);
    loans.value = l;
    books.value = b;
    notices.value = n.items;
  } catch (e) {
    error.value = errorMessage(e);
  } finally {
    loading.value = false;
  }
}
onMounted(load);

// Trích dẫn hôm nay; lỗi hoặc chưa có trích dẫn thì ẩn khối này, không ảnh hưởng phần còn lại của trang.
const quote = ref(null);
onMounted(() => trichDanService.today().then(q => { quote.value = q; }).catch(() => {}));

const greeting = computed(() => {
  const hour = new Date().getHours();
  return hour < 11 ? "Chào buổi sáng" : hour < 14 ? "Chào buổi trưa" : hour < 18 ? "Chào buổi chiều" : "Chào buổi tối";
});

// Ô tìm kiếm giữa banner: chuyển sang trang Tra cứu với từ khóa đã nhập.
const keyword = ref("");
function search() {
  const q = keyword.value.trim();
  router.push(q ? { path: "/tra-cuu", query: { q } } : "/tra-cuu");
}

// Số ngày còn lại đến hạn trả (âm là đã quá hạn).
const daysLeft = loan => Math.round((startOfDay(loan.ngayHenTra) - startOfDay()) / 86400000);
const onLoan = computed(() => loans.value.filter(l => ["dangMuon", "quaHan"].includes(loanStatus(l))));
// Sách đang mượn, sắp hết hạn (hoặc đã quá hạn) đứng trước; tối đa 4 cuốn trên trang chủ.
const byDueDate = computed(() =>
  onLoan.value.filter(l => l.ngayHenTra).sort((a, b) => new Date(a.ngayHenTra) - new Date(b.ngayHenTra))
);
const dueList = computed(() => byDueDate.value.slice(0, 4));
// Phần trăm thời gian mượn đã trôi qua (từ ngày nhận đến hạn trả), dùng cho thanh tiến độ.
function elapsedPercent(l) {
  const start = startOfDay(l.ngayNhan || l.ngayMuon).getTime();
  const end = startOfDay(l.ngayHenTra).getTime();
  if (end <= start) return 100;
  return Math.min(100, Math.max(0, Math.round((startOfDay().getTime() - start) / (end - start) * 100)));
}
// Mức độ gấp: quá hạn (đỏ), còn ≤ 3 ngày (vàng), còn lâu (xanh ngọc).
const urgency = l => (daysLeft(l) < 0 ? "late" : daysLeft(l) <= 3 ? "soon" : "ok");
// Tóm tắt ở đáy khối "Sách đang mượn": tổng số lượt đã nhận sách, đã trả, số sách còn gia hạn được.
const loanSummary = computed(() => [
  { label: "Đã mượn", value: loans.value.filter(l => l.ngayNhan).length, icon: "bi-book" },
  { label: "Đã trả", value: loans.value.filter(l => l.ngayTra).length, icon: "bi-check2-circle" },
  { label: "Còn gia hạn được", value: onLoan.value.filter(l => loanStatus(l) === "dangMuon" && !(l.soLanGiaHan > 0)).length, icon: "bi-arrow-repeat" }
]);
const dueText = l => (daysLeft(l) < 0 ? `Quá hạn ${-daysLeft(l)} ngày` : daysLeft(l) === 0 ? "Hết hạn hôm nay" : `Còn ${daysLeft(l)} ngày`);
const pending = computed(() => loans.value.filter(l => ["choDuyet", "choNhanSach"].includes(loanStatus(l))));
const unpaid = computed(() => loans.value
  .filter(l => l.trangThaiPhat === "chuaThanhToan")
  .reduce((sum, l) => sum + (l.tongTienPhat || 0), 0));

const cards = computed(() => [
  { label: "Đang mượn", value: onLoan.value.length, icon: "bi-journal-bookmark-fill", tone: "tone-purple", to: "/phieu-cua-toi" },
  { label: "Quá hạn", value: onLoan.value.filter(l => loanStatus(l) === "quaHan").length, icon: "bi-exclamation-triangle-fill", tone: "tone-red", to: "/phieu-cua-toi" },
  { label: "Chờ duyệt / nhận", value: pending.value.length, icon: "bi-clock-fill", tone: "tone-lime", to: "/phieu-cua-toi" },
  { label: "Tiền phạt chưa trả", value: formatMoney(unpaid.value), icon: "bi-cash-coin", tone: "tone-cyan", to: "/phieu-cua-toi" }
]);

// Thể loại sắp theo số sách (dùng cho các chip dưới ô tìm kiếm).
const categories = computed(() => {
  const counts = {};
  for (const b of books.value) if (b.theLoai) counts[b.theLoai] = (counts[b.theLoai] || 0) + 1;
  return Object.entries(counts).sort((a, b) => b[1] - a[1]).map(([name]) => name);
});

// Kệ "Sách mới về": theo thời điểm thêm vào thư viện.
const newBooks = computed(() =>
  [...books.value].sort((a, b) => String(b.createdAt || b._id).localeCompare(String(a.createdAt || a._id))).slice(0, SHELF_SIZE)
);
// Kệ "Được đánh giá cao": sách có đánh giá, điểm cao trước, cùng điểm thì nhiều đánh giá hơn trước.
const topRated = computed(() =>
  books.value.filter(b => b.soDanhGia > 0)
    .sort((a, b) => b.diemTrungBinh - a.diemTrungBinh || b.soDanhGia - a.soDanhGia)
    .slice(0, SHELF_SIZE)
);
// Kệ gợi ý: thể loại độc giả mượn nhiều nhất, bỏ các sách đã từng mượn.
const favorite = computed(() => {
  const byId = new Map(books.value.map(b => [b._id, b]));
  const borrowed = new Set(loans.value.map(l => l.sachId?._id).filter(Boolean));
  const counts = {};
  for (const id of borrowed) {
    const theLoai = byId.get(id)?.theLoai;
    if (theLoai) counts[theLoai] = (counts[theLoai] || 0) + 1;
  }
  const theLoai = Object.entries(counts).sort((a, b) => b[1] - a[1])[0]?.[0];
  if (!theLoai) return null;
  const items = books.value.filter(b => b.theLoai === theLoai && !borrowed.has(b._id)).slice(0, SHELF_SIZE);
  return items.length ? { theLoai, items } : null;
});
</script>

<template>
  <div>
    <section class="home-hero reader-hero card border-0 mb-4">
      <div class="card-body text-center">
        <div class="text-white-50 small mb-1">{{ greeting }}, {{ auth.account?.ten || "bạn đọc" }} · {{ LIBRARY_INFO.slogan }}</div>
        <h1 class="reader-hero-title text-white">Hôm nay bạn muốn đọc gì?</h1>
        <form class="reader-hero-search" role="search" @submit.prevent="search">
          <i class="bi bi-search" aria-hidden="true"></i>
          <label for="hero-search" class="visually-hidden">Tìm sách</label>
          <input id="hero-search" v-model="keyword" type="search" class="form-control" placeholder="Tên sách, tác giả hoặc ISBN" autocomplete="off" />
          <button type="submit" class="btn btn-primary">Tìm sách</button>
        </form>
        <div v-if="categories.length" class="d-flex flex-wrap justify-content-center gap-2 mt-3">
          <router-link v-for="name in categories.slice(0, 6)" :key="name" :to="{ path: '/tra-cuu', query: { theLoai: name } }" class="hero-chip">{{ name }}</router-link>
        </div>
      </div>
    </section>

    <router-link v-if="quote" to="/trich-dan" class="card quote-card mb-4 text-decoration-none" aria-label="Trích dẫn hôm nay, xem thêm trích dẫn">
      <div class="card-body d-flex align-items-center gap-3">
        <i class="bi bi-quote fs-2 text-primary" aria-hidden="true"></i>
        <blockquote class="mb-0 flex-grow-1">
          <p class="quote-text mb-1">{{ quote.noiDung }}</p>
          <footer class="small text-muted">— {{ quote.tacGia || "Khuyết danh" }}</footer>
        </blockquote>
        <span class="small fw-semibold text-nowrap d-none d-sm-inline">Xem thêm <i class="bi bi-arrow-right" aria-hidden="true"></i></span>
      </div>
    </router-link>

    <LoadState :loading="loading" :error="error" @retry="load">
      <div class="row g-3 mb-4">
        <div v-for="c in cards" :key="c.label" class="col-6 col-xl-3">
          <router-link :to="c.to" class="stat-tile" :class="c.tone">
            <span class="stat-icon"><i class="bi" :class="c.icon" aria-hidden="true"></i></span>
            <span>
              <span class="d-block stat-label">{{ c.label }}</span>
              <span class="d-block stat-value">{{ c.value }}</span>
            </span>
          </router-link>
        </div>
      </div>

      <div class="card mb-4">
        <div class="card-body d-grid gap-4">
          <BookShelf v-if="newBooks.length" title="Sách mới về" icon="bi-stars" :books="newBooks" />
          <BookShelf v-if="favorite" :title="`Vì bạn hay đọc ${favorite.theLoai}`" icon="bi-bookmark-heart" :books="favorite.items"
            :more-to="{ path: '/tra-cuu', query: { theLoai: favorite.theLoai } }" />
          <BookShelf v-if="topRated.length" title="Được đánh giá cao" icon="bi-star" :books="topRated" />
        </div>
      </div>

      <div class="row g-3">
        <div class="col-lg-6">
          <div class="card h-100">
            <!-- flex-grow-0: tiêu đề không giãn ra khi thẻ bị kéo cao bằng các thẻ bên cạnh -->
            <div class="card-body flex-grow-0 d-flex flex-wrap align-items-center gap-2 pb-2">
              <h2 class="section-title me-auto"><i class="bi bi-alarm me-2" aria-hidden="true"></i>Sách đang mượn</h2>
              <router-link to="/phieu-cua-toi" class="fw-semibold text-decoration-none">Xem tất cả <i class="bi bi-arrow-right" aria-hidden="true"></i></router-link>
            </div>
            <ul v-if="dueList.length" class="list-unstyled mb-0 px-3 pb-3 d-grid gap-2">
              <li v-for="l in dueList" :key="l._id" class="due-item" :class="`due-${urgency(l)}`">
                <div class="due-cover"><BookCover :src="l.sachId?.anhBia" :title="l.sachId?.tenSach || ''" /></div>
                <div class="flex-grow-1 min-w-0">
                  <div class="d-flex align-items-start gap-2">
                    <span class="fw-semibold me-auto text-truncate">{{ l.sachId?.tenSach }}</span>
                    <span class="due-chip">{{ dueText(l) }}</span>
                  </div>
                  <div class="small text-muted">Nhận {{ formatDate(l.ngayNhan) }} · Hạn trả {{ formatDate(l.ngayHenTra) }}</div>
                  <div class="due-bar" role="progressbar" :aria-valuenow="elapsedPercent(l)" aria-valuemin="0" aria-valuemax="100"
                    :aria-label="`Đã dùng ${elapsedPercent(l)}% thời gian mượn`"><span :style="{ width: `${elapsedPercent(l)}%` }"></span></div>
                </div>
              </li>
              <li v-if="byDueDate.length > dueList.length" class="small text-muted text-center">
                và {{ byDueDate.length - dueList.length }} cuốn khác trong <router-link to="/phieu-cua-toi">Phiếu mượn</router-link>
              </li>
            </ul>
            <!-- Chưa mượn sách nào: lời mời mượn sách thay cho khoảng trống -->
            <div v-else class="card-body d-flex flex-column align-items-center justify-content-center text-center gap-2">
              <span class="due-empty-icon"><i class="bi bi-journal-check" aria-hidden="true"></i></span>
              <div class="fw-semibold">Bạn chưa mượn cuốn sách nào</div>
              <div class="small text-muted">Sách đang mượn và hạn trả sẽ hiện ở đây.</div>
              <router-link to="/tra-cuu" class="btn btn-sm btn-primary mt-1">Tìm sách để mượn</router-link>
            </div>
            <!-- mt-auto: luôn nằm ở đáy thẻ, lấp khoảng trống khi chỉ có ít sách đang mượn -->
            <div v-if="dueList.length" class="due-footer mt-auto">
              <div v-for="s in loanSummary" :key="s.label" class="due-stat">
                <i class="bi" :class="s.icon" aria-hidden="true"></i>
                <span><b>{{ s.value }}</b><span class="d-block small text-muted">{{ s.label }}</span></span>
              </div>
              <div class="small text-muted w-100">Mỗi sách được gia hạn một lần thêm 14 ngày khi chưa quá hạn. Trả trễ phạt 10.000 đ/ngày.</div>
            </div>
          </div>
        </div>
        <div class="col-md-6 col-lg-3">
          <div class="card h-100">
            <div class="card-body flex-grow-0 d-flex flex-wrap align-items-center gap-2 pb-2">
              <h2 class="section-title me-auto"><i class="bi bi-bell me-2" aria-hidden="true"></i>Thông báo</h2>
              <router-link to="/thong-bao" class="fw-semibold text-decoration-none" aria-label="Xem tất cả thông báo"><i class="bi bi-arrow-right" aria-hidden="true"></i></router-link>
            </div>
            <ul v-if="notices.length" class="list-group list-group-flush">
              <li v-for="n in notices" :key="n._id" class="list-group-item small" :class="{ 'notification-unread': !n.daDoc }">
                <div class="fw-semibold">{{ n.tieuDe }}</div>
                <div class="text-muted">{{ formatDate(n.createdAt) }}</div>
              </li>
            </ul>
            <div v-else class="card-body small text-muted">Chưa có thông báo.</div>
          </div>
        </div>
        <div class="col-md-6 col-lg-3">
          <div class="card h-100">
            <div class="card-body flex-grow-0 d-flex flex-wrap align-items-center gap-2 pb-2">
              <h2 class="section-title me-auto"><i class="bi bi-clock me-2" aria-hidden="true"></i>Giờ mở cửa</h2>
            </div>
            <ul class="list-group list-group-flush small">
              <li v-for="h in LIBRARY_INFO.hours" :key="h.days" class="list-group-item d-flex justify-content-between gap-2">
                <span>{{ h.days }}</span><span class="fw-semibold text-nowrap">{{ h.time }}</span>
              </li>
            </ul>
            <div class="card-body small">
              <div class="mb-1"><i class="bi bi-geo-alt me-1" aria-hidden="true"></i>{{ LIBRARY_INFO.address }}</div>
              <router-link to="/lien-he" class="fw-semibold text-decoration-none">Liên hệ với chúng tôi <i class="bi bi-arrow-right" aria-hidden="true"></i></router-link>
            </div>
          </div>
        </div>
      </div>
    </LoadState>
  </div>
</template>
