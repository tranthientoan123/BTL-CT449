<script setup>
import { computed, onMounted, reactive, ref, watch } from "vue";
import PageHeader from "../components/PageHeader.vue";
import LoadState from "../components/LoadState.vue";
import PaginationBar from "../components/PaginationBar.vue";
import ConfirmDialog from "../components/ConfirmDialog.vue";
import BaseModal from "../components/BaseModal.vue";
import PasswordInput from "../components/PasswordInput.vue";
import UserAvatar from "../components/UserAvatar.vue";
import { nhanVienService, taiKhoanService } from "../services/resources";
import { errorMessage } from "../services/api";
import { notify } from "../stores/toast";
import { formatDate, formatMoney, normalizeText } from "../utils/format";
import { usePagination } from "../utils/usePagination";
import { passwordError } from "../utils/validators";

// Quản lý tài khoản (admin): lọc theo vai trò/trạng thái, khóa/mở khóa, đặt lại mật khẩu, xóa tài khoản.
const ROLES = {
  admin: { label: "Quản trị viên", cls: "status-badge badge-purple" },
  nhanvien: { label: "Nhân viên", cls: "status-badge badge-cyan" },
  docgia: { label: "Độc giả", cls: "status-badge badge-gray" }
};

const accounts = ref([]);
const loading = ref(true);
const loadError = ref("");
const search = ref("");
const filters = reactive({ vaiTro: "", trangThai: "" });

// Tải danh sách tài khoản.
async function reload() {
  loading.value = true;
  loadError.value = "";
  try {
    accounts.value = await taiKhoanService.list();
  } catch (e) {
    loadError.value = errorMessage(e);
  } finally {
    loading.value = false;
  }
}
onMounted(reload);

// Đã khóa: admin khóa tay, hoặc độc giả tự bị khóa vì có khoản phạt quá hạn nộp.
const isLocked = a => !a.active || a.khoaDoNoPhat;
const filtered = computed(() => {
  const q = normalizeText(search.value.trim());
  return accounts.value.filter(a =>
    (!filters.vaiTro || a.vaiTro === filters.vaiTro) &&
    (!filters.trangThai || (filters.trangThai === "hoatDong") === !isLocked(a)) &&
    (!q || normalizeText(`${a.hoTen || ""} ${a.ma || ""} ${a.email || ""} ${a.soDienThoai || ""}`).includes(q))
  );
});
// Phân trang 10 mục mỗi trang; đổi bộ lọc hoặc từ khóa thì quay về trang 1.
const { page, pageCount, pageItems, total, from, to, resetPage } = usePagination(filtered, 10);
watch(() => [search.value, filters.vaiTro, filters.trangThai], resetPage);
const counts = computed(() => ({
  total: accounts.value.length,
  locked: accounts.value.filter(isLocked).length
}));

// Khóa / mở khóa
const toggling = ref(null);
const toggleBusy = ref(false);
const toggleError = ref("");
// Mở hộp thoại xác nhận khóa/mở khóa tài khoản.
function askToggle(account) {
  toggling.value = account;
  toggleError.value = "";
}
// Khóa hoặc mở khóa tài khoản sau khi admin xác nhận.
async function confirmToggle() {
  toggleBusy.value = true;
  toggleError.value = "";
  try {
    const next = !toggling.value.active;
    await taiKhoanService.setStatus(toggling.value._id, next);
    notify(next ? "Đã mở khóa tài khoản" : "Đã khóa tài khoản");
    toggling.value = null;
    reload();
  } catch (e) {
    toggleError.value = errorMessage(e);
  } finally {
    toggleBusy.value = false;
  }
}

// Đặt lại mật khẩu
const resetting = ref(null);
const newPassword = ref("");
const resetSubmitted = ref(false);
const resetBusy = ref(false);
const resetError = ref("");
// Mở hộp thoại đặt lại mật khẩu cho một tài khoản.
function askReset(account) {
  resetting.value = account;
  newPassword.value = "";
  resetSubmitted.value = false;
  resetError.value = "";
}
// Sinh mật khẩu ngẫu nhiên 12 ký tự bằng crypto.getRandomValues
// (bỏ các ký tự dễ nhầm như O/0, l/1).
function generatePassword() {
  const chars = "ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnpqrstuvwxyz23456789";
  const bytes = crypto.getRandomValues(new Uint32Array(12));
  newPassword.value = Array.from(bytes, b => chars[b % chars.length]).join("");
}
// Đặt mật khẩu mới cho tài khoản sau khi kiểm tra độ dài.
async function confirmReset() {
  resetSubmitted.value = true;
  if (passwordError(newPassword.value)) return;
  resetBusy.value = true;
  resetError.value = "";
  try {
    await taiKhoanService.resetPassword(resetting.value._id, newPassword.value);
    notify("Đã đặt lại mật khẩu. Hãy gửi mật khẩu mới cho người dùng.");
    resetting.value = null;
  } catch (e) {
    resetError.value = errorMessage(e);
  } finally {
    resetBusy.value = false;
  }
}
// Tên hiển thị của tài khoản: họ tên, nếu không có thì email hoặc số điện thoại.
const displayName = a => a.hoTen || a.email || a.soDienThoai || "Tài khoản";

// Xóa tài khoản (admin). Nhân viên còn phụ trách phiếu: backend yêu cầu chọn người nhận bàn giao.
const removing = ref(null);
const removeStep = ref("confirm"); // confirm | replace
const removeCount = ref(0);
const removeReplacement = ref("");
const removeStaff = ref([]);
const removeBusy = ref(false);
const removeError = ref("");
// Mở hộp thoại xóa tài khoản, bắt đầu từ bước xác nhận.
function askRemove(account) {
  removing.value = account;
  removeStep.value = "confirm";
  removeReplacement.value = "";
  removeError.value = "";
}
// Xóa tài khoản. Nếu server báo nhân viên còn phiếu phụ trách thì chuyển sang bước chọn người nhận bàn giao.
async function confirmRemove() {
  if (removeStep.value === "replace" && !removeReplacement.value) return (removeError.value = "Hãy chọn nhân viên nhận bàn giao");
  removeBusy.value = true;
  removeError.value = "";
  try {
    const result = await taiKhoanService.remove(removing.value._id, removeReplacement.value || undefined);
    notify(result.message || "Đã xóa tài khoản");
    removing.value = null;
    reload();
  } catch (e) {
    const res = e.response;
    if (res?.status === 409 && res.data?.code === "REPLACEMENT_REQUIRED" && removeStep.value === "confirm") {
      removeCount.value = res.data.count;
      removeStep.value = "replace";
      try {
        const staff = await nhanVienService.list();
        removeStaff.value = staff.filter(n => n.taiKhoanHoatDong && String(n._id) !== String(removing.value.nhanVienId));
      } catch { removeStaff.value = []; }
    } else {
      removeError.value = errorMessage(e, "Không thể xóa tài khoản");
    }
  } finally {
    removeBusy.value = false;
  }
}
</script>

<template>
  <div>
    <PageHeader v-model:search="search" title="Quản lý tài khoản" search-placeholder="Tìm theo tên, mã, email, điện thoại">
      <template #extra>
        <select v-model="filters.vaiTro" class="form-select w-auto" aria-label="Lọc theo vai trò">
          <option value="">Mọi vai trò</option>
          <option v-for="(r, key) in ROLES" :key="key" :value="key">{{ r.label }}</option>
        </select>
        <select v-model="filters.trangThai" class="form-select w-auto" aria-label="Lọc theo trạng thái">
          <option value="">Mọi trạng thái</option>
          <option value="hoatDong">Đang hoạt động</option>
          <option value="khoa">Đã khóa</option>
        </select>
      </template>
    </PageHeader>
    <p class="text-muted small">
      {{ counts.total }} tài khoản, {{ counts.locked }} đang bị khóa. Tài khoản bị khóa không đăng nhập được và bị đăng xuất ngay.
      Đặt lại mật khẩu sẽ đăng xuất người dùng khỏi mọi thiết bị.
    </p>
    <div class="card">
      <LoadState empty-icon="bi-people" :loading="loading" :error="loadError" :empty="!filtered.length" empty-text="Không có tài khoản phù hợp" @retry="reload">
        <div class="table-responsive">
          <table class="table table-hover mb-0">
            <thead>
              <tr>
                <th scope="col">Người dùng</th>
                <th scope="col">Đăng nhập bằng</th>
                <th scope="col">Vai trò</th>
                <th scope="col">Trạng thái</th>
                <th scope="col">Đăng nhập gần nhất</th>
                <th scope="col" class="text-end">Thao tác</th>
              </tr>
            </thead>
            <tbody>
              <tr v-for="a in pageItems" :key="a._id">
                <td>
                  <div class="d-flex align-items-center gap-2">
                    <UserAvatar :src="a.anhDaiDien" :name="a.hoTen || a.email || a.soDienThoai || ''" :size="36" />
                    <div>
                      <div class="fw-semibold">{{ a.hoTen || "—" }} <span v-if="a.laToi" class="badge text-bg-success ms-1">Bạn</span></div>
                      <div class="small text-muted">{{ a.ma || "Không gắn hồ sơ" }}</div>
                    </div>
                  </div>
                </td>
                <td class="small">
                  <div v-if="a.email"><i class="bi bi-envelope me-1" aria-hidden="true"></i>{{ a.email }}</div>
                  <div v-if="a.soDienThoai"><i class="bi bi-telephone me-1" aria-hidden="true"></i>{{ a.soDienThoai }}</div>
                </td>
                <td><span :class="ROLES[a.vaiTro]?.cls">{{ ROLES[a.vaiTro]?.label }}</span></td>
                <td>
                  <span v-if="!a.khoaDoNoPhat || !a.active" class="status-badge me-1" :class="a.active ? 'badge-green' : 'badge-red'">
                    <i class="bi me-1" :class="a.active ? 'bi-check-circle' : 'bi-lock'" aria-hidden="true"></i>{{ a.active ? "Hoạt động" : "Đã khóa" }}
                  </span>
                  <span v-if="a.khoaDoNoPhat" class="status-badge badge-red"
                    :title="`Còn ${formatMoney(a.tienPhatQuaHan)} tiền phạt quá hạn nộp; tự mở khi nộp đủ`">
                    <i class="bi bi-cash-coin me-1" aria-hidden="true"></i>Khóa do nợ phạt
                  </span>
                </td>
                <td class="small text-nowrap">{{ a.dangNhapGanNhat ? formatDate(a.dangNhapGanNhat) : "Chưa đăng nhập" }}</td>
                <td class="text-end text-nowrap">
                  <button type="button" class="btn btn-sm btn-outline-secondary me-1" :disabled="a.laToi"
                    :aria-label="`Đặt lại mật khẩu cho ${displayName(a)}`" title="Đặt lại mật khẩu" @click="askReset(a)">
                    <i class="bi bi-key" aria-hidden="true"></i>
                  </button>
                  <button type="button" class="btn btn-sm" :class="a.active ? 'btn-outline-danger' : 'btn-outline-success'"
                    :disabled="a.laToi" :aria-label="`${a.active ? 'Khóa' : 'Mở khóa'} ${displayName(a)}`" @click="askToggle(a)">
                    <i class="bi" :class="a.active ? 'bi-lock' : 'bi-unlock'" aria-hidden="true"></i>
                    {{ a.active ? "Khóa" : "Mở khóa" }}
                  </button>
                  <button type="button" class="btn btn-sm btn-outline-danger ms-1" :disabled="a.laToi"
                    :aria-label="`Xóa tài khoản ${displayName(a)}`" title="Xóa tài khoản" @click="askRemove(a)">
                    <i class="bi bi-trash" aria-hidden="true"></i>
                  </button>
                </td>
              </tr>
            </tbody>
          </table>
        </div>
      </LoadState>
    </div>
    <PaginationBar v-if="!loading && !loadError" v-model:page="page" :page-count="pageCount" :total="total" :from="from" :to="to" item-name="tài khoản" />

    <ConfirmDialog v-if="toggling" :title="toggling.active ? 'Khóa tài khoản' : 'Mở khóa tài khoản'" :danger="toggling.active"
      :confirm-label="toggling.active ? 'Khóa' : 'Mở khóa'" :busy="toggleBusy" :error="toggleError"
      :message="toggling.active
        ? `Khóa tài khoản của ${displayName(toggling)}? Người dùng sẽ bị đăng xuất và không thể đăng nhập cho tới khi được mở khóa.`
        : `Mở khóa tài khoản của ${displayName(toggling)}?`"
      @confirm="confirmToggle" @cancel="toggling = null" />

    <BaseModal v-if="removing" title="Xóa tài khoản" :close-disabled="removeBusy" @close="removing = null">
      <template v-if="removeStep === 'confirm'">
        <p>Xóa tài khoản của <strong>{{ displayName(removing) }}</strong>? Người dùng sẽ bị đăng xuất và không thể đăng nhập lại.</p>
        <p class="small text-muted mb-0">Độc giả còn sách chưa trả hoặc nợ phạt sẽ không xóa được; hồ sơ có lịch sử mượn được giữ lại để đối chiếu.</p>
      </template>
      <template v-else>
        <div class="alert alert-warning py-2 small">Nhân viên đang phụ trách {{ removeCount }} phiếu. Chọn người nhận bàn giao:</div>
        <label for="remove-replacement" class="form-label">Nhân viên nhận bàn giao</label>
        <select id="remove-replacement" v-model="removeReplacement" class="form-select">
          <option value="">— Chọn nhân viên —</option>
          <option v-for="n in removeStaff" :key="n._id" :value="n._id">{{ n.msnv }} – {{ n.hoTenNV }}</option>
        </select>
      </template>
      <div v-if="removeError" class="alert alert-danger mt-3 mb-0 py-2" role="alert">{{ removeError }}</div>
      <template #footer>
        <button type="button" class="btn btn-outline-secondary" :disabled="removeBusy" @click="removing = null">Hủy</button>
        <button type="button" class="btn btn-danger" :disabled="removeBusy" @click="confirmRemove">
          <span v-if="removeBusy" class="spinner-border spinner-border-sm me-1" aria-hidden="true"></span>
          {{ removeStep === "replace" ? "Bàn giao và xóa" : "Xóa tài khoản" }}
        </button>
      </template>
    </BaseModal>

    <BaseModal v-if="resetting" title="Đặt lại mật khẩu" :close-disabled="resetBusy" @close="resetting = null">
      <p>Đặt mật khẩu mới cho <strong>{{ displayName(resetting) }}</strong>. Hãy gửi mật khẩu này trực tiếp cho người dùng và nhắc họ đổi sau khi đăng nhập.</p>
      <label for="new-password" class="form-label">Mật khẩu mới</label>
      <PasswordInput id="new-password" v-model="newPassword" autocomplete="new-password"
        :invalid="resetSubmitted && Boolean(passwordError(newPassword))">
        <button type="button" class="btn btn-outline-primary" @click="generatePassword">Tạo ngẫu nhiên</button>
        <div class="invalid-feedback">{{ passwordError(newPassword) }}</div>
      </PasswordInput>
      <div v-if="resetError" class="alert alert-danger mt-3 mb-0 py-2" role="alert">{{ resetError }}</div>
      <template #footer>
        <button type="button" class="btn btn-outline-secondary" :disabled="resetBusy" @click="resetting = null">Hủy</button>
        <button type="button" class="btn btn-primary" :disabled="resetBusy" @click="confirmReset">
          <span v-if="resetBusy" class="spinner-border spinner-border-sm me-1" aria-hidden="true"></span>Đặt lại mật khẩu
        </button>
      </template>
    </BaseModal>
  </div>
</template>
