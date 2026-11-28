<script setup>
// Logo: cuốn sách mở hai màu (xanh ngọc / xanh lá–vàng) và các ô "điểm ảnh" bay ra.
// onLight: dùng trên nền sáng (nét viền chính màu xanh tím than thay cho màu trắng).
const props = defineProps({
  size: { type: Number, default: 76 },
  onLight: { type: Boolean, default: false }
});
const stroke = props.onLight ? "#1c1745" : "#ffffff";
</script>

<template>
  <svg :width="size" :height="Math.round(size * 0.72)" viewBox="0 0 110 80" role="img" aria-label="Logo thư viện">
    <defs>
      <linearGradient id="logo-left" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0" stop-color="#5eead4" />
        <stop offset="1" stop-color="#1fb5d1" />
      </linearGradient>
      <linearGradient id="logo-right" x1="0" y1="0" x2="1" y2="1">
        <stop offset="0" stop-color="#8fd12f" />
        <stop offset="1" stop-color="#f6c445" />
      </linearGradient>
    </defs>
    <!-- Trang trái -->
    <path d="M8 16 C23 9 40 10 53 20 L53 74 C40 65 23 64 8 70 Z" fill="url(#logo-left)" opacity=".28" />
    <path d="M8 16 C23 9 40 10 53 20 L53 74 C40 65 23 64 8 70 Z" fill="none" :stroke="stroke" stroke-width="5" stroke-linejoin="round" />
    <path d="M17 22 L17 62 M26 19 L26 60" stroke="url(#logo-left)" stroke-width="4.5" stroke-linecap="round" />
    <!-- Trang phải -->
    <path d="M102 16 C87 9 70 10 57 20 L57 74 C70 65 87 64 102 70 Z" fill="url(#logo-right)" opacity=".22" />
    <path d="M102 16 C87 9 70 10 57 20 L57 74 C70 65 87 64 102 70 Z" fill="none" stroke="#1fd1c6" stroke-width="5" stroke-linejoin="round" />
    <path d="M66 26 C74 22 82 22 90 25" stroke="url(#logo-right)" stroke-width="4" stroke-linecap="round" fill="none" />
    <path d="M66 36 C74 32 82 32 90 35" stroke="url(#logo-right)" stroke-width="4" stroke-linecap="round" fill="none" opacity=".8" />
    <!-- Điểm ảnh -->
    <rect x="80" y="3" width="8" height="8" rx="1.5" fill="#1fd1c6" />
    <rect x="91" y="9" width="6" height="6" rx="1.2" fill="#8fd12f" />
    <rect x="99" y="1" width="5" height="5" rx="1" fill="#f472b6" />
    <rect x="89" y="-2" width="4" height="4" rx="1" fill="#f6c445" />
    <rect x="104" y="10" width="4" height="4" rx="1" fill="#a78bfa" />
  </svg>
</template>
