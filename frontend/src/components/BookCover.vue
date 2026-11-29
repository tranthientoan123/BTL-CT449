<script setup>
import { computed, ref, watch } from "vue";
import { assetUrl } from "../services/api";

// Ảnh bìa sách tỉ lệ 2:3. Không có ảnh hoặc ảnh lỗi thì hiện bìa màu với chữ cái đầu của tên sách.
const props = defineProps({
  src: { type: String, default: null },
  title: { type: String, default: "" },
  // xs: trong bảng / danh sách nhỏ; sm: ô chọn sách; md: thẻ chi tiết; fill: rộng theo khung chứa
  size: { type: String, default: "fill" }
});

const broken = ref(false);
watch(() => props.src, () => { broken.value = false; });

const PALETTES = [
  ["#2d1d70", "#7c5cfa"], ["#0f766e", "#1fd1c6"], ["#9d174d", "#f472b6"], ["#1e3a8a", "#60a5fa"],
  ["#3f6212", "#a3e635"], ["#9a3412", "#fb923c"], ["#4c1d95", "#c084fc"], ["#134e4a", "#5eead4"]
];
const fallbackStyle = computed(() => {
  let hash = 0;
  for (const ch of props.title) hash = (hash * 31 + ch.codePointAt(0)) >>> 0;
  const [dark, light] = PALETTES[hash % PALETTES.length];
  return { background: `linear-gradient(135deg, ${dark}, ${light})` };
});
const initial = computed(() => (props.title.trim()[0] || "?").toUpperCase());
</script>

<template>
  <span class="book-cover" :class="`book-cover-${size}`">
    <img v-if="src && !broken" :src="assetUrl(src)" :alt="title ? `Bìa sách ${title}` : 'Ảnh bìa sách'" loading="lazy" @error="broken = true" />
    <span v-else class="book-cover-fallback" :style="fallbackStyle" role="img" :aria-label="title ? `Chưa có ảnh bìa: ${title}` : 'Chưa có ảnh bìa'">
      <span class="book-cover-initial">{{ initial }}</span>
    </span>
  </span>
</template>
