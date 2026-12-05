<script setup>
import FilterChips from "../components/FilterChips.vue";
import { computed, onMounted, reactive, ref, watch } from "vue";
import PageHeader from "../components/PageHeader.vue";
import LoadState from "../components/LoadState.vue";
import PaginationBar from "../components/PaginationBar.vue";
import BookCover from "../components/BookCover.vue";
import StatusBadge from "../components/StatusBadge.vue";
import ConfirmDialog from "../components/ConfirmDialog.vue";
import LoanSteps from "../components/LoanSteps.vue";
import { muonSachService } from "../services/resources";
import { errorMessage } from "../services/api";
import { notify } from "../stores/toast";
import { formatDate, formatDateTime, formatMoney, startOfDay } from "../utils/format";
import { usePagination } from "../utils/usePagination";
import { STATUS, loanStatus } from "../utils/loanStatus";
import { FINE_GRACE_DAYS } from "../config/library";

// Phiếu mượn của tôi (độc giả): thẻ phiếu có các bước mượn trả, lọc theo trạng thái, gia hạn, hủy yêu cầu.
const loans = ref([]);
const loading = ref(true);
const loadError = ref("");
const statusFilter = ref("");

// Tải các phiếu mượn của độc giả.
async function load() {
  loading.value = true;
  loadError.value = "";
  try {
    loans.value = await muonSachService.list();
  } catch (e) {
    loadError.value = errorMessage(e);
  } finally {
    loading.value = false;
  }
}
onMounted(load);

const counts = computed(() => {
  const c = {};
  for (const l of loans.value) c[loanStatus(l)] = (c[loanStatus(l)] || 0) + 1;
  return c;
});
const filtered = computed(() => loans.value.filter(l => !statusFilter.value || loanStatus(l) === statusFilter.value));
// Phân trang 10 mục mỗi trang; đổi bộ lọc hoặc từ khóa thì quay về trang 1.
const { page, pageCount, pageItems, total, from, to, resetPage } = usePagination(filtered, 10);
watch(statusFilter, resetPage);
const unpaid = computed(() => loans.value
  .filter(l => l.trangThaiPhat === "chuaThanhToan")
  .reduce((sum, l) => sum + (l.tongTienPhat || 0), 0));
// Hạn nộp phạt gần nhất (quá hạn chưa nộp thì tài khoản bị khóa).
const nearestFineDeadline = computed(() => loans.value
  .map(l => l.hanNopPhat).filter(Boolean)
  .sort((a, b) => new Date(a) - new Date(b))[0] || null);

// Số ngày còn lại đến hạn trả (âm là đã quá hạn).
const daysLeft = l => Math.round((startOfDay(l.ngayHenTra) - startOfDay()) / 86400000);

// Được gia hạn khi sách đang mượn (chưa quá hạn) và chưa gia hạn lần nào.
const canRenew = l => loanStatus(l) === "dangMuon" && !(l.soLanGiaHan > 0);
// Được hủy khi yêu cầu chưa nhận sách.
const canCancel = l => ["choDuyet", "choNhanSach"].includes(loanStatus(l));

const busy = reactive({});
const rowError = reactive({});
// Gia hạn một phiếu và cập nhật dòng đó bằng dữ liệu mới.
async function renew(l) {
  busy[l._id] = true;
  rowError[l._id] = "";
  try {
    const updated = await muonSachService.renew(l._id);
    notify(`Đã gia hạn. Hạn trả mới: ${formatDate(updated.ngayHenTra)}`);
    await load();
  } catch (e) {
    rowError[l._id] = errorMessage(e);
  } finally {
    busy[l._id] = false;
  }
}

const cancelling = ref(null);
const cancelBusy = ref(false);
const cancelError = ref("");
// Hủy yêu cầu mượn sau khi xác nhận.
async function confirmCancel() {
  cancelBusy.value = true;
  cancelError.value = "";
  try {
    await muonSachService.remove(cancelling.value._id);
    notify("Đã hủy yêu cầu mượn");
    cancelling.value = null;
    await load();
  } catch (e) {
    cancelError.value = errorMessage(e);
  } finally {
    cancelBusy.value = false;
  }
}
</script>

<template>
  <div>
    <PageHeader title="Phiếu mượn của tôi" subtitle="Theo dõi từng phiếu qua 4 bước: gửi yêu cầu, duyệt, nhận sách và trả sách."
      action-label="Mượn thêm sách" action-to="/tra-cuu" />
    <div v-if="unpaid" class="alert alert-warning">
      <i class="bi bi-cash-coin me-1" aria-hidden="true"></i>Bạn còn <strong>{{ formatMoney(unpaid) }}</strong> tiền phạt chưa thanh toán. Vui lòng thanh toán tại quầy thư viện<template v-if="nearestFineDeadline"> trước hết ngày <strong>{{ formatDate(nearestFineDeadline) }}</strong></template>;
      quá {{ FINE_GRACE_DAYS }} ngày chưa nộp, tài khoản sẽ bị khóa đến khi nộp đủ.
    </div>
    <FilterChips v-model="statusFilter" :total="loans.length"
      :options="Object.entries(STATUS).map(([value, s]) => ({ value, label: s.label, count: counts[value] }))" />
    <LoadState empty-icon="bi-journal-bookmark" :loading="loading" :error="loadError" :empty="!filtered.length"
      :empty-text="statusFilter ? 'Không có phiếu ở trạng thái này' : 'Bạn chưa mượn sách nào'" @retry="load">
      <template #empty-action>
        <router-link v-if="!statusFilter" to="/tra-cuu" class="btn btn-sm btn-primary">Tìm sách để mượn</router-link>
      </template>
      <!-- Cùng cấu trúc thẻ với trang Phiếu mượn của thủ thư (lớp loan-tile): đầu thẻ mã phiếu + trạng thái,
           thân thẻ ảnh bìa + tên sách + thông tin, thanh 4 bước, nhắc việc, chân thẻ là các nút thao tác -->
      <div class="row g-3">
        <div v-for="l in pageItems" :key="l._id" class="col-12 col-lg-6">
        <article class="card loan-card loan-tile h-100" :class="`loan-${loanStatus(l)}`">
          <div class="card-body d-flex flex-column">
            <div class="d-flex align-items-center gap-2 mb-3">
              <span class="loan-code me-auto"><i class="bi bi-receipt me-1 text-muted" aria-hidden="true"></i>{{ l.maPhieu || "—" }}</span>
              <StatusBadge :status="loanStatus(l)" />
            </div>
            <div class="d-flex gap-3">
              <div class="loan-tile-cover"><BookCover :src="l.sachId?.anhBia" :title="l.sachId?.tenSach || ''" /></div>
              <div class="min-w-0 flex-grow-1">
                <h2 class="loan-tile-title" :title="l.sachId?.tenSach">{{ l.sachId?.tenSach || "Sách đã bị xóa" }}</h2>
                <div class="small text-muted mb-2">{{ l.sachId?.maSach }}</div>
                <div class="loan-tile-meta"><i class="bi bi-calendar-event" aria-hidden="true"></i>
                  <span v-if="l.ngayHenTra">Hạn trả {{ formatDate(l.ngayHenTra) }}</span>
                  <span v-else-if="l.hanTraDuKien" class="text-muted">Dự kiến trả {{ formatDate(l.hanTraDuKien) }}</span>
                  <span v-else class="text-muted">Chưa có hạn trả</span>
                </div>
                <div v-if="l.soLanGiaHan" class="loan-tile-meta"><i class="bi bi-arrow-repeat" aria-hidden="true"></i>Đã gia hạn {{ l.soLanGiaHan }} lần</div>
              </div>
            </div>

            <LoanSteps :loan="l" class="mt-3" />

              <!-- Nhắc việc cần làm theo trạng thái phiếu -->
              <div v-if="loanStatus(l) === 'choNhanSach' && l.hanGiuCho" class="loan-alert alert-warning">
                <i class="bi bi-hourglass-split" aria-hidden="true"></i>
                Đến quầy nhận sách từ {{ formatDate(l.ngayMuon) }}, chậm nhất trước {{ formatDateTime(l.hanGiuCho) }}. Quá giờ phiếu tự hủy và bị phạt 5.000 đ.
              </div>
              <div v-else-if="loanStatus(l) === 'quaHan'" class="loan-alert alert-danger">
                <i class="bi bi-exclamation-triangle" aria-hidden="true"></i>
                Đã quá hạn {{ -daysLeft(l) }} ngày, mỗi ngày trễ phạt 10.000 đ. Vui lòng trả sách sớm.
              </div>
              <div v-else-if="loanStatus(l) === 'dangMuon' && daysLeft(l) <= 3" class="loan-alert alert-warning">
                <i class="bi bi-alarm" aria-hidden="true"></i>
                {{ daysLeft(l) === 0 ? "Hết hạn trả hôm nay." : `Còn ${daysLeft(l)} ngày đến hạn trả.` }}
              </div>
              <div v-if="l.lyDoTuChoi" class="loan-alert alert-danger">
                <i class="bi bi-x-circle" aria-hidden="true"></i>Lý do từ chối: {{ l.lyDoTuChoi }}
              </div>
              <div v-if="l.tongTienPhat" class="loan-alert" :class="l.trangThaiPhat === 'daThanhToan' ? 'alert-success' : 'alert-danger'">
                <i class="bi bi-cash-coin" aria-hidden="true"></i>
                Tiền phạt {{ formatMoney(l.tongTienPhat) }} · {{ l.trangThaiPhat === "daThanhToan" ? "đã thanh toán" : "chưa thanh toán, vui lòng nộp tại quầy" }}<template v-if="l.hanNopPhat"> (hạn nộp: hết ngày {{ formatDate(l.hanNopPhat) }})</template>
              </div>

            <div v-if="canRenew(l) || canCancel(l)" class="loan-tile-actions mt-auto">
              <button v-if="canRenew(l)" type="button" class="btn btn-sm btn-primary" :disabled="busy[l._id]" @click="renew(l)">
                <span v-if="busy[l._id]" class="spinner-border spinner-border-sm me-1" aria-hidden="true"></span>
                <i v-else class="bi bi-arrow-repeat me-1" aria-hidden="true"></i>Gia hạn thêm 14 ngày
              </button>
              <button v-if="canCancel(l)" type="button" class="btn btn-sm btn-outline-danger" @click="cancelling = l; cancelError = ''">
                <i class="bi bi-x-lg me-1" aria-hidden="true"></i>Hủy yêu cầu
              </button>
            </div>
            <div v-if="rowError[l._id]" class="inline-error text-danger mt-2" role="alert">{{ rowError[l._id] }}</div>
          </div>
        </article>
        </div>
      </div>
    </LoadState>
    <PaginationBar v-if="!loading && !loadError" v-model:page="page" :page-count="pageCount" :total="total" :from="from" :to="to" item-name="phiếu" />
    <p class="small text-muted mt-2">Mỗi sách được gia hạn một lần (thêm 14 ngày) khi chưa quá hạn và không có người khác đang chờ. Phạt trễ hạn 10.000 đ/ngày. Phiếu đã duyệt cần đến nhận trong 24 giờ, quá hạn phiếu tự hủy và bị phạt 5.000 đ.</p>

    <ConfirmDialog v-if="cancelling" title="Hủy yêu cầu mượn" danger confirm-label="Hủy yêu cầu" :busy="cancelBusy" :error="cancelError"
      :message="`Hủy yêu cầu mượn “${cancelling.sachId?.tenSach}”?`" @confirm="confirmCancel" @cancel="cancelling = null" />
  </div>
</template>
