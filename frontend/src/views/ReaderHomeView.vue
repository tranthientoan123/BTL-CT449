<script setup>
import { computed, onMounted, ref } from "vue";
import LoadState from "../components/LoadState.vue";
import BookCover from "../components/BookCover.vue";
import StatusBadge from "../components/StatusBadge.vue";
import { auth } from "../stores/auth";
import { muonSachService, sachService, thongBaoService, trichDanService } from "../services/resources";
import { errorMessage } from "../services/api";
import { formatDate, formatMoney, startOfDay } from "../utils/format";
import { availableCopies, loanStatus } from "../utils/loanStatus";
import { LIBRARY_INFO } from "../config/library";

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

// Số ngày còn lại đến hạn trả (âm là đã quá hạn).
const daysLeft = loan => Math.round((startOfDay(loan.ngayHenTra) - startOfDay()) / 86400000);
const onLoan = computed(() => loans.value.filter(l => ["dangMuon", "quaHan"].includes(loanStatus(l))));
const dueSoon = computed(() =>
  onLoan.value.filter(l => l.ngayHenTra && daysLeft(l) <= 3).sort((a, b) => new Date(a.ngayHenTra) - new Date(b.ngayHenTra))
);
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

// Sách mới nhất theo thời điểm thêm vào thư viện.
const newBooks = computed(() =>
  [...books.value].sort((a, b) => String(b.createdAt || b._id).localeCompare(String(a.createdAt || a._id))).slice(0, 6)
);
const categories = computed(() => {
  const counts = {};
  for (const b of books.value) if (b.theLoai) counts[b.theLoai] = (counts[b.theLoai] || 0) + 1;
  return Object.entries(counts).sort((a, b) => b[1] - a[1]);
});
</script>

<template>
  <div>
    <section class="home-hero card border-0 mb-4">
      <div class="card-body p-4 p-md-5">
        <div class="text-white-50 small mb-1">{{ LIBRARY_INFO.name }} · {{ LIBRARY_INFO.slogan }}</div>
        <h1 class="h3 text-white mb-2">{{ greeting }}, {{ auth.account?.ten || "bạn đọc" }}!</h1>
        <p class="text-white mb-4 opacity-75">Tìm sách, đặt mượn trực tuyến và theo dõi phiếu mượn của bạn tại đây.</p>
        <div class="d-flex flex-wrap gap-2">
          <router-link to="/tra-cuu" class="btn btn-primary"><i class="bi bi-search me-1" aria-hidden="true"></i>Tra cứu sách</router-link>
          <router-link to="/phieu-cua-toi" class="btn btn-outline-light"><i class="bi bi-journal-bookmark me-1" aria-hidden="true"></i>Phiếu mượn của tôi</router-link>
          <router-link to="/tu-sach" class="btn btn-outline-light"><i class="bi bi-heart me-1" aria-hidden="true"></i>Tủ sách của tôi</router-link>
          <router-link to="/lien-he" class="btn btn-outline-light"><i class="bi bi-chat-dots me-1" aria-hidden="true"></i>Liên hệ thư viện</router-link>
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

      <div class="row g-3">
        <div class="col-lg-8">
          <div class="card mb-3">
            <div class="card-body d-flex flex-wrap align-items-center gap-2 pb-2">
              <h2 class="section-title me-auto"><i class="bi bi-alarm me-2" aria-hidden="true"></i>Sắp đến hạn trả</h2>
              <router-link to="/phieu-cua-toi" class="fw-semibold text-decoration-none">Xem tất cả <i class="bi bi-arrow-right" aria-hidden="true"></i></router-link>
            </div>
            <ul v-if="dueSoon.length" class="list-group list-group-flush">
              <li v-for="l in dueSoon" :key="l._id" class="list-group-item d-flex flex-wrap align-items-center gap-2">
                <BookCover :src="l.sachId?.anhBia" :title="l.sachId?.tenSach || ''" size="xs" />
                <span class="fw-semibold me-auto">{{ l.sachId?.tenSach }}</span>
                <span class="small text-muted">Hạn trả {{ formatDate(l.ngayHenTra) }}</span>
                <span class="small fw-semibold" :class="daysLeft(l) < 0 ? 'text-danger' : 'text-warning-emphasis'">
                  {{ daysLeft(l) < 0 ? `Quá hạn ${-daysLeft(l)} ngày` : daysLeft(l) === 0 ? "Hết hạn hôm nay" : `Còn ${daysLeft(l)} ngày` }}
                </span>
                <StatusBadge :status="loanStatus(l)" />
              </li>
            </ul>
            <div v-else class="card-body text-muted small">Không có sách nào sắp đến hạn trả.</div>
          </div>

          <div class="card">
            <div class="card-body d-flex flex-wrap align-items-center gap-2 pb-2">
              <h2 class="section-title me-auto"><i class="bi bi-stars me-2" aria-hidden="true"></i>Sách mới</h2>
              <router-link to="/tra-cuu" class="fw-semibold text-decoration-none">Xem kho sách <i class="bi bi-arrow-right" aria-hidden="true"></i></router-link>
            </div>
            <div class="card-body">
              <div class="row g-3">
                <div v-for="b in newBooks" :key="b._id" class="col-6 col-md-4">
                  <router-link :to="{ path: '/tra-cuu', query: { q: b.tenSach } }" class="text-decoration-none text-body d-block">
                    <div class="home-book-cover mb-2">
                      <BookCover :src="b.anhBia" :title="b.tenSach" />
                    </div>
                    <div class="small fw-semibold">{{ b.tenSach }}</div>
                    <div class="small text-muted">{{ b.nguonGocTacGia || "—" }}</div>
                    <div class="small" :class="availableCopies(b) > 0 ? 'text-success' : 'text-danger'">
                      {{ availableCopies(b) > 0 ? `Còn ${availableCopies(b)} cuốn` : "Đã hết" }}
                    </div>
                  </router-link>
                </div>
              </div>
              <div v-if="categories.length" class="mt-3">
                <div class="small text-muted mb-2">Khám phá theo thể loại</div>
                <div class="d-flex flex-wrap gap-2">
                  <router-link v-for="[name, count] in categories" :key="name" :to="{ path: '/tra-cuu', query: { theLoai: name } }"
                    class="btn btn-sm btn-outline-primary">{{ name }} <span class="badge text-bg-light ms-1">{{ count }}</span></router-link>
                </div>
              </div>
            </div>
          </div>
        </div>

        <div class="col-lg-4">
          <div class="card mb-3">
            <div class="card-body d-flex flex-wrap align-items-center gap-2 pb-2">
              <h2 class="section-title me-auto"><i class="bi bi-bell me-2" aria-hidden="true"></i>Thông báo</h2>
              <router-link to="/thong-bao" class="fw-semibold text-decoration-none">Xem tất cả <i class="bi bi-arrow-right" aria-hidden="true"></i></router-link>
            </div>
            <ul v-if="notices.length" class="list-group list-group-flush">
              <li v-for="n in notices" :key="n._id" class="list-group-item small" :class="{ 'notification-unread': !n.daDoc }">
                <div class="fw-semibold">{{ n.tieuDe }}</div>
                <div class="text-muted">{{ formatDate(n.createdAt) }}</div>
              </li>
            </ul>
            <div v-else class="card-body small text-muted">Chưa có thông báo.</div>
          </div>
          <div class="card">
            <div class="card-body d-flex flex-wrap align-items-center gap-2 pb-2">
              <h2 class="section-title me-auto"><i class="bi bi-clock me-2" aria-hidden="true"></i>Giờ mở cửa</h2>
            </div>
            <ul class="list-group list-group-flush small">
              <li v-for="h in LIBRARY_INFO.hours" :key="h.days" class="list-group-item d-flex justify-content-between">
                <span>{{ h.days }}</span><span class="fw-semibold">{{ h.time }}</span>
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
