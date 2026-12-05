<script setup>
import { computed, ref } from "vue";
import CatalogPage from "../components/CatalogPage.vue";
import BaseModal from "../components/BaseModal.vue";
import { nhanVienService } from "../services/resources";
import { errorMessage } from "../services/api";
import { nhanVienFields } from "../config/fields";
import { notify } from "../stores/toast";
import { auth } from "../stores/auth";

// Quản lý nhân viên (admin): hồ sơ và tài khoản; xóa nhân viên còn phụ trách phiếu thì chọn người nhận bàn giao.
const page = ref(null);
const columns = [
  { label: "Mã nhân viên", value: n => n.msnv, class: "text-nowrap" },
  { label: "Họ tên", value: n => n.hoTenNV },
  { label: "Chức vụ", value: n => n.chucVu || "—" },
  { label: "Điện thoại", value: n => n.soDienThoai || "—", class: "text-nowrap" }
];
// Không điền sẵn mật khẩu; backend cũng không trả trường này.
const toForm = n => ({
  hoTenNV: n.hoTenNV, chucVu: n.chucVu || "", soDienThoai: n.soDienThoai || "",
  email: n.email || "", diaChi: n.diaChi || "", password: ""
});
// Trang này chỉ quản lý chức vụ; không gửi vai trò nên tài khoản mới là thủ thư, tài khoản cũ giữ nguyên quyền.
function save(v, item) {
  const data = {
    hoTenNV: v.hoTenNV, chucVu: v.chucVu, soDienThoai: v.soDienThoai, email: v.email, diaChi: v.diaChi
  };
  if (v.password) data.password = v.password;
  return item ? nhanVienService.update(item._id, data) : nhanVienService.create(data);
}
// Các dòng hiển thị trong hộp thoại chi tiết nhân viên.
const detailRows = n => [
  { label: "Mã nhân viên", value: n.msnv },
  { label: "Họ tên", value: n.hoTenNV },
  { label: "Chức vụ", value: n.chucVu },
  { label: "Điện thoại", value: n.soDienThoai },
  { label: "Email", value: n.email },
  { label: "Địa chỉ", value: n.diaChi },
  { label: "Tài khoản", value: n.taiKhoanHoatDong ? "Đang hoạt động" : "Đã khóa" }
];

// Luồng xóa: xác nhận → DELETE (body rỗng) → nếu 409 REPLACEMENT_REQUIRED thì chọn người thay thế → DELETE lần 2.
const target = ref(null);
const step = ref("confirm"); // "confirm" | "replace"
const replaceCount = ref(0);
const replacementId = ref("");
const busy = ref(false);
const error = ref("");

const replacementOptions = computed(() =>
  (page.value?.items || []).filter(n => n._id !== target.value?._id)
);

// Mở hộp thoại xóa nhân viên, bắt đầu từ bước xác nhận.
function startDelete(item) {
  target.value = item;
  step.value = "confirm";
  replacementId.value = "";
  error.value = "";
}
// Đóng hộp thoại xóa (không cho đóng khi đang gửi).
function closeDelete() {
  if (busy.value) return;
  target.value = null;
}
// Xóa nhân viên. Nếu server báo còn phiếu phụ trách thì chuyển sang bước chọn nhân viên thay thế.
async function sendDelete() {
  if (step.value === "replace" && !replacementId.value) return (error.value = "Hãy chọn nhân viên thay thế");
  busy.value = true;
  error.value = "";
  try {
    await nhanVienService.remove(target.value._id, step.value === "replace" ? replacementId.value : undefined);
    notify(step.value === "replace" ? `Đã bàn giao ${replaceCount.value} phiếu và xóa nhân viên` : "Đã xóa nhân viên");
    target.value = null;
    page.value.reload();
  } catch (e) {
    const res = e.response;
    if (res?.status === 409 && res.data?.code === "REPLACEMENT_REQUIRED" && step.value === "confirm") {
      replaceCount.value = res.data.count;
      step.value = "replace";
    } else {
      error.value = errorMessage(e, "Không thể xóa nhân viên");
    }
  } finally {
    busy.value = false;
  }
}
</script>

<template>
  <div v-if="!auth.isAdmin" class="alert alert-warning">
    <i class="bi bi-lock me-1" aria-hidden="true"></i>Chỉ quản trị viên mới được xem và quản lý nhân viên.
  </div>
  <CatalogPage v-else ref="page" title="Nhân viên" item-name="nhân viên" add-label="Thêm nhân viên"
    search-placeholder="Tìm theo mã, họ tên hoặc điện thoại" :load="nhanVienService.list" :columns="columns"
    :search-text="n => `${n.msnv} ${n.hoTenNV} ${n.soDienThoai || ''}`" :fields="nhanVienFields" :to-form="toForm"
    :save="save" :detail-rows="detailRows" :item-label="n => `${n.msnv} – ${n.hoTenNV}`" @request-delete="startDelete" />

  <BaseModal v-if="target" title="Xóa nhân viên" :close-disabled="busy" @close="closeDelete">
    <template v-if="step === 'confirm'">
      <p class="mb-0">Bạn có chắc muốn xóa nhân viên <strong>{{ target.msnv }} – {{ target.hoTenNV }}</strong>?
        Tài khoản đăng nhập của người này cũng bị xóa.</p>
    </template>
    <template v-else>
      <div class="alert alert-warning py-2">
        Nhân viên này đang phụ trách <strong>{{ replaceCount }}</strong> phiếu chưa trả. Hãy chọn người nhận bàn giao.
      </div>
      <label for="replacement" class="form-label">Nhân viên thay thế</label>
      <select id="replacement" v-model="replacementId" class="form-select" required>
        <option value="">— Chọn nhân viên —</option>
        <option v-for="n in replacementOptions" :key="n._id" :value="n._id">{{ n.msnv }} – {{ n.hoTenNV }}</option>
      </select>
    </template>
    <div v-if="error" class="alert alert-danger mt-3 mb-0 py-2" role="alert">{{ error }}</div>
    <template #footer>
      <button type="button" class="btn btn-outline-secondary" :disabled="busy" @click="closeDelete">Hủy</button>
      <button type="button" class="btn btn-danger" :disabled="busy" @click="sendDelete">
        <span v-if="busy" class="spinner-border spinner-border-sm me-1" aria-hidden="true"></span>
        {{ step === "replace" ? "Bàn giao và xóa" : "Xóa" }}
      </button>
    </template>
  </BaseModal>
</template>
