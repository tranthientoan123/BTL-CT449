<script setup>
import { computed } from "vue";

// Biểu đồ thanh ngang (HTML): mỗi dòng là một mục với tên, thanh dài theo giá trị và số ở cuối.
// Dùng HTML thay SVG để tên dài (vd. "Khoa học viễn tưởng – Kỳ ảo") tự xuống dòng, không bị cắt.
const props = defineProps({
  // [{ label, value, note? }] — note: dòng chú thích nhỏ dưới tên (vd. số đầu sách)
  items: { type: Array, required: true },
  unit: { type: String, default: "" },
  ariaLabel: { type: String, default: "Biểu đồ thanh" }
});

const max = computed(() => Math.max(1, ...props.items.map(i => i.value)));
// Độ dài thanh theo phần trăm của giá trị lớn nhất; giá trị 0 vẫn hiện một vạch mảnh để thấy hàng.
const width = value => `${Math.max(value ? 2 : 0, (value / max.value) * 100)}%`;
</script>

<template>
  <ul class="category-bars" :aria-label="ariaLabel">
    <li v-for="item in items" :key="item.label" class="category-row" :title="`${item.label}: ${item.value} ${unit}`.trim()">
      <span class="category-name">
        <span class="d-block text-truncate">{{ item.label }}</span>
        <span v-if="item.note" class="d-block small text-muted">{{ item.note }}</span>
      </span>
      <span class="category-track" aria-hidden="true"><span class="category-fill" :style="{ width: width(item.value) }"></span></span>
      <span class="category-value">{{ item.value }}<span class="visually-hidden"> {{ unit }}</span></span>
    </li>
  </ul>
</template>
