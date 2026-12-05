<script setup>
import { computed, onMounted, reactive, ref } from "vue";
import { useRoute, useRouter } from "vue-router";
import AuthCard from "../components/AuthCard.vue";
import PasswordInput from "../components/PasswordInput.vue";
import { authService } from "../services/resources";
import { errorMessage } from "../services/api";
import { passwordError, passwordStrength } from "../utils/validators";

// Đặt lại mật khẩu từ liên kết trong email (?token=): kiểm tra liên kết rồi nhập mật khẩu mới.
const route = useRoute();
const router = useRouter();
const token = typeof route.query.token === "string" ? route.query.token : "";
const status = ref("checking"); // checking | valid | invalid
const form = reactive({ password: "", confirm: "" });
const submitted = ref(false);
const busy = ref(false);
const error = ref("");

onMounted(async () => {
  if (!token) return (status.value = "invalid");
  try {
    await authService.checkResetToken(token);
    status.value = "valid";
  } catch {
    status.value = "invalid";
  }
});

const errors = computed(() => ({
  password: passwordError(form.password),
  confirm: !form.confirm ? "Hãy nhập lại mật khẩu" : form.confirm !== form.password ? "Mật khẩu nhập lại không khớp" : ""
}));
const strength = computed(() => passwordStrength(form.password));

// Đặt mật khẩu mới bằng token trong liên kết email.
async function onSubmit() {
  submitted.value = true;
  if (errors.value.password || errors.value.confirm) return;
  busy.value = true;
  error.value = "";
  try {
    await authService.resetPassword(token, form.password);
    router.replace({ path: "/dang-nhap", query: { tb: "datLai" } });
  } catch (e) {
    error.value = errorMessage(e, "Không thể đặt lại mật khẩu");
  } finally {
    busy.value = false;
  }
}
</script>

<template>
  <AuthCard title="Đặt lại mật khẩu">
    <div v-if="status === 'checking'" class="text-center text-muted py-3" role="status">
      <div class="spinner-border text-primary" aria-hidden="true"></div>
      <div class="mt-2">Đang kiểm tra liên kết…</div>
    </div>
    <div v-else-if="status === 'invalid'" class="text-center">
      <i class="bi bi-link-45deg fs-1 text-danger" aria-hidden="true"></i>
      <p class="mt-2">Liên kết đặt lại mật khẩu không hợp lệ hoặc đã hết hạn (hiệu lực 30 phút, dùng một lần).</p>
      <router-link to="/quen-mat-khau" class="btn btn-primary">Gửi lại liên kết mới</router-link>
    </div>
    <form v-else novalidate @submit.prevent="onSubmit">
      <div class="mb-3">
        <label for="password" class="form-label">Mật khẩu mới</label>
        <PasswordInput id="password" v-model="form.password" autocomplete="new-password"
          :invalid="submitted && Boolean(errors.password)">
          <div class="invalid-feedback">{{ errors.password }}</div>
        </PasswordInput>
        <div v-if="form.password" class="mt-2">
          <div class="progress" style="height: 6px" role="presentation">
            <div class="progress-bar" :class="strength.cls" :style="{ width: `${(strength.score / 4) * 100}%` }"></div>
          </div>
          <div class="form-text">Độ mạnh: {{ strength.label }}</div>
        </div>
      </div>
      <div class="mb-3">
        <label for="confirm" class="form-label">Nhập lại mật khẩu mới</label>
        <PasswordInput id="confirm" v-model="form.confirm" autocomplete="new-password"
          :invalid="submitted && Boolean(errors.confirm)">
          <div class="invalid-feedback">{{ errors.confirm }}</div>
        </PasswordInput>
      </div>
      <div v-if="error" class="alert alert-danger py-2" role="alert">{{ error }}</div>
      <button type="submit" class="btn btn-primary w-100" :disabled="busy">
        <span v-if="busy" class="spinner-border spinner-border-sm me-1" aria-hidden="true"></span>Đặt mật khẩu mới
      </button>
      <p class="form-text mt-3 mb-0">Sau khi đặt lại, mọi thiết bị đang đăng nhập tài khoản này sẽ bị đăng xuất.</p>
    </form>
  </AuthCard>
</template>
