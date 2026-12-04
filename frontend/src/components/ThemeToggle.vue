<script setup>
import { computed } from "vue";
import { cycleTheme, theme } from "../stores/theme";

// Nút đổi giao diện sáng / tối. Mỗi lần bấm chuyển: Theo máy → Sáng → Tối.
// buttonClass: lớp của nút theo nơi đặt (thanh menu độc giả hoặc thanh trên của quản trị).
defineProps({
  buttonClass: { type: String, default: "btn-icon" }
});

const INFO = {
  auto: { icon: "bi-circle-half", label: "Giao diện: theo máy" },
  light: { icon: "bi-sun", label: "Giao diện: sáng" },
  dark: { icon: "bi-moon-stars", label: "Giao diện: tối" }
};
const info = computed(() => INFO[theme.mode]);
</script>

<template>
  <button type="button" :class="buttonClass" :title="`${info.label} (bấm để đổi)`" :aria-label="`${info.label}, bấm để đổi`" @click="cycleTheme">
    <i class="bi" :class="info.icon" aria-hidden="true"></i>
  </button>
</template>
