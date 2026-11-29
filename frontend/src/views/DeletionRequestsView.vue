<script setup>
import { computed, onMounted, ref, watch } from "vue";
import LoadState from "../components/LoadState.vue";
import PaginationBar from "../components/PaginationBar.vue";
import BaseModal from "../components/BaseModal.vue";
import { nhanVienService, yeuCauXoaTaiKhoanService } from "../services/resources";
import { errorMessage } from "../services/api";
import { notify } from "../stores/toast";
import { formatMoney } from "../utils/format";
import { usePagination } from "../utils/usePagination";
import { refreshUnread } from "../stores/notifications";

const STATUS = {
  choDuyet: { label: "Chờ duyệt", cls: "badge-purple" },
  daDuyet: { label: "Đã xóa tài khoản", cls: "badge-green" },
  tuChoi: { label: "Đã từ chối", cls: "badge-red" },
  daHuy: { label: "Người gửi đã rút lại", cls: "badge-gray" }
};

const items = ref([]);
const loading = ref(true);
const loadError = ref("");
const statusFilter = ref("choDuyet");

// Tải danh sách yêu cầu xóa tài khoản.
async function load() {
  loading.value = true;
  loadError.value = "";
  try {
    items.value = await yeuCauXoaTaiKhoanService.list();
  } catch (e) {
    loadError.value = errorMessage(e);
  } finally {
    loading.value = false;
  }
}
onMounted(load);

const counts = computed(() => {
  const c = {};
  for (const i of items.value) c[i.trangThai] = (c[i.trangThai] || 0) + 1;
  return c;
});
const filtered = computed(() => items.value.filter(i => !statusFilter.value || i.trangThai === statusFilter.value));
// Phân trang 10 mục mỗi trang; đổi bộ lọc hoặc từ khóa thì quay về trang 1.
const { page, pageCount, pageItems, total, from, to, resetPage } = usePagination(filtered, 10);
watch(statusFilter, resetPage);
// Định dạng ngày giờ ngắn kiểu Việt Nam.
const timeLabel = value => (value ? new Date(value).toLocaleString("vi-VN", { dateStyle: "short", timeStyle: "short" }) : "—");
// Độc giả còn sách chưa trả hoặc còn nợ phạt thì chưa duyệt xóa được.
const blocked = i => i.vaiTro === "docgia" && (i.tinhTrang?.dangMuon > 0 || i.tinhTrang?.tienPhatNo > 0);

// Duyệt
const approving = ref(null);
const staffOptions = ref([]);
const replacementId = ref("");
const approveBusy = ref(false);
const approveError = ref("");
const needsReplacement = computed(() => approving.value?.tinhTrang?.soPhieuPhuTrach > 0);

// Mở hộp thoại duyệt; nhân viên còn phụ trách phiếu thì tải danh sách nhân viên để chọn người nhận bàn giao.
async function openApprove(item) {
  approving.value = item;
  replacementId.value = "";
  approveError.value = "";
  if (item.tinhTrang?.soPhieuPhuTrach > 0) {
    try {
      const staff = await nhanVienService.list();
      staffOptions.value = staff.filter(n => String(n._id) !== String(item.tinhTrang.nhanVienId) && n.taiKhoanHoatDong);
    } catch (e) {
      approveError.value = errorMessage(e, "Không tải được danh sách nhân viên");
    }
  }
}
// Duyệt yêu cầu: xóa tài khoản (kèm người nhận bàn giao nếu cần).
async function confirmApprove() {
  if (needsReplacement.value && !replacementId.value) return (approveError.value = "Hãy chọn nhân viên nhận bàn giao");
  approveBusy.value = true;
  approveError.value = "";
  try {
    await yeuCauXoaTaiKhoanService.approve(approving.value._id, replacementId.value || undefined);
    notify("Đã duyệt và xóa tài khoản");
    approving.value = null;
    await load();
    refreshUnread();
  } catch (e) {
    approveError.value = errorMessage(e, "Không thể duyệt yêu cầu");
  } finally {
    approveBusy.value = false;
  }
}

// Từ chối
const rejecting = ref(null);
const rejectReason = ref("");
const rejectBusy = ref(false);
const rejectError = ref("");
// Từ chối yêu cầu xóa kèm lý do.
async function confirmReject() {
  if (!rejectReason.value.trim()) return (rejectError.value = "Hãy nhập lý do từ chối");
  rejectBusy.value = true;
  rejectError.value = "";
  try {
    await yeuCauXoaTaiKhoanService.reject(rejecting.value._id, rejectReason.value.trim());
    notify("Đã từ chối yêu cầu");
    rejecting.value = null;
    await load();
  } catch (e) {
    rejectError.value = errorMessage(e);
  } finally {
    rejectBusy.value = false;
  }
}
</script>

<template>
  <div>
    <h1 class="h3 mb-2">Yêu cầu xóa tài khoản</h1>
    <p class="text-muted small">
      Độc giả và nhân viên không tự xóa được tài khoản; họ gửi yêu cầu (xác nhận bằng mật khẩu) để quản trị viên duyệt.
      Độc giả phải trả hết sách và thanh toán phạt; hồ sơ có lịch sử mượn được giữ lại để đối chiếu.
      Nhân viên đang phụ trách phiếu cần được bàn giao cho người khác.
    </p>
    <div class="d-flex flex-wrap gap-2 mb-3" role="group" aria-label="Lọc theo trạng thái">
      <button v-for="(s, key) in STATUS" :key="key" type="button" class="btn btn-sm"
        :class="statusFilter === key ? 'btn-primary' : 'btn-outline-secondary'" :aria-pressed="statusFilter === key"
        @click="statusFilter = key">{{ s.label }} ({{ counts[key] || 0 }})</button>
      <button type="button" class="btn btn-sm" :class="!statusFilter ? 'btn-primary' : 'btn-outline-secondary'"
        :aria-pressed="!statusFilter" @click="statusFilter = ''">Tất cả ({{ items.length }})</button>
    </div>
    <div class="card">
      <LoadState :loading="loading" :error="loadError" :empty="!filtered.length" empty-text="Không có yêu cầu nào" @retry="load">
        <div class="table-responsive">
          <table class="table table-hover mb-0">
            <thead>
              <tr>
                <th scope="col">Người gửi</th><th scope="col">Lý do</th><th scope="col">Tình trạng hiện tại</th>
                <th scope="col">Ngày gửi</th><th scope="col">Trạng thái</th><th scope="col" class="text-end">Thao tác</th>
              </tr>
            </thead>
            <tbody>
              <tr v-for="i in pageItems" :key="i._id">
                <td>
                  <div class="fw-semibold">{{ i.hoTen || "—" }}</div>
                  <div class="small text-muted">{{ i.vaiTro === "docgia" ? "Độc giả" : "Nhân viên" }} · {{ i.ma || "—" }}</div>
                  <div class="small text-muted">{{ i.email || i.soDienThoai }}</div>
                </td>
                <td class="small" style="max-width: 260px">{{ i.lyDo || "—" }}</td>
                <td class="small">
                  <template v-if="i.trangThai === 'choDuyet'">
                    <template v-if="i.vaiTro === 'docgia'">
                      <div :class="{ 'text-danger': i.tinhTrang?.dangMuon }">Đang mượn: {{ i.tinhTrang?.dangMuon ?? 0 }} cuốn</div>
                      <div :class="{ 'text-danger': i.tinhTrang?.tienPhatNo }">Phạt còn nợ: {{ formatMoney(i.tinhTrang?.tienPhatNo || 0) }}</div>
                    </template>
                    <div v-else :class="{ 'text-warning-emphasis': i.tinhTrang?.soPhieuPhuTrach }">
                      Đang phụ trách: {{ i.tinhTrang?.soPhieuPhuTrach ?? 0 }} phiếu
                    </div>
                  </template>
                  <template v-else>
                    <div>{{ i.ghiChuXuLy || "—" }}</div>
                    <div class="text-muted">Xử lý: {{ timeLabel(i.ngayXuLy) }}</div>
                  </template>
                </td>
                <td class="small text-nowrap">{{ timeLabel(i.createdAt) }}</td>
                <td><span class="status-badge" :class="STATUS[i.trangThai]?.cls">{{ STATUS[i.trangThai]?.label }}</span></td>
                <td class="text-end text-nowrap">
                  <template v-if="i.trangThai === 'choDuyet'">
                    <button type="button" class="btn btn-sm btn-danger me-1" :disabled="blocked(i)"
                      :title="blocked(i) ? 'Độc giả còn sách chưa trả hoặc nợ phạt' : 'Duyệt và xóa tài khoản'" @click="openApprove(i)">
                      <i class="bi bi-check2 me-1" aria-hidden="true"></i>Duyệt xóa
                    </button>
                    <button type="button" class="btn btn-sm btn-outline-secondary" @click="rejecting = i; rejectReason = ''; rejectError = ''">
                      Từ chối
                    </button>
                  </template>
                </td>
              </tr>
            </tbody>
          </table>
        </div>
      </LoadState>
    </div>
    <PaginationBar v-if="!loading && !loadError" v-model:page="page" :page-count="pageCount" :total="total" :from="from" :to="to" item-name="yêu cầu" />

    <BaseModal v-if="approving" title="Duyệt xóa tài khoản" :close-disabled="approveBusy" @close="approving = null">
      <p>Xóa tài khoản của <strong>{{ approving.hoTen || approving.email || approving.soDienThoai }}</strong>
        ({{ approving.vaiTro === "docgia" ? "độc giả" : "nhân viên" }})? Người này sẽ bị đăng xuất và không đăng nhập lại được.</p>
      <p v-if="approving.vaiTro === 'docgia'" class="small text-muted">Các yêu cầu mượn đang chờ sẽ bị hủy; lịch sử mượn (nếu có) được giữ lại.</p>
      <template v-if="needsReplacement">
        <div class="alert alert-warning py-2 small">Nhân viên đang phụ trách {{ approving.tinhTrang.soPhieuPhuTrach }} phiếu. Chọn người nhận bàn giao:</div>
        <label for="replacement" class="form-label">Nhân viên nhận bàn giao</label>
        <select id="replacement" v-model="replacementId" class="form-select">
          <option value="">— Chọn nhân viên —</option>
          <option v-for="n in staffOptions" :key="n._id" :value="n._id">{{ n.msnv }} – {{ n.hoTenNV }}</option>
        </select>
      </template>
      <div v-if="approveError" class="alert alert-danger mt-3 mb-0 py-2" role="alert">{{ approveError }}</div>
      <template #footer>
        <button type="button" class="btn btn-outline-secondary" :disabled="approveBusy" @click="approving = null">Hủy</button>
        <button type="button" class="btn btn-danger" :disabled="approveBusy" @click="confirmApprove">
          <span v-if="approveBusy" class="spinner-border spinner-border-sm me-1" aria-hidden="true"></span>Xóa tài khoản
        </button>
      </template>
    </BaseModal>

    <BaseModal v-if="rejecting" title="Từ chối yêu cầu xóa tài khoản" :close-disabled="rejectBusy" @close="rejecting = null">
      <label for="reject-reason" class="form-label">Lý do (gửi cho người yêu cầu)</label>
      <textarea id="reject-reason" v-model="rejectReason" class="form-control" rows="3" maxlength="500"></textarea>
      <div v-if="rejectError" class="alert alert-danger mt-3 mb-0 py-2" role="alert">{{ rejectError }}</div>
      <template #footer>
        <button type="button" class="btn btn-outline-secondary" :disabled="rejectBusy" @click="rejecting = null">Hủy</button>
        <button type="button" class="btn btn-primary" :disabled="rejectBusy" @click="confirmReject">
          <span v-if="rejectBusy" class="spinner-border spinner-border-sm me-1" aria-hidden="true"></span>Từ chối
        </button>
      </template>
    </BaseModal>
  </div>
</template>
