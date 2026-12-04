<script setup>
import { computed, onMounted, reactive, ref, watch } from "vue";
import { useRoute, useRouter } from "vue-router";
import PageHeader from "../components/PageHeader.vue";
import LoadState from "../components/LoadState.vue";
import PaginationBar from "../components/PaginationBar.vue";
import StatusBadge from "../components/StatusBadge.vue";
import BaseModal from "../components/BaseModal.vue";
import BookCover from "../components/BookCover.vue";
import ConfirmDialog from "../components/ConfirmDialog.vue";
import LoanCreateForm from "../components/LoanCreateForm.vue";
import PickupDialog from "../components/PickupDialog.vue";
import ReturnDialog from "../components/ReturnDialog.vue";
import LoanSteps from "../components/LoanSteps.vue";
import { muonSachService } from "../services/resources";
import { errorMessage } from "../services/api";
import { notify } from "../stores/toast";
import { auth } from "../stores/auth";
import { formatDate, formatDateTime, formatMoney, fullName, normalizeText, startOfDay } from "../utils/format";
import { usePagination } from "../utils/usePagination";
import { STATUS, TINH_TRANG_SACH, isBeforePickupDate, loanStatus } from "../utils/loanStatus";

const route = useRoute();
const router = useRouter();

const loans = ref([]);
const loading = ref(true);
const loadError = ref("");
// Nhận từ khóa và bộ lọc từ đường dẫn (liên kết ở Tổng quan và ô tìm kiếm chung).
const search = ref(typeof route.query.q === "string" ? route.query.q : "");
const statusFilter = ref(typeof route.query.trangThai === "string" && STATUS[route.query.trangThai] ? route.query.trangThai : "");
watch(() => route.query.q, q => { if (typeof q === "string") search.value = q; });
watch(() => route.query.trangThai, s => { if (typeof s === "string" && STATUS[s]) statusFilter.value = s; });

// Tải danh sách phiếu mượn.
async function reload() {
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

onMounted(() => {
  reload();
  if (route.query.lap) {
    showCreate.value = true;
    router.replace({ query: {} });
  }
});

const counts = computed(() => {
  const c = {};
  for (const l of loans.value) c[loanStatus(l)] = (c[loanStatus(l)] || 0) + 1;
  return c;
});

const filtered = computed(() => {
  const q = normalizeText(search.value.trim());
  return loans.value.filter(l => {
    if (statusFilter.value && loanStatus(l) !== statusFilter.value) return false;
    if (!q) return true;
    return normalizeText(`${l.maPhieu || ""} ${l.docGiaId?.maDocGia} ${fullName(l.docGiaId)} ${l.sachId?.maSach} ${l.sachId?.tenSach} ${l.nhanVienId?.hoTenNV || ""}`).includes(q);
  });
});
// Phân trang 12 thẻ mỗi trang (chia hết cho lưới 2 và 3 cột); đổi bộ lọc hoặc từ khóa thì quay về trang 1.
const { page, pageCount, pageItems, total, from, to, resetPage } = usePagination(filtered, 12);
// Số ngày còn lại đến hạn trả (âm là đã quá hạn).
const daysLeft = l => Math.round((startOfDay(l.ngayHenTra) - startOfDay()) / 86400000);
watch([search, statusFilter], resetPage);

// Cập nhật một phiếu trong danh sách sau khi API thành công (tải lại để có dữ liệu populate và trạng thái mới).
async function refreshLoan(id) {
  try {
    const fresh = await muonSachService.get(id);
    const i = loans.value.findIndex(l => l._id === id);
    if (i >= 0) loans.value[i] = fresh;
  } catch {
    await reload();
  }
}

// Thao tác nhanh trên từng dòng: khóa nút khi đang gửi, lỗi hiển thị ngay dưới nút.
const busy = reactive({});
const rowError = reactive({});
// Chạy một thao tác trên một dòng phiếu: khóa nút của dòng, báo kết quả và cập nhật lại dòng đó.
async function runRowAction(loan, fn, successMsg) {
  busy[loan._id] = true;
  rowError[loan._id] = "";
  try {
    await fn();
    notify(successMsg);
    await refreshLoan(loan._id);
  } catch (e) {
    rowError[loan._id] = errorMessage(e);
  } finally {
    busy[loan._id] = false;
  }
}

// Duyệt yêu cầu mượn.
const approve = loan => runRowAction(loan, () => muonSachService.approve(loan._id), "Đã duyệt yêu cầu mượn");
// Ghi nhận độc giả đã nộp tiền phạt.
const payFine = loan => runRowAction(loan, () => muonSachService.payFine(loan._id), "Đã ghi nhận thu tiền phạt");

// Hộp thoại
const showCreate = ref(false);
const pickupLoan = ref(null);
const returnLoan = ref(null);
const viewing = ref(null);

// Lập phiếu xong: đóng form và tải lại danh sách.
function onCreated() {
  showCreate.value = false;
  notify("Đã lập phiếu mượn");
  reload();
}
// Giao sách xong: đóng hộp thoại và cập nhật dòng phiếu.
async function onPickupDone() {
  const id = pickupLoan.value._id;
  pickupLoan.value = null;
  notify("Đã xác nhận giao sách");
  await refreshLoan(id);
}
// Nhận trả sách xong: đóng hộp thoại, báo tiền phạt (nếu có) và cập nhật dòng phiếu.
async function onReturnDone(updated) {
  const id = returnLoan.value._id;
  returnLoan.value = null;
  notify(updated?.tongTienPhat > 0 ? `Đã nhận trả sách. Tiền phạt: ${formatMoney(updated.tongTienPhat)}` : "Đã nhận trả sách");
  await refreshLoan(id);
}

// Từ chối
const rejecting = ref(null);
const rejectReason = ref("");
const rejectBusy = ref(false);
const rejectError = ref("");
// Mở hộp thoại từ chối yêu cầu mượn.
function askReject(loan) {
  rejecting.value = loan;
  rejectReason.value = "";
  rejectError.value = "";
}
// Từ chối yêu cầu mượn kèm lý do.
async function confirmReject() {
  if (!rejectReason.value.trim()) return (rejectError.value = "Hãy nhập lý do từ chối");
  rejectBusy.value = true;
  rejectError.value = "";
  try {
    await muonSachService.reject(rejecting.value._id, rejectReason.value.trim());
    const id = rejecting.value._id;
    rejecting.value = null;
    notify("Đã từ chối yêu cầu");
    await refreshLoan(id);
  } catch (e) {
    rejectError.value = errorMessage(e);
  } finally {
    rejectBusy.value = false;
  }
}

// Xóa: backend chỉ cho xóa phiếu chưa giao sách, hoặc đã trả xong và không còn nợ phạt.
// Chỉ admin được xóa phiếu: phiếu chưa giao sách, hoặc đã trả xong và không còn nợ phạt.
const canDelete = l => auth.isAdmin && (!l.ngayNhan || (l.ngayTra && l.trangThaiPhat !== "chuaThanhToan"));
const deleting = ref(null);
const deleteBusy = ref(false);
const deleteError = ref("");
// Xóa phiếu mượn sau khi xác nhận.
async function confirmDelete() {
  deleteBusy.value = true;
  deleteError.value = "";
  try {
    await muonSachService.remove(deleting.value._id);
    loans.value = loans.value.filter(l => l._id !== deleting.value._id);
    deleting.value = null;
    notify("Đã xóa phiếu mượn");
  } catch (e) {
    deleteError.value = errorMessage(e);
  } finally {
    deleteBusy.value = false;
  }
}

// Tên tình trạng sách khi trả (bỏ phần ghi chú trong ngoặc).
const tinhTrangLabel = v => TINH_TRANG_SACH.find(o => o.value === v)?.label.split(" (")[0] || "—";
const phatLabel = { khongCo: "Không có", chuaThanhToan: "Chưa thanh toán", daThanhToan: "Đã thanh toán" };
</script>

<template>
  <div>
    <PageHeader v-model:search="search" title="Phiếu mượn" search-placeholder="Tìm độc giả, mã hoặc tên sách"
      action-label="Lập phiếu mượn" @action="showCreate = true" />

    <div class="d-flex flex-wrap gap-2 mb-3 filter-scroll" role="group" aria-label="Lọc theo trạng thái">
      <button type="button" class="btn btn-sm" :class="!statusFilter ? 'btn-primary' : 'btn-outline-secondary'"
        :aria-pressed="!statusFilter" @click="statusFilter = ''">Tất cả ({{ loans.length }})</button>
      <button v-for="(s, key) in STATUS" :key="key" type="button" class="btn btn-sm"
        :class="statusFilter === key ? 'btn-primary' : 'btn-outline-secondary'" :aria-pressed="statusFilter === key"
        @click="statusFilter = key">{{ s.label }} ({{ counts[key] || 0 }})</button>
    </div>

    <LoadState :loading="loading" :error="loadError" :empty="!filtered.length"
      :empty-text="search || statusFilter ? 'Không có phiếu phù hợp' : 'Chưa có phiếu mượn nào'" @retry="reload">
      <!-- Lưới thẻ: mỗi phiếu một ô, cuộn dọc. Viền trái theo màu trạng thái (dùng chung lớp loan-* với trang độc giả). -->
      <div class="row g-3">
        <div v-for="l in pageItems" :key="l._id" class="col-12 col-lg-6 col-xxl-4">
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
                  <div class="loan-tile-meta"><i class="bi bi-person" aria-hidden="true"></i>
                    <span class="text-truncate"><b>{{ fullName(l.docGiaId) }}</b> <span class="text-muted">{{ l.docGiaId?.maDocGia }}</span></span>
                  </div>
                  <div class="loan-tile-meta"><i class="bi bi-person-badge" aria-hidden="true"></i>
                    <span class="text-truncate">{{ l.nhanVienId?.hoTenNV || "Chưa có nhân viên phụ trách" }}</span>
                  </div>
                </div>
              </div>

              <LoanSteps :loan="l" class="mt-3" />

              <!-- Nhắc việc theo trạng thái -->
              <div v-if="loanStatus(l) === 'choNhanSach' && isBeforePickupDate(l)" :id="`why-${l._id}`" class="loan-alert alert-secondary">
                <i class="bi bi-calendar-event" aria-hidden="true"></i>Chưa đến ngày hẹn nhận ({{ formatDate(l.ngayMuon) }})
              </div>
              <div v-else-if="loanStatus(l) === 'choNhanSach' && l.hanGiuCho" class="loan-alert alert-warning">
                <i class="bi bi-hourglass-split" aria-hidden="true"></i>Giữ chỗ đến {{ formatDateTime(l.hanGiuCho) }}
              </div>
              <div v-if="loanStatus(l) === 'quaHan'" class="loan-alert alert-danger">
                <i class="bi bi-exclamation-triangle" aria-hidden="true"></i>Quá hạn {{ -daysLeft(l) }} ngày (hạn {{ formatDate(l.ngayHenTra) }})
              </div>
              <div v-if="l.trangThaiPhat === 'chuaThanhToan'" class="loan-alert alert-danger">
                <i class="bi bi-cash-coin" aria-hidden="true"></i>Nợ phạt {{ formatMoney(l.tongTienPhat) }}
              </div>
              <div v-if="l.lyDoTuChoi" class="loan-alert alert-secondary">
                <i class="bi bi-x-circle" aria-hidden="true"></i><span class="text-truncate" :title="l.lyDoTuChoi">{{ l.lyDoTuChoi }}</span>
              </div>

              <!-- Thao tác: nút chính theo trạng thái, nút xem / xóa nhỏ bên phải -->
              <div class="loan-tile-actions mt-auto">
                <template v-if="loanStatus(l) === 'choDuyet'">
                  <button type="button" class="btn btn-sm btn-primary" :disabled="busy[l._id]" @click="approve(l)">
                    <span v-if="busy[l._id]" class="spinner-border spinner-border-sm me-1" aria-hidden="true"></span>
                    <i v-else class="bi bi-check2 me-1" aria-hidden="true"></i>Duyệt
                  </button>
                  <button type="button" class="btn btn-sm btn-outline-danger" :disabled="busy[l._id]" @click="askReject(l)">Từ chối</button>
                </template>
                <button v-else-if="loanStatus(l) === 'choNhanSach'" type="button" class="btn btn-sm btn-primary"
                  :disabled="isBeforePickupDate(l)" :aria-describedby="isBeforePickupDate(l) ? `why-${l._id}` : undefined"
                  @click="pickupLoan = l">
                  <i class="bi bi-box-arrow-up-right me-1" aria-hidden="true"></i>Giao sách
                </button>
                <button v-else-if="['dangMuon', 'quaHan'].includes(loanStatus(l))" type="button" class="btn btn-sm btn-primary"
                  @click="returnLoan = l">
                  <i class="bi bi-arrow-return-left me-1" aria-hidden="true"></i>Nhận trả sách
                </button>
                <button v-if="l.trangThaiPhat === 'chuaThanhToan'" type="button" class="btn btn-sm btn-warning"
                  :disabled="busy[l._id]" @click="payFine(l)"><i class="bi bi-cash-coin me-1" aria-hidden="true"></i>Thu phạt</button>
                <span class="ms-auto d-inline-flex gap-1">
                  <button type="button" class="btn btn-sm btn-outline-secondary" title="Xem chi tiết"
                    :aria-label="`Xem chi tiết phiếu của ${fullName(l.docGiaId)}`" @click="viewing = l">
                    <i class="bi bi-eye" aria-hidden="true"></i>
                  </button>
                  <button v-if="canDelete(l)" type="button" class="btn btn-sm btn-outline-danger" title="Xóa phiếu"
                    :aria-label="`Xóa phiếu của ${fullName(l.docGiaId)}`" :disabled="busy[l._id]" @click="deleting = l; deleteError = ''">
                    <i class="bi bi-trash" aria-hidden="true"></i>
                  </button>
                </span>
              </div>
              <div v-if="rowError[l._id]" class="inline-error text-danger mt-2" role="alert">{{ rowError[l._id] }}</div>
            </div>
          </article>
        </div>
      </div>
    </LoadState>
    <PaginationBar v-if="!loading && !loadError" v-model:page="page" :page-count="pageCount" :total="total" :from="from" :to="to" item-name="phiếu mượn" />

    <LoanCreateForm v-if="showCreate" @close="showCreate = false" @created="onCreated" />
    <PickupDialog v-if="pickupLoan" :loan="pickupLoan" @close="pickupLoan = null" @done="onPickupDone" />
    <ReturnDialog v-if="returnLoan" :loan="returnLoan" @close="returnLoan = null" @done="onReturnDone" />

    <ConfirmDialog v-if="rejecting" title="Từ chối yêu cầu mượn" confirm-label="Từ chối" danger :busy="rejectBusy" :error="rejectError"
      :message="`Từ chối yêu cầu mượn “${rejecting.sachId?.tenSach}” của ${fullName(rejecting.docGiaId)}.`"
      @confirm="confirmReject" @cancel="rejecting = null">
      <label for="reject-reason" class="form-label mt-3">Lý do từ chối</label>
      <textarea id="reject-reason" v-model="rejectReason" class="form-control" rows="3" maxlength="500" required></textarea>
    </ConfirmDialog>

    <ConfirmDialog v-if="deleting" title="Xóa phiếu mượn" confirm-label="Xóa" danger :busy="deleteBusy" :error="deleteError"
      :message="`Xóa phiếu mượn “${deleting.sachId?.tenSach}” của ${fullName(deleting.docGiaId)}? Thao tác không thể hoàn tác.`"
      @confirm="confirmDelete" @cancel="deleting = null" />

    <BaseModal v-if="viewing" title="Chi tiết phiếu mượn" size="lg" @close="viewing = null">
      <div class="d-flex gap-3 align-items-center mb-3 pb-3 border-bottom">
        <BookCover :src="viewing.sachId?.anhBia" :title="viewing.sachId?.tenSach || ''" size="sm" />
        <div>
          <div class="fw-semibold">{{ viewing.sachId?.tenSach || "Sách đã bị xóa" }}</div>
          <div class="small text-muted">{{ viewing.maPhieu || "" }} · {{ viewing.sachId?.maSach }}</div>
        </div>
      </div>
      <dl class="row mb-0">
        <dt class="col-sm-4 text-muted fw-normal">Trạng thái</dt><dd class="col-sm-8"><StatusBadge :status="loanStatus(viewing)" /></dd>
        <dt class="col-sm-4 text-muted fw-normal">Độc giả</dt><dd class="col-sm-8">{{ viewing.docGiaId?.maDocGia }} – {{ fullName(viewing.docGiaId) }}</dd>
        <dt class="col-sm-4 text-muted fw-normal">Sách</dt><dd class="col-sm-8">{{ viewing.sachId?.maSach }} – {{ viewing.sachId?.tenSach }}</dd>
        <dt class="col-sm-4 text-muted fw-normal">Nhân viên phụ trách</dt><dd class="col-sm-8">{{ viewing.nhanVienId ? `${viewing.nhanVienId.msnv} – ${viewing.nhanVienId.hoTenNV}` : "—" }}</dd>
        <dt class="col-sm-4 text-muted fw-normal">Ngày hẹn nhận</dt><dd class="col-sm-8">{{ formatDate(viewing.ngayMuon) }}</dd>
        <dt class="col-sm-4 text-muted fw-normal">Ngày nhận thực tế</dt><dd class="col-sm-8">{{ formatDate(viewing.ngayNhan) }}</dd>
        <dt class="col-sm-4 text-muted fw-normal">Hạn trả</dt><dd class="col-sm-8"><template v-if="viewing.ngayHenTra">{{ formatDate(viewing.ngayHenTra) }}</template><span v-else-if="viewing.hanTraDuKien" class="text-muted" title="Hạn trả độc giả dự kiến, chốt khi giao sách">Dự kiến {{ formatDate(viewing.hanTraDuKien) }}</span><template v-else>—</template><span v-if="viewing.soLanGiaHan"> (đã gia hạn)</span></dd>
        <dt class="col-sm-4 text-muted fw-normal">Ngày trả</dt><dd class="col-sm-8">{{ formatDate(viewing.ngayTra) }}</dd>
        <template v-if="viewing.trangThaiDuyet === 'quaHanNhan'">
          <dt class="col-sm-4 text-muted fw-normal">Tiền phạt</dt>
          <dd class="col-sm-8">{{ formatMoney(viewing.tongTienPhat || 0) }} – không đến nhận sách trong 24 giờ ({{ phatLabel[viewing.trangThaiPhat] || "—" }})</dd>
        </template>
        <template v-if="viewing.ngayTra">
          <dt class="col-sm-4 text-muted fw-normal">Tình trạng sách</dt><dd class="col-sm-8">{{ tinhTrangLabel(viewing.tinhTrangSach) }}</dd>
          <dt class="col-sm-4 text-muted fw-normal">Tiền phạt</dt>
          <dd class="col-sm-8">{{ formatMoney(viewing.tongTienPhat || 0) }} ({{ phatLabel[viewing.trangThaiPhat] || "—" }})</dd>
        </template>
        <template v-if="viewing.lyDoTuChoi">
          <dt class="col-sm-4 text-muted fw-normal">Lý do từ chối</dt><dd class="col-sm-8">{{ viewing.lyDoTuChoi }}</dd>
        </template>
      </dl>
    </BaseModal>
  </div>
</template>
