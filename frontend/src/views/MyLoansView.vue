<script setup>
import { computed, onMounted, reactive, ref, watch } from "vue";
import LoadState from "../components/LoadState.vue";
import PaginationBar from "../components/PaginationBar.vue";
import BookCover from "../components/BookCover.vue";
import StatusBadge from "../components/StatusBadge.vue";
import ConfirmDialog from "../components/ConfirmDialog.vue";
import { muonSachService } from "../services/resources";
import { errorMessage } from "../services/api";
import { notify } from "../stores/toast";
import { formatDate, formatMoney } from "../utils/format";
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
    <div class="d-flex flex-wrap gap-2 mb-3" role="group" aria-label="Lọc theo trạng thái">
      <button type="button" class="btn btn-sm" :class="!statusFilter ? 'btn-primary' : 'btn-outline-secondary'"
        :aria-pressed="!statusFilter" @click="statusFilter = ''">Tất cả ({{ loans.length }})</button>
      <button v-for="(s, key) in STATUS" :key="key" type="button" class="btn btn-sm"
        :class="statusFilter === key ? 'btn-primary' : 'btn-outline-secondary'" :aria-pressed="statusFilter === key"
        @click="statusFilter = key">{{ s.label }} ({{ counts[key] || 0 }})</button>
    </div>
    <div class="card">
      <LoadState :loading="loading" :error="loadError" :empty="!filtered.length"
        :empty-text="statusFilter ? 'Không có phiếu ở trạng thái này' : 'Bạn chưa mượn sách nào'" @retry="load">
        <div class="table-responsive">
          <table class="table table-hover mb-0">
            <thead>
              <tr>
                <th scope="col">Sách</th><th scope="col">Hẹn nhận</th><th scope="col">Hạn trả</th>
                <th scope="col">Ngày trả</th><th scope="col">Trạng thái</th><th scope="col">Tiền phạt</th>
                <th scope="col" class="text-end">Thao tác</th>
              </tr>
            </thead>
            <tbody>
              <tr v-for="l in pageItems" :key="l._id">
                <td>
                  <div class="book-title-cell align-items-start">
                    <BookCover :src="l.sachId?.anhBia" :title="l.sachId?.tenSach || ''" size="sm" />
                    <div class="min-w-0">
                      <div class="fw-semibold">{{ l.sachId?.tenSach || "Sách đã bị xóa" }}</div>
                      <div v-if="l.lyDoTuChoi" class="small text-danger">Lý do từ chối: {{ l.lyDoTuChoi }}</div>
                      <div v-if="l.soLanGiaHan" class="small text-muted">Đã gia hạn {{ l.soLanGiaHan }} lần</div>
                    </div>
                  </div>
                </td>
                <td class="text-nowrap">{{ formatDate(l.ngayMuon) }}</td>
                <td class="text-nowrap"><template v-if="l.ngayHenTra">{{ formatDate(l.ngayHenTra) }}</template><span v-else-if="l.hanTraDuKien" class="text-muted" title="Hạn trả độc giả dự kiến, chốt khi giao sách">Dự kiến {{ formatDate(l.hanTraDuKien) }}</span><template v-else>—</template></td>
                <td class="text-nowrap">{{ formatDate(l.ngayTra) }}</td>
                <td><StatusBadge :status="loanStatus(l)" /></td>
                <td class="text-nowrap">
                  <template v-if="l.tongTienPhat">
                    {{ formatMoney(l.tongTienPhat) }}
                    <div class="small" :class="l.trangThaiPhat === 'daThanhToan' ? 'text-success' : 'text-danger'">
                      {{ l.trangThaiPhat === "daThanhToan" ? "Đã thanh toán" : "Chưa thanh toán" }}
                    </div>
                  </template>
                  <span v-else class="text-muted">—</span>
                </td>
                <td class="text-end text-nowrap">
                  <button v-if="canRenew(l)" type="button" class="btn btn-sm btn-outline-primary me-1" :disabled="busy[l._id]" @click="renew(l)">
                    <span v-if="busy[l._id]" class="spinner-border spinner-border-sm me-1" aria-hidden="true"></span>Gia hạn
                  </button>
                  <button v-if="canCancel(l)" type="button" class="btn btn-sm btn-outline-danger" @click="cancelling = l; cancelError = ''">Hủy yêu cầu</button>
                  <div v-if="rowError[l._id]" class="text-danger small text-wrap mt-1" role="alert">{{ rowError[l._id] }}</div>
                </td>
              </tr>
            </tbody>
          </table>
        </div>
      </LoadState>
    </div>
    <PaginationBar v-if="!loading && !loadError" v-model:page="page" :page-count="pageCount" :total="total" :from="from" :to="to" item-name="phiếu" />
    <p class="small text-muted mt-2">Mỗi sách được gia hạn một lần (thêm 14 ngày) khi chưa quá hạn và không có người khác đang chờ. Phạt trễ hạn 10.000 đ/ngày. Phiếu đã duyệt cần đến nhận trong 24 giờ, quá hạn phiếu tự hủy và bị phạt 5.000 đ.</p>

    <ConfirmDialog v-if="cancelling" title="Hủy yêu cầu mượn" danger confirm-label="Hủy yêu cầu" :busy="cancelBusy" :error="cancelError"
      :message="`Hủy yêu cầu mượn “${cancelling.sachId?.tenSach}”?`" @confirm="confirmCancel" @cancel="cancelling = null" />
  </div>
</template>
