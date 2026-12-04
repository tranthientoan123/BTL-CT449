<script setup>
import { computed, onMounted, reactive, ref, watch } from "vue";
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
    <div class="d-flex flex-wrap align-items-center gap-2 mb-3">
      <h1 class="h3 mb-0 me-auto">Phiếu mượn của tôi</h1>
      <router-link to="/tra-cuu" class="btn btn-primary"><i class="bi bi-plus-lg me-1" aria-hidden="true"></i>Mượn thêm sách</router-link>
    </div>
    <div v-if="unpaid" class="alert alert-warning">
      <i class="bi bi-cash-coin me-1" aria-hidden="true"></i>Bạn còn <strong>{{ formatMoney(unpaid) }}</strong> tiền phạt chưa thanh toán. Vui lòng thanh toán tại quầy thư viện.
    </div>
    <div class="d-flex flex-wrap gap-2 mb-3 filter-scroll" role="group" aria-label="Lọc theo trạng thái">
      <button type="button" class="btn btn-sm" :class="!statusFilter ? 'btn-primary' : 'btn-outline-secondary'"
        :aria-pressed="!statusFilter" @click="statusFilter = ''">Tất cả ({{ loans.length }})</button>
      <button v-for="(s, key) in STATUS" :key="key" type="button" class="btn btn-sm"
        :class="statusFilter === key ? 'btn-primary' : 'btn-outline-secondary'" :aria-pressed="statusFilter === key"
        @click="statusFilter = key">{{ s.label }} ({{ counts[key] || 0 }})</button>
    </div>
    <LoadState :loading="loading" :error="loadError" :empty="!filtered.length"
      :empty-text="statusFilter ? 'Không có phiếu ở trạng thái này' : 'Bạn chưa mượn sách nào'" @retry="load">
      <div class="d-grid gap-3">
        <article v-for="l in pageItems" :key="l._id" class="card loan-card" :class="`loan-${loanStatus(l)}`">
          <div class="card-body d-flex gap-3">
            <!-- Điện thoại: bỏ ảnh bìa để thanh 4 bước đủ chỗ -->
            <div class="loan-cover d-none d-sm-block"><BookCover :src="l.sachId?.anhBia" :title="l.sachId?.tenSach || ''" /></div>
            <div class="flex-grow-1 min-w-0">
              <div class="d-flex flex-wrap align-items-start gap-2">
                <div class="me-auto min-w-0">
                  <h2 class="h6 fw-bold mb-0">{{ l.sachId?.tenSach || "Sách đã bị xóa" }}</h2>
                  <div class="small text-muted">
                    Phiếu {{ l.maPhieu || "—" }}
                    <template v-if="l.ngayHenTra"> · Hạn trả {{ formatDate(l.ngayHenTra) }}</template>
                    <template v-else-if="l.hanTraDuKien"> · Dự kiến trả {{ formatDate(l.hanTraDuKien) }}</template>
                    <template v-if="l.soLanGiaHan"> · Đã gia hạn {{ l.soLanGiaHan }} lần</template>
                  </div>
                </div>
                <StatusBadge :status="loanStatus(l)" />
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
                Tiền phạt {{ formatMoney(l.tongTienPhat) }} · {{ l.trangThaiPhat === "daThanhToan" ? "đã thanh toán" : "chưa thanh toán, vui lòng nộp tại quầy" }}
              </div>

              <div v-if="canRenew(l) || canCancel(l)" class="d-flex flex-wrap gap-2 mt-3">
                <button v-if="canRenew(l)" type="button" class="btn btn-sm btn-primary" :disabled="busy[l._id]" @click="renew(l)">
                  <span v-if="busy[l._id]" class="spinner-border spinner-border-sm me-1" aria-hidden="true"></span>
                  <i v-else class="bi bi-arrow-repeat me-1" aria-hidden="true"></i>Gia hạn thêm 14 ngày
                </button>
                <button v-if="canCancel(l)" type="button" class="btn btn-sm btn-outline-danger" @click="cancelling = l; cancelError = ''">
                  <i class="bi bi-x-lg me-1" aria-hidden="true"></i>Hủy yêu cầu
                </button>
              </div>
              <div v-if="rowError[l._id]" class="text-danger small mt-2" role="alert">{{ rowError[l._id] }}</div>
            </div>
          </div>
        </article>
      </div>
    </LoadState>
    <PaginationBar v-if="!loading && !loadError" v-model:page="page" :page-count="pageCount" :total="total" :from="from" :to="to" item-name="phiếu" />
    <p class="small text-muted mt-2">Mỗi sách được gia hạn một lần (thêm 14 ngày) khi chưa quá hạn và không có người khác đang chờ. Phạt trễ hạn 10.000 đ/ngày. Phiếu đã duyệt cần đến nhận trong 24 giờ, quá hạn phiếu tự hủy và bị phạt 5.000 đ.</p>

    <ConfirmDialog v-if="cancelling" title="Hủy yêu cầu mượn" danger confirm-label="Hủy yêu cầu" :busy="cancelBusy" :error="cancelError"
      :message="`Hủy yêu cầu mượn “${cancelling.sachId?.tenSach}”?`" @confirm="confirmCancel" @cancel="cancelling = null" />
  </div>
</template>
