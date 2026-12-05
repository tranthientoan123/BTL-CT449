<script setup>
import { ref } from "vue";
import AuthCard from "../components/AuthCard.vue";
import { authService } from "../services/resources";
import { errorMessage } from "../services/api";
import { isEmail } from "../utils/validators";

// Quên mật khẩu: nhập email để nhận liên kết đặt lại mật khẩu.
const email = ref("");
const touched = ref(false);
const busy = ref(false);
const error = ref("");
const sentMessage = ref("");

// Lỗi của ô email, chuỗi rỗng nếu hợp lệ.
const emailError = () => (!email.value.trim() ? "Hãy nhập email" : isEmail(email.value) ? "" : "Email không hợp lệ");

// Gửi yêu cầu nhận liên kết đặt lại mật khẩu qua email.
async function onSubmit() {
  touched.value = true;
  if (emailError()) return;
  busy.value = true;
  error.value = "";
  try {
    const { message } = await authService.forgotPassword(email.value.trim());
    sentMessage.value = message;
  } catch (e) {
    error.value = errorMessage(e, "Không thể gửi yêu cầu");
  } finally {
    busy.value = false;
  }
}
</script>

<template>
  <AuthCard title="Quên mật khẩu" subtitle="Nhập email đã đăng ký, chúng tôi sẽ gửi liên kết đặt lại mật khẩu">
    <div v-if="sentMessage" class="text-center">
      <i class="bi bi-envelope-check fs-1 text-success" aria-hidden="true"></i>
      <p class="mt-2" role="status">{{ sentMessage }}</p>
      <p class="small text-muted">Không thấy email? Hãy kiểm tra thư mục Spam hoặc gửi lại sau vài phút.</p>
      <button type="button" class="btn btn-outline-secondary btn-sm" @click="sentMessage = ''">Gửi lại</button>
    </div>
    <form v-else novalidate @submit.prevent="onSubmit">
      <div class="mb-3">
        <label for="email" class="form-label">Email</label>
        <input id="email" v-model="email" type="email" class="form-control" autocomplete="email" autofocus
          :class="{ 'is-invalid': touched && emailError() }" @blur="touched = true" />
        <div class="invalid-feedback">{{ emailError() }}</div>
      </div>
      <div v-if="error" class="alert alert-danger py-2" role="alert">{{ error }}</div>
      <button type="submit" class="btn btn-primary w-100" :disabled="busy">
        <span v-if="busy" class="spinner-border spinner-border-sm me-1" aria-hidden="true"></span>Gửi liên kết đặt lại
      </button>
      <p class="form-text mt-3 mb-0">
        Tài khoản chỉ đăng ký bằng số điện thoại? Hãy liên hệ thủ thư để được đặt lại mật khẩu.
      </p>
    </form>
    <p class="text-center small mt-4 mb-0"><router-link to="/dang-nhap"><i class="bi bi-arrow-left" aria-hidden="true"></i> Quay lại đăng nhập</router-link></p>
  </AuthCard>
</template>
