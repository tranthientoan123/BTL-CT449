<script setup>
import { computed, onBeforeUnmount, onMounted, ref } from "vue";
import LoadState from "../components/LoadState.vue";
import BookCover from "../components/BookCover.vue";
import StatusBadge from "../components/StatusBadge.vue";
import BarChart from "../components/BarChart.vue";
import GroupedBarChart from "../components/GroupedBarChart.vue";
import CategoryBars from "../components/CategoryBars.vue";
import PickupDialog from "../components/PickupDialog.vue";
import ReturnDialog from "../components/ReturnDialog.vue";
import { muonSachService, thongKeService } from "../services/resources";
import { errorMessage } from "../services/api";
import { notify } from "../stores/toast";
import { formatDate, formatMoney, fullName, startOfDay, toDateInput } from "../utils/format";
import { isBeforePickupDate, loanStatus } from "../utils/loanStatus";

const RECENT_COUNT = 6;
const stats = ref(null);
const loans = ref([]);
const loading = ref(true);
const error = ref("");

// Tải số liệu thống kê và danh sách phiếu mượn cho trang tổng quan.
async function load() {
  loading.value = true;
  error.value = "";
  try {
    const [s, l] = await Promise.all([thongKeService.get(), muonSachService.list()]);
    stats.value = s;
    loans.value = l;
  } catch (e) {
    error.value = errorMessage(e);
  } finally {
    loading.value = false;
  }
}
onMounted(load);

const today = computed(() => {
  const text = new Date().toLocaleDateString("vi-VN", { weekday: "long", day: "numeric", month: "long", year: "numeric" });
  return text.charAt(0).toUpperCase() + text.slice(1);
});

const tiles = computed(() => stats.value ? [
  { label: "Tổng đầu sách", value: stats.value.tongQuan.tongDauSach, icon: "bi-book-half", tone: "tone-cyan", to: "/sach" },
  { label: "Đang mượn", value: stats.value.muonTra.dangMuon, icon: "bi-journal-bookmark-fill", tone: "tone-purple", to: { path: "/phieu-muon", query: { trangThai: "dangMuon" } } },
  { label: "Chờ nhận", value: stats.value.muonTra.choNhanSach, icon: "bi-clock-fill", tone: "tone-lime", to: { path: "/phieu-muon", query: { trangThai: "choNhanSach" } } },
  { label: "Quá hạn", value: stats.value.muonTra.quaHan, icon: "bi-exclamation-triangle-fill", tone: "tone-red", to: { path: "/phieu-muon", query: { trangThai: "quaHan" } } }
] : []);

const todos = computed(() => stats.value ? [
  { label: "Chờ duyệt", value: stats.value.muonTra.choDuyet, icon: "bi-file-earmark-text-fill", tone: "purple", status: "choDuyet" },
  { label: "Chờ nhận", value: stats.value.muonTra.choNhanSach, icon: "bi-clock-fill", tone: "lime", status: "choNhanSach" },
  { label: "Quá hạn", value: stats.value.muonTra.quaHan, icon: "bi-exclamation-triangle-fill", tone: "red", status: "quaHan" },
  { label: "Quá hạn nhận sách", value: stats.value.muonTra.quaHanNhan ?? 0, icon: "bi-hourglass-bottom", tone: "amber", status: "quaHanNhan" }
] : []);

// Lượt mượn theo ngày giao sách (ngayNhan) trong 7 hoặc 30 ngày gần nhất.
const range = ref(7);
const chartItems = computed(() => {
  const counts = new Map();
  for (const loan of loans.value) {
    if (loan.ngayNhan) {
      const key = toDateInput(loan.ngayNhan);
      counts.set(key, (counts.get(key) || 0) + 1);
    }
  }
  const days = [];
  const base = startOfDay();
  for (let offset = range.value - 1; offset >= 0; offset--) {
    const date = new Date(base);
    date.setDate(date.getDate() - offset);
    const weekday = date.getDay();
    days.push({
      label: range.value === 7 ? (weekday === 0 ? "CN" : `T${weekday + 1}`) : String(date.getDate()),
      title: date.toLocaleDateString("vi-VN"),
      value: counts.get(toDateInput(date)) || 0
    });
  }
  return days;
});
const chartTotal = computed(() => chartItems.value.reduce((sum, item) => sum + item.value, 0));

// Xu hướng 6 tháng gần nhất: lượt mượn (giao sách) và lượt trả theo tháng.
const MONTH_SERIES = [
  { key: "luotMuon", label: "Lượt mượn", tone: "cyan" },
  { key: "luotTra", label: "Lượt trả", tone: "purple" }
];
const monthItems = computed(() => (stats.value?.theoThang || []).map(m => {
  const [year, month] = m.thang.split("-");
  return {
    label: `T${Number(month)}/${year.slice(2)}`,
    title: `Tháng ${Number(month)}/${year}`,
    values: { luotMuon: m.luotMuon, luotTra: m.luotTra }
  };
}));

// Thể loại được mượn nhiều nhất: 7 thể loại đầu, phần còn lại gộp thành một dòng để biểu đồ không quá dài.
const TOP_CATEGORIES = 7;
const categoryItems = computed(() => {
  const rows = stats.value?.theoTheLoai || [];
  const items = rows.slice(0, TOP_CATEGORIES).map(r => ({ label: r.theLoai, value: r.luotMuon, note: `${r.soDauSach} đầu sách` }));
  const rest = rows.slice(TOP_CATEGORIES);
  if (rest.length) {
    items.push({
      label: `${rest.length} thể loại khác`,
      value: rest.reduce((sum, r) => sum + r.luotMuon, 0),
      note: `${rest.reduce((sum, r) => sum + r.soDauSach, 0)} đầu sách`
    });
  }
  return items;
});

const topBooks = computed(() => (stats.value?.topSach || []).slice(0, 5));
const activity = computed(() => stats.value?.hoatDongGanDay || { docGiaMoi: [], muonGanDay: [], traGanDay: [] });
// Thời điểm ngắn gọn cho độc giả mới: giờ:phút ngày/tháng (ngày giao/trả sách chỉ lưu ngày nên hiện ngày).
const shortTime = value => new Date(value).toLocaleString("vi-VN", { hour: "2-digit", minute: "2-digit", day: "2-digit", month: "2-digit" });

// Phiếu gần đây (backend đã sắp mới nhất trước) và thao tác nhanh.
const recent = computed(() => loans.value.slice(0, RECENT_COUNT));
const busy = ref({});
const rowError = ref({});
const pickupLoan = ref(null);
const returnLoan = ref(null);
const menuFor = ref(null);

// Báo thành công rồi tải lại số liệu sau mỗi thao tác trên phiếu.
async function refreshAfterAction(message) {
  notify(message);
  await load();
}
// Duyệt nhanh một yêu cầu mượn ngay trên trang tổng quan.
async function approve(loan) {
  busy.value = { ...busy.value, [loan._id]: true };
  rowError.value = { ...rowError.value, [loan._id]: "" };
  try {
    await muonSachService.approve(loan._id);
    await refreshAfterAction("Đã duyệt yêu cầu mượn");
  } catch (e) {
    rowError.value = { ...rowError.value, [loan._id]: errorMessage(e) };
  } finally {
    busy.value = { ...busy.value, [loan._id]: false };
  }
}
// Đã giao sách xong: đóng hộp thoại và cập nhật số liệu.
async function onPickupDone() {
  pickupLoan.value = null;
  await refreshAfterAction("Đã xác nhận giao sách");
}
// Đã nhận trả sách: đóng hộp thoại, báo tiền phạt (nếu có) và cập nhật số liệu.
async function onReturnDone(updated) {
  returnLoan.value = null;
  await refreshAfterAction(updated?.tongTienPhat > 0 ? `Đã nhận trả sách. Tiền phạt: ${formatMoney(updated.tongTienPhat)}` : "Đã nhận trả sách");
}

// Bấm ra ngoài menu thao tác của dòng thì đóng menu.
function closeMenu(event) {
  if (!event.target.closest?.(".row-menu")) menuFor.value = null;
}
onMounted(() => document.addEventListener("click", closeMenu));
onBeforeUnmount(() => document.removeEventListener("click", closeMenu));
</script>

<template>
  <div>
    <div class="d-flex flex-wrap align-items-start gap-3 mb-4">
      <div class="me-auto">
        <h1 class="page-title">Tổng quan</h1>
        <div class="page-subtitle">{{ today }}</div>
      </div>
      <router-link to="/phieu-muon?lap=1" class="btn btn-primary btn-lg px-4">
        <i class="bi bi-plus-lg me-2" aria-hidden="true"></i>Lập phiếu mượn
      </router-link>
    </div>

    <LoadState :loading="loading" :error="error" @retry="load">
      <div class="row g-3 mb-4">
        <div v-for="t in tiles" :key="t.label" class="col-6 col-xl-3">
          <router-link :to="t.to" class="stat-tile" :class="t.tone">
            <span class="stat-icon"><i class="bi" :class="t.icon" aria-hidden="true"></i></span>
            <span>
              <span class="d-block stat-label">{{ t.label }}</span>
              <span class="d-block stat-value">{{ t.value.toLocaleString("vi-VN") }}</span>
            </span>
          </router-link>
        </div>
      </div>

      <div class="row g-3 mb-4">
        <div class="col-xl-8">
          <section class="card h-100">
            <div class="card-body">
              <div class="d-flex flex-wrap align-items-center gap-2 mb-2">
                <h2 class="section-title me-auto">Lượt mượn {{ range === 7 ? "trong tuần" : "trong tháng" }}</h2>
                <span class="small text-muted me-2">Tổng: {{ chartTotal }} lượt</span>
                <select v-model.number="range" class="form-select w-auto" aria-label="Khoảng thời gian">
                  <option :value="7">7 ngày qua</option>
                  <option :value="30">30 ngày qua</option>
                </select>
              </div>
              <div class="chart-scroll"><BarChart :items="chartItems" :aria-label="`Số lượt mượn mỗi ngày trong ${range} ngày qua`" /></div>
            </div>
          </section>
        </div>
        <div class="col-xl-4">
          <section class="card h-100">
            <div class="card-body">
              <h2 class="section-title mb-2">Cần xử lý</h2>
              <router-link v-for="item in todos" :key="item.label" :to="{ path: '/phieu-muon', query: { trangThai: item.status } }" class="todo-item">
                <span class="todo-icon" :class="`icon-${item.tone}`"><i class="bi" :class="item.icon" aria-hidden="true"></i></span>
                <span>
                  <span class="d-block todo-label">{{ item.label }}</span>
                  <span class="d-block todo-count" :class="`text-${item.tone}`">{{ item.value }}</span>
                </span>
                <i class="bi bi-chevron-right" aria-hidden="true"></i>
              </router-link>
            </div>
          </section>
        </div>
      </div>

      <div class="row g-3 mb-4">
        <div class="col-xl-7">
          <section class="card h-100">
            <div class="card-body">
              <h2 class="section-title mb-2">Xu hướng mượn trả 6 tháng</h2>
              <GroupedBarChart :series="MONTH_SERIES" :items="monthItems" aria-label="Số lượt mượn và lượt trả mỗi tháng trong 6 tháng gần nhất" />
            </div>
          </section>
        </div>
        <div class="col-xl-5">
          <section class="card h-100">
            <div class="card-body">
              <h2 class="section-title mb-1">Thể loại được mượn nhiều</h2>
              <p class="small text-muted mb-3">Số lượt mượn theo thể loại sách</p>
              <LoadState :empty="!categoryItems.length" empty-text="Chưa có dữ liệu thể loại">
                <CategoryBars :items="categoryItems" unit="lượt mượn" aria-label="Số lượt mượn theo thể loại sách" />
              </LoadState>
            </div>
          </section>
        </div>
      </div>

      <div class="row g-3 mb-4">
        <div class="col-xl-4">
          <section class="card h-100">
            <div class="card-body">
              <h2 class="section-title mb-2">Sách được mượn nhiều nhất</h2>
              <LoadState :empty="!topBooks.length" empty-text="Chưa có lượt mượn nào">
                <ol class="rank-list">
                  <li v-for="(b, i) in topBooks" :key="b.sachId">
                    <span class="rank-no">{{ i + 1 }}</span>
                    <BookCover :src="b.anhBia" :title="b.tenSach || ''" size="xs" />
                    <span class="min-w-0 flex-grow-1">
                      <span class="d-block fw-semibold text-truncate">{{ b.tenSach || "Sách đã xóa" }}</span>
                      <span class="d-block small text-muted">{{ b.maSach }}</span>
                    </span>
                    <span class="text-nowrap fw-semibold">{{ b.luotMuon }} lượt</span>
                  </li>
                </ol>
              </LoadState>
            </div>
          </section>
        </div>
        <div class="col-xl-8">
          <section class="card h-100">
            <div class="card-body">
              <h2 class="section-title mb-2">Hoạt động gần đây</h2>
              <div class="row g-3">
                <div class="col-md-4">
                  <div class="activity-title"><i class="bi bi-person-plus me-1" aria-hidden="true"></i>Độc giả mới</div>
                  <ul class="activity-list">
                    <li v-for="d in activity.docGiaMoi" :key="d._id">
                      <span class="min-w-0">
                        <span class="d-block fw-semibold text-truncate">{{ fullName(d) }}</span>
                        <span class="d-block small text-muted">{{ d.maDocGia }} · {{ shortTime(d.ngayTao) }}</span>
                      </span>
                    </li>
                    <li v-if="!activity.docGiaMoi.length" class="small text-muted">Chưa có</li>
                  </ul>
                </div>
                <div v-for="col in [{ key: 'muonGanDay', title: 'Giao sách gần đây', icon: 'bi-box-arrow-up-right' }, { key: 'traGanDay', title: 'Trả sách gần đây', icon: 'bi-box-arrow-in-down-left' }]"
                  :key="col.key" class="col-md-4">
                  <div class="activity-title"><i class="bi me-1" :class="col.icon" aria-hidden="true"></i>{{ col.title }}</div>
                  <ul class="activity-list">
                    <li v-for="a in activity[col.key]" :key="a._id">
                      <BookCover :src="a.sach?.anhBia" :title="a.sach?.tenSach || ''" size="xs" />
                      <span class="min-w-0">
                        <span class="d-block fw-semibold text-truncate">{{ fullName(a.docGia) }}</span>
                        <span class="d-block small text-muted text-truncate">{{ a.sach?.tenSach || "—" }}</span>
                        <span class="d-block small text-muted">{{ formatDate(a.ngay) }}</span>
                      </span>
                    </li>
                    <li v-if="!activity[col.key].length" class="small text-muted">Chưa có</li>
                  </ul>
                </div>
              </div>
            </div>
          </section>
        </div>
      </div>

      <section class="card">
        <div class="card-body d-flex flex-wrap align-items-center gap-2 pb-2">
          <h2 class="section-title me-auto">Phiếu mượn gần đây</h2>
          <router-link to="/phieu-muon" class="fw-semibold text-decoration-none">Xem tất cả <i class="bi bi-arrow-right" aria-hidden="true"></i></router-link>
        </div>
        <LoadState :empty="!recent.length" empty-text="Chưa có phiếu mượn nào">
          <div class="table-responsive">
            <table class="table text-nowrap">
              <thead>
                <tr>
                  <th scope="col">Mã phiếu</th><th scope="col">Độc giả</th><th scope="col">Tên sách</th>
                  <th scope="col">Hẹn nhận</th><th scope="col">Trạng thái</th><th scope="col">Thao tác</th><th scope="col"><span class="visually-hidden">Thêm</span></th>
                </tr>
              </thead>
              <tbody>
                <tr v-for="l in recent" :key="l._id">
                  <td class="loan-code">{{ l.maPhieu || "—" }}</td>
                  <td>{{ fullName(l.docGiaId) }}</td>
                  <td>
                    <div class="book-title-cell">
                      <BookCover :src="l.sachId?.anhBia" :title="l.sachId?.tenSach || ''" size="xs" />
                      <span class="text-truncate">{{ l.sachId?.tenSach || "—" }}</span>
                    </div>
                  </td>
                  <td class="text-nowrap">{{ formatDate(l.ngayMuon) }}</td>
                  <td><StatusBadge :status="loanStatus(l)" /></td>
                  <td>
                    <button v-if="loanStatus(l) === 'choDuyet'" type="button" class="btn btn-sm btn-outline-primary btn-action"
                      :disabled="busy[l._id]" @click="approve(l)">Duyệt</button>
                    <button v-else-if="loanStatus(l) === 'choNhanSach'" type="button" class="btn btn-sm btn-soft-primary btn-action"
                      :disabled="isBeforePickupDate(l)" :title="isBeforePickupDate(l) ? `Chưa đến ngày hẹn nhận (${formatDate(l.ngayMuon)})` : ''"
                      @click="pickupLoan = l">Xác nhận</button>
                    <button v-else-if="['dangMuon', 'quaHan'].includes(loanStatus(l))" type="button" class="btn btn-sm btn-outline-blue btn-action"
                      @click="returnLoan = l">Trả sách</button>
                    <span v-else class="text-muted small">—</span>
                    <div v-if="rowError[l._id]" class="text-danger small mt-1" role="alert">{{ rowError[l._id] }}</div>
                  </td>
                  <td class="text-end row-menu position-relative">
                    <button type="button" class="btn btn-sm btn-link text-body" :aria-expanded="menuFor === l._id"
                      :aria-label="`Thao tác khác với phiếu ${l.maPhieu || ''}`" @click="menuFor = menuFor === l._id ? null : l._id">
                      <i class="bi bi-three-dots-vertical" aria-hidden="true"></i>
                    </button>
                    <ul v-if="menuFor === l._id" class="dropdown-menu dropdown-menu-end show" style="right: 0; left: auto; top: 100%">
                      <li><router-link class="dropdown-item" :to="{ path: '/phieu-muon', query: { q: l.maPhieu || l.sachId?.tenSach } }">Mở trong Phiếu mượn</router-link></li>
                      <li><router-link class="dropdown-item" :to="{ path: '/doc-gia', query: { q: l.docGiaId?.maDocGia } }">Xem độc giả</router-link></li>
                    </ul>
                  </td>
                </tr>
              </tbody>
            </table>
          </div>
        </LoadState>
      </section>
    </LoadState>

    <PickupDialog v-if="pickupLoan" :loan="pickupLoan" @close="pickupLoan = null" @done="onPickupDone" />
    <ReturnDialog v-if="returnLoan" :loan="returnLoan" @close="returnLoan = null" @done="onReturnDone" />
  </div>
</template>
