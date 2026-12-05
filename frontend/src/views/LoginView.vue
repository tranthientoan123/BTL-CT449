<script setup>
import { computed, reactive, ref } from "vue";
import { useRoute, useRouter } from "vue-router";
import AuthCard from "../components/AuthCard.vue";
import PasswordInput from "../components/PasswordInput.vue";
import { homeRoute, login } from "../stores/auth";
import { errorMessage } from "../services/api";
import { isEmail, isPhone } from "../utils/validators";

// Đăng nhập bằng email hoặc số điện thoại; xong thì về trang trước đó (?next=) hoặc trang chủ theo vai trò.
const REMEMBER_KEY = "tvx.lastIdentifier";
const route = useRoute();
const router = useRouter();

// Định danh đã lưu khi chọn "Ghi nhớ đăng nhập" (localStorage có thể bị chặn nên phải bọc try/catch).
function storedIdentifier() {
  try { return localStorage.getItem(REMEMBER_KEY) || ""; } catch { return ""; }
}

const form = reactive({ identifier: storedIdentifier(), password: "", ghiNho: Boolean(storedIdentifier()) });
const touched = reactive({ identifier: false, password: false });
const busy = ref(false);
const error = ref("");

const notices = {
  dangKy: "Đăng ký thành công.",
  datLai: "Đã đặt lại mật khẩu. Hãy đăng nhập bằng mật khẩu mới.",
  hetPhien: "Phiên đăng nhập đã hết hạn, vui lòng đăng nhập lại.",
  dangXuat: "Bạn đã đăng xuất."
};
const notice = computed(() => notices[route.query.tb] || "");

const errors = computed(() => ({
  identifier: !form.identifier.trim()
    ? "Hãy nhập email hoặc số điện thoại"
    : form.identifier.includes("@")
      ? (isEmail(form.identifier) ? "" : "Email không hợp lệ")
      : (isPhone(form.identifier) ? "" : "Số điện thoại không hợp lệ"),
  password: form.password ? "" : "Hãy nhập mật khẩu"
}));
// Chỉ hiện lỗi của trường sau khi người dùng đã chạm vào trường đó.
const show = field => touched[field] && errors.value[field];

// Đăng nhập, lưu hoặc xóa định danh đã ghi nhớ, rồi về trang trước đó (hoặc trang chủ theo vai trò).
async function onSubmit() {
  touched.identifier = touched.password = true;
  if (errors.value.identifier || errors.value.password) return;
  busy.value = true;
  error.value = "";
  try {
    const account = await login(form.identifier.trim(), form.password, form.ghiNho);
    try {
      if (form.ghiNho) localStorage.setItem(REMEMBER_KEY, form.identifier.trim());
      else localStorage.removeItem(REMEMBER_KEY);
    } catch { /* trình duyệt chặn lưu trữ: bỏ qua */ }
    const next = typeof route.query.next === "string" && route.query.next.startsWith("/") ? route.query.next : null;
    router.replace(next || homeRoute(account));
  } catch (e) {
    error.value = errorMessage(e, "Không thể đăng nhập");
    form.password = "";
  } finally {
    busy.value = false;
  }
}
</script>

<template>
  <AuthCard title="Đăng nhập" subtitle="Dành cho độc giả, thủ thư và quản trị viên">
    <div v-if="notice" class="alert alert-success py-2" role="status">{{ notice }}</div>
    <form novalidate @submit.prevent="onSubmit">
      <div class="mb-3">
        <label for="identifier" class="form-label">Email hoặc số điện thoại</label>
        <input id="identifier" v-model="form.identifier" class="form-control" :class="{ 'is-invalid': show('identifier') }"
          autocomplete="username" inputmode="email" autofocus aria-describedby="identifier-error"
          :aria-invalid="Boolean(show('identifier'))" @blur="touched.identifier = true" />
        <div id="identifier-error" class="invalid-feedback">{{ errors.identifier }}</div>
      </div>
      <div class="mb-3">
        <div class="d-flex justify-content-between align-items-baseline">
          <label for="password" class="form-label">Mật khẩu</label>
          <router-link to="/quen-mat-khau" class="small">Quên mật khẩu?</router-link>
        </div>
        <PasswordInput id="password" v-model="form.password" :invalid="Boolean(show('password'))"
          describedby="password-error" @blur="touched.password = true">
          <div id="password-error" class="invalid-feedback">{{ errors.password }}</div>
        </PasswordInput>
      </div>
      <div class="form-check mb-3">
        <input id="remember" v-model="form.ghiNho" class="form-check-input" type="checkbox" />
        <label class="form-check-label" for="remember">Ghi nhớ đăng nhập</label>
        <div class="form-text">Giữ đăng nhập 30 ngày trên thiết bị này. Không chọn trên máy dùng chung.</div>
      </div>
      <div v-if="error" class="alert alert-danger py-2" role="alert">{{ error }}</div>
      <button type="submit" class="btn btn-primary w-100" :disabled="busy">
        <span v-if="busy" class="spinner-border spinner-border-sm me-1" aria-hidden="true"></span>Đăng nhập
      </button>
    </form>
    <p class="text-center small mt-4 mb-0">
      Chưa có tài khoản độc giả? <router-link to="/dang-ky">Đăng ký ngay</router-link>
    </p>
  </AuthCard>
</template>
