<script setup>
import LogoMark from "./LogoMark.vue";

// Khung chung cho các trang đăng nhập, đăng ký, quên/đặt lại mật khẩu.
defineProps({
  title: { type: String, required: true },
  subtitle: { type: String, default: "" },
  wide: { type: Boolean, default: false }
});
</script>

<template>
  <div class="auth-page min-vh-100 d-flex align-items-center justify-content-center p-3">
    <div class="card shadow-sm auth-card" :class="{ wide }">
      <div class="card-body p-4 p-sm-5">
        <router-link to="/dang-nhap" class="d-block text-center text-decoration-none mb-4">
          <LogoMark :size="72" on-light />
          <div class="auth-brand fw-bold fs-5 mt-1" style="letter-spacing: .04em">THƯ VIỆN</div>
        </router-link>
        <h1 class="h4 text-center mb-1">{{ title }}</h1>
        <p v-if="subtitle" class="text-muted text-center small mb-4">{{ subtitle }}</p>
        <slot />
      </div>
    </div>
  </div>
</template>
