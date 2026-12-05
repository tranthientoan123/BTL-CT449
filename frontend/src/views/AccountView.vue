<script setup>
import PageHeader from "../components/PageHeader.vue";
import { computed, onMounted, reactive, ref } from "vue";
import LoadState from "../components/LoadState.vue";
import PasswordInput from "../components/PasswordInput.vue";
import UserAvatar from "../components/UserAvatar.vue";
import { auth } from "../stores/auth";
import { authService, yeuCauXoaTaiKhoanService } from "../services/resources";
import { errorMessage } from "../services/api";
import { notify } from "../stores/toast";
import { formatDate, formatDateTime, toDateInput } from "../utils/format";
import { birthDateError, isEmail, isPhone, passwordError, passwordStrength } from "../utils/validators";

// Tài khoản của tôi: sửa hồ sơ, ảnh đại diện, đổi mật khẩu và gửi/rút yêu cầu xóa tài khoản.
const tab = ref("info");
const loading = ref(true);
const loadError = ref("");
const hoSo = ref(null);
const roleLabel = { admin: "Quản trị viên", nhanvien: "Thủ thư / nhân viên", docgia: "Độc giả" };

// Form thông tin: độc giả và nhân viên có bộ trường khác nhau.
const info = reactive({});
const infoSubmitted = ref(false);
const infoBusy = ref(false);
const infoError = ref("");
const isReaderProfile = computed(() => auth.isReader);

// Đổ dữ liệu hồ sơ vào form (form độc giả và form nhân viên có các trường khác nhau).
function fillForm() {
  const p = hoSo.value || {};
  if (isReaderProfile.value) {
    Object.assign(info, {
      hoLot: p.hoLot || "", ten: p.ten || "", ngaySinh: toDateInput(p.ngaySinh), phai: p.phai || "",
      dienThoai: p.dienThoai || "", email: p.email || "", diaChi: p.diaChi || ""
    });
  } else {
    Object.assign(info, {
      hoTenNV: p.hoTenNV || "", soDienThoai: p.soDienThoai || "", email: p.email || "", diaChi: p.diaChi || ""
    });
  }
}

// Tải hồ sơ của tài khoản đang đăng nhập.
async function load() {
  loading.value = true;
  loadError.value = "";
  try {
    hoSo.value = (await authService.profile()).hoSo;
    fillForm();
  } catch (e) {
    loadError.value = errorMessage(e);
  } finally {
    loading.value = false;
  }
}
onMounted(load);

const phoneKey = computed(() => (isReaderProfile.value ? "dienThoai" : "soDienThoai"));
const infoErrors = computed(() => {
  const e = {};
  if (isReaderProfile.value) {
    if (!info.hoLot?.trim()) e.hoLot = "Hãy nhập họ và tên lót";
    if (!info.ten?.trim()) e.ten = "Hãy nhập tên";
    const birth = birthDateError(info.ngaySinh);
    if (birth) e.ngaySinh = birth;
  } else if (!info.hoTenNV?.trim()) {
    e.hoTenNV = "Hãy nhập họ tên";
  }
  const phone = info[phoneKey.value] || "";
  if (info.email?.trim() && !isEmail(info.email)) e.email = "Email không hợp lệ";
  if (phone.trim() && !isPhone(phone)) e[phoneKey.value] = "Số điện thoại gồm 10–11 chữ số";
  if (!info.email?.trim() && !phone.trim()) e.email = "Cần giữ lại email hoặc số điện thoại để đăng nhập";
  return e;
});
// Chỉ hiện lỗi của trường sau khi người dùng đã bấm lưu.
const showInfo = field => infoSubmitted.value && infoErrors.value[field];

// Lưu thông tin hồ sơ.
async function saveInfo() {
  infoSubmitted.value = true;
  if (Object.keys(infoErrors.value).length) return;
  infoBusy.value = true;
  infoError.value = "";
  try {
    const payload = Object.fromEntries(Object.entries(info).map(([k, v]) => [k, typeof v === "string" ? v.trim() : v]));
    const result = await authService.updateProfile(payload);
    hoSo.value = result.hoSo;
    fillForm();
    auth.account = await authService.me();
    infoSubmitted.value = false;
    notify("Đã cập nhật thông tin cá nhân");
  } catch (e) {
    infoError.value = errorMessage(e, "Không thể cập nhật thông tin");
  } finally {
    infoBusy.value = false;
  }
}

// Xóa tài khoản: độc giả / nhân viên gửi yêu cầu để admin duyệt.
const canRequestDeletion = computed(() => ["docgia", "nhanvien"].includes(auth.account?.vaiTro));
const deletion = ref(null); // yêu cầu gần nhất
const deletionLoading = ref(false);
const del = reactive({ lyDo: "", matKhau: "", hieuRo: false });
const delSubmitted = ref(false);
const delBusy = ref(false);
const delError = ref("");
const delErrors = computed(() => ({
  matKhau: del.matKhau ? "" : "Hãy nhập mật khẩu để xác nhận",
  hieuRo: del.hieuRo ? "" : "Hãy xác nhận bạn đã hiểu hậu quả"
}));
// Tải yêu cầu xóa tài khoản của chính mình (nếu có).
async function loadDeletion() {
  deletionLoading.value = true;
  try {
    deletion.value = await yeuCauXoaTaiKhoanService.mine();
  } catch {
    deletion.value = null;
  } finally {
    deletionLoading.value = false;
  }
}
// Chuyển tab; tab "Xóa tài khoản" tải trạng thái yêu cầu xóa khi được mở.
function openTab(name) {
  tab.value = name;
  if (name === "delete") loadDeletion();
}
// Gửi yêu cầu xóa tài khoản (phải nhập mật khẩu và xác nhận đã hiểu hậu quả).
async function requestDeletion() {
  delSubmitted.value = true;
  if (delErrors.value.matKhau || delErrors.value.hieuRo) return;
  delBusy.value = true;
  delError.value = "";
  try {
    deletion.value = await yeuCauXoaTaiKhoanService.create(del.matKhau, del.lyDo.trim() || undefined);
    Object.assign(del, { lyDo: "", matKhau: "", hieuRo: false });
    delSubmitted.value = false;
    notify("Đã gửi yêu cầu xóa tài khoản. Vui lòng chờ quản trị viên duyệt.");
  } catch (e) {
    delError.value = errorMessage(e, "Không gửi được yêu cầu");
  } finally {
    delBusy.value = false;
  }
}
// Hủy yêu cầu xóa tài khoản đang chờ duyệt.
async function cancelDeletion() {
  delBusy.value = true;
  delError.value = "";
  try {
    deletion.value = await yeuCauXoaTaiKhoanService.cancelMine();
    notify("Đã rút lại yêu cầu xóa tài khoản");
  } catch (e) {
    delError.value = errorMessage(e);
  } finally {
    delBusy.value = false;
  }
}
// Định dạng ngày giờ ngắn kiểu Việt Nam.

// Ảnh đại diện
const MAX_AVATAR_BYTES = 2 * 1024 * 1024;
const AVATAR_TYPES = ["image/jpeg", "image/png", "image/webp", "image/gif"];
const avatarBusy = ref(false);
const avatarError = ref("");

// Người dùng chọn ảnh đại diện: kiểm tra định dạng, dung lượng rồi tải lên.
async function onAvatarSelected(event) {
  const file = event.target.files?.[0];
  event.target.value = "";
  if (!file) return;
  avatarError.value = "";
  if (!AVATAR_TYPES.includes(file.type)) {
    avatarError.value = "Chỉ nhận ảnh JPEG, PNG, WebP hoặc GIF.";
    return;
  }
  if (file.size > MAX_AVATAR_BYTES) {
    avatarError.value = "Ảnh vượt quá 2 MB.";
    return;
  }
  avatarBusy.value = true;
  try {
    const { anhDaiDien } = await authService.setAvatar(file);
    auth.account = { ...auth.account, anhDaiDien };
    notify("Đã cập nhật ảnh đại diện");
  } catch (e) {
    avatarError.value = errorMessage(e, "Không tải được ảnh đại diện");
  } finally {
    avatarBusy.value = false;
  }
}

// Xóa ảnh đại diện, quay về avatar chữ cái.
async function removeAvatar() {
  avatarBusy.value = true;
  avatarError.value = "";
  try {
    await authService.removeAvatar();
    auth.account = { ...auth.account, anhDaiDien: null };
    notify("Đã gỡ ảnh đại diện");
  } catch (e) {
    avatarError.value = errorMessage(e, "Không gỡ được ảnh đại diện");
  } finally {
    avatarBusy.value = false;
  }
}

// Đổi mật khẩu
const pw = reactive({ current: "", next: "", confirm: "" });
const pwSubmitted = ref(false);
const pwBusy = ref(false);
const pwError = ref("");
const pwErrors = computed(() => ({
  current: pw.current ? "" : "Hãy nhập mật khẩu hiện tại",
  next: passwordError(pw.next) || (pw.next && pw.next === pw.current ? "Mật khẩu mới phải khác mật khẩu hiện tại" : ""),
  confirm: !pw.confirm ? "Hãy nhập lại mật khẩu mới" : pw.confirm !== pw.next ? "Mật khẩu nhập lại không khớp" : ""
}));
const strength = computed(() => passwordStrength(pw.next));

// Đổi mật khẩu sau khi kiểm tra mật khẩu cũ, mật khẩu mới và ô nhập lại.
async function changePassword() {
  pwSubmitted.value = true;
  if (Object.values(pwErrors.value).some(Boolean)) return;
  pwBusy.value = true;
  pwError.value = "";
  try {
    await authService.changePassword(pw.current, pw.next);
    Object.assign(pw, { current: "", next: "", confirm: "" });
    pwSubmitted.value = false;
    notify("Đã đổi mật khẩu. Các thiết bị khác đã bị đăng xuất.");
  } catch (e) {
    pwError.value = errorMessage(e, "Không thể đổi mật khẩu");
  } finally {
    pwBusy.value = false;
  }
}
</script>

<template>
  <div>
    <PageHeader title="Tài khoản của tôi" subtitle="Hồ sơ cá nhân, ảnh đại diện, mật khẩu và yêu cầu xóa tài khoản." />
    <div class="row g-3">
      <div class="col-lg-4">
        <div class="card h-100">
          <div class="card-body text-center">
            <div class="avatar-edit mx-auto mb-2">
              <UserAvatar :src="auth.account?.anhDaiDien" :name="auth.account?.ten || auth.account?.email || ''" :size="104" />
              <span v-if="avatarBusy" class="avatar-busy" role="status" aria-label="Đang tải ảnh">
                <span class="spinner-border spinner-border-sm" aria-hidden="true"></span>
              </span>
            </div>
            <div class="d-flex justify-content-center gap-2 mb-2">
              <label class="btn btn-sm btn-outline-primary file-button mb-0" :class="{ disabled: avatarBusy }">
                <i class="bi bi-camera me-1" aria-hidden="true"></i>{{ auth.account?.anhDaiDien ? "Đổi ảnh" : "Tải ảnh lên" }}
                <input type="file" accept="image/jpeg,image/png,image/webp,image/gif" :disabled="avatarBusy"
                  aria-label="Chọn ảnh đại diện" @change="onAvatarSelected" />
              </label>
              <button v-if="auth.account?.anhDaiDien" type="button" class="btn btn-sm btn-outline-secondary" :disabled="avatarBusy" @click="removeAvatar">
                Gỡ ảnh
              </button>
            </div>
            <div class="form-text mt-0 mb-2">JPEG, PNG, WebP hoặc GIF, tối đa 2 MB.</div>
            <div v-if="avatarError" class="alert alert-danger py-1 px-2 small" role="alert">{{ avatarError }}</div>
            <div class="fw-semibold fs-5">{{ auth.account?.ten || "Chưa có tên" }}</div>
            <span class="badge text-bg-light border">{{ roleLabel[auth.account?.vaiTro] }}</span>
            <dl class="text-start small mt-3 mb-0">
              <dt class="text-muted fw-normal">Email đăng nhập</dt><dd>{{ auth.account?.email || "—" }}</dd>
              <dt class="text-muted fw-normal">Số điện thoại đăng nhập</dt><dd>{{ auth.account?.soDienThoai || "—" }}</dd>
              <template v-if="hoSo?.maDocGia"><dt class="text-muted fw-normal">Mã độc giả</dt><dd>{{ hoSo.maDocGia }}</dd></template>
              <template v-if="hoSo?.msnv"><dt class="text-muted fw-normal">Mã nhân viên</dt><dd>{{ hoSo.msnv }}</dd></template>
              <template v-if="hoSo?.chucVu"><dt class="text-muted fw-normal">Chức vụ</dt><dd>{{ hoSo.chucVu }}</dd></template>
            </dl>
          </div>
        </div>
      </div>
      <div class="col-lg-8">
        <div class="card">
          <div class="card-header bg-white">
            <ul class="nav nav-tabs card-header-tabs" role="tablist">
              <li class="nav-item" role="presentation">
                <button type="button" class="nav-link" :class="{ active: tab === 'info' }" role="tab"
                  :aria-selected="tab === 'info'" @click="openTab('info')">
                  <i class="bi bi-person-lines-fill me-1" aria-hidden="true"></i>Thông tin cá nhân
                </button>
              </li>
              <li class="nav-item" role="presentation">
                <button type="button" class="nav-link" :class="{ active: tab === 'password' }" role="tab"
                  :aria-selected="tab === 'password'" @click="openTab('password')">
                  <i class="bi bi-shield-lock me-1" aria-hidden="true"></i>Đổi mật khẩu
                </button>
              </li>
              <li v-if="canRequestDeletion" class="nav-item" role="presentation">
                <button type="button" class="nav-link" :class="{ active: tab === 'delete', 'text-danger': tab !== 'delete' }" role="tab"
                  :aria-selected="tab === 'delete'" @click="openTab('delete')">
                  <i class="bi bi-person-x me-1" aria-hidden="true"></i>Xóa tài khoản
                </button>
              </li>
            </ul>
          </div>
          <div class="card-body">
            <LoadState v-if="tab === 'info'" :loading="loading" :error="loadError" @retry="load">
              <div v-if="!hoSo" class="alert alert-info mb-0">
                Tài khoản quản trị này không gắn hồ sơ cá nhân. Bạn vẫn có thể đổi mật khẩu ở tab bên cạnh.
              </div>
              <form v-else novalidate class="row g-3" @submit.prevent="saveInfo">
                <template v-if="isReaderProfile">
                  <div class="col-sm-7">
                    <label for="hoLot" class="form-label">Họ và tên lót</label>
                    <input id="hoLot" v-model="info.hoLot" class="form-control" :class="{ 'is-invalid': showInfo('hoLot') }" maxlength="100" />
                    <div class="invalid-feedback">{{ infoErrors.hoLot }}</div>
                  </div>
                  <div class="col-sm-5">
                    <label for="ten" class="form-label">Tên</label>
                    <input id="ten" v-model="info.ten" class="form-control" :class="{ 'is-invalid': showInfo('ten') }" maxlength="50" />
                    <div class="invalid-feedback">{{ infoErrors.ten }}</div>
                  </div>
                  <div class="col-sm-6">
                    <label for="ngaySinh" class="form-label">Ngày sinh</label>
                    <input id="ngaySinh" v-model="info.ngaySinh" type="date" class="form-control" :max="toDateInput()"
                      :class="{ 'is-invalid': showInfo('ngaySinh') }" />
                    <div class="invalid-feedback">{{ infoErrors.ngaySinh }}</div>
                  </div>
                  <div class="col-sm-6">
                    <label for="phai" class="form-label">Giới tính</label>
                    <select id="phai" v-model="info.phai" class="form-select">
                      <option value="">— Không chọn —</option><option>Nam</option><option>Nữ</option><option>Khác</option>
                    </select>
                  </div>
                </template>
                <div v-else class="col-12">
                  <label for="hoTenNV" class="form-label">Họ tên</label>
                  <input id="hoTenNV" v-model="info.hoTenNV" class="form-control" :class="{ 'is-invalid': showInfo('hoTenNV') }" maxlength="100" />
                  <div class="invalid-feedback">{{ infoErrors.hoTenNV }}</div>
                </div>
                <div class="col-sm-6">
                  <label for="email" class="form-label">Email</label>
                  <input id="email" v-model="info.email" type="email" class="form-control" :class="{ 'is-invalid': showInfo('email') }" autocomplete="email" />
                  <div class="invalid-feedback">{{ infoErrors.email }}</div>
                </div>
                <div class="col-sm-6">
                  <label for="phone" class="form-label">Số điện thoại</label>
                  <input id="phone" v-model="info[phoneKey]" type="tel" class="form-control" :class="{ 'is-invalid': showInfo(phoneKey) }" autocomplete="tel" />
                  <div class="invalid-feedback">{{ infoErrors[phoneKey] }}</div>
                </div>
                <div class="col-12">
                  <label for="diaChi" class="form-label">Địa chỉ</label>
                  <input id="diaChi" v-model="info.diaChi" class="form-control" maxlength="300" autocomplete="street-address" />
                </div>
                <div class="col-12 form-text mt-1">Email và số điện thoại cũng là thông tin dùng để đăng nhập.</div>
                <div v-if="infoError" class="col-12"><div class="alert alert-danger py-2 mb-0" role="alert">{{ infoError }}</div></div>
                <div class="col-12 d-flex gap-2">
                  <button type="submit" class="btn btn-primary" :disabled="infoBusy">
                    <span v-if="infoBusy" class="spinner-border spinner-border-sm me-1" aria-hidden="true"></span>Lưu thay đổi
                  </button>
                  <button type="button" class="btn btn-outline-secondary" :disabled="infoBusy" @click="fillForm(); infoSubmitted = false">Hoàn tác</button>
                </div>
                <div v-if="hoSo?.updatedAt" class="col-12 small text-muted">Cập nhật lần cuối: {{ formatDate(hoSo.updatedAt) }}</div>
              </form>
            </LoadState>

            <div v-else-if="tab === 'delete'" style="max-width: 560px">
              <div v-if="deletionLoading" class="text-muted small">Đang tải…</div>
              <template v-else-if="deletion?.trangThai === 'choDuyet'">
                <div class="alert alert-warning">
                  <div class="fw-semibold"><i class="bi bi-hourglass-split me-1" aria-hidden="true"></i>Yêu cầu xóa tài khoản đang chờ quản trị viên duyệt</div>
                  <div class="small">Gửi lúc {{ formatDateTime(deletion.createdAt) }}<template v-if="deletion.lyDo"> · Lý do: {{ deletion.lyDo }}</template></div>
                </div>
                <div v-if="delError" class="alert alert-danger py-2" role="alert">{{ delError }}</div>
                <button type="button" class="btn btn-outline-secondary" :disabled="delBusy" @click="cancelDeletion">
                  <span v-if="delBusy" class="spinner-border spinner-border-sm me-1" aria-hidden="true"></span>Rút lại yêu cầu
                </button>
              </template>
              <template v-else>
                <div v-if="deletion?.trangThai === 'tuChoi'" class="alert alert-danger small">
                  Yêu cầu trước (gửi {{ formatDateTime(deletion.createdAt) }}) đã bị từ chối. Lý do: {{ deletion.ghiChuXuLy }}
                </div>
                <div class="alert alert-light border small">
                  <div class="fw-semibold mb-1">Trước khi gửi yêu cầu, lưu ý:</div>
                  <ul class="mb-0 ps-3">
                    <li>Quản trị viên sẽ xem xét và xóa tài khoản; bạn không thể đăng nhập lại sau khi tài khoản bị xóa.</li>
                    <li v-if="auth.isReader">Bạn cần trả hết sách đang mượn và thanh toán tiền phạt (nếu có). Các yêu cầu mượn đang chờ sẽ bị hủy.</li>
                    <li v-else>Các phiếu bạn đang phụ trách sẽ được bàn giao cho nhân viên khác.</li>
                    <li>Bạn có thể rút lại yêu cầu khi chưa được duyệt.</li>
                  </ul>
                </div>
                <form novalidate @submit.prevent="requestDeletion">
                  <div class="mb-3">
                    <label for="del-reason" class="form-label">Lý do (không bắt buộc)</label>
                    <textarea id="del-reason" v-model="del.lyDo" class="form-control" rows="3" maxlength="500"></textarea>
                  </div>
                  <div class="mb-3">
                    <label for="del-password" class="form-label">Mật khẩu hiện tại</label>
                    <PasswordInput id="del-password" v-model="del.matKhau" :invalid="delSubmitted && Boolean(delErrors.matKhau)">
                      <div class="invalid-feedback">{{ delErrors.matKhau }}</div>
                    </PasswordInput>
                  </div>
                  <div class="form-check mb-3">
                    <input id="del-confirm" v-model="del.hieuRo" class="form-check-input" type="checkbox"
                      :class="{ 'is-invalid': delSubmitted && delErrors.hieuRo }" />
                    <label for="del-confirm" class="form-check-label">Tôi hiểu tài khoản sẽ bị xóa vĩnh viễn sau khi được duyệt</label>
                    <div class="invalid-feedback">{{ delErrors.hieuRo }}</div>
                  </div>
                  <div v-if="delError" class="alert alert-danger py-2" role="alert">{{ delError }}</div>
                  <button type="submit" class="btn btn-danger" :disabled="delBusy">
                    <span v-if="delBusy" class="spinner-border spinner-border-sm me-1" aria-hidden="true"></span>Gửi yêu cầu xóa tài khoản
                  </button>
                </form>
              </template>
            </div>

            <form v-else novalidate style="max-width: 460px" @submit.prevent="changePassword">
              <div class="mb-3">
                <label for="pw-current" class="form-label">Mật khẩu hiện tại</label>
                <PasswordInput id="pw-current" v-model="pw.current" :invalid="pwSubmitted && Boolean(pwErrors.current)">
                  <div class="invalid-feedback">{{ pwErrors.current }}</div>
                </PasswordInput>
              </div>
              <div class="mb-3">
                <label for="pw-next" class="form-label">Mật khẩu mới</label>
                <PasswordInput id="pw-next" v-model="pw.next" autocomplete="new-password" :invalid="pwSubmitted && Boolean(pwErrors.next)">
                  <div class="invalid-feedback">{{ pwErrors.next }}</div>
                </PasswordInput>
                <div v-if="pw.next" class="mt-2">
                  <div class="progress" style="height: 6px" role="presentation">
                    <div class="progress-bar" :class="strength.cls" :style="{ width: `${(strength.score / 4) * 100}%` }"></div>
                  </div>
                  <div class="form-text">Độ mạnh: {{ strength.label }}</div>
                </div>
              </div>
              <div class="mb-3">
                <label for="pw-confirm" class="form-label">Nhập lại mật khẩu mới</label>
                <PasswordInput id="pw-confirm" v-model="pw.confirm" autocomplete="new-password" :invalid="pwSubmitted && Boolean(pwErrors.confirm)">
                  <div class="invalid-feedback">{{ pwErrors.confirm }}</div>
                </PasswordInput>
              </div>
              <div v-if="pwError" class="alert alert-danger py-2" role="alert">{{ pwError }}</div>
              <button type="submit" class="btn btn-primary" :disabled="pwBusy">
                <span v-if="pwBusy" class="spinner-border spinner-border-sm me-1" aria-hidden="true"></span>Đổi mật khẩu
              </button>
            </form>
          </div>
        </div>
      </div>
    </div>
  </div>
</template>
