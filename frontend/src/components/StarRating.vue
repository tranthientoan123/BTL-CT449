<script setup>
import { computed } from "vue";

// Hiển thị số sao (có nửa sao khi là số thập phân) hoặc cho chọn số sao 1–5 (editable).
const props = defineProps({
  value: { type: Number, default: 0 },
  editable: { type: Boolean, default: false },
  label: { type: String, default: "Số sao" } // tên nhóm lựa chọn cho trình đọc màn hình
});
const emit = defineEmits(["update:value"]);

// Mỗi ngôi sao: đầy, nửa hoặc rỗng theo giá trị hiện tại.
const icons = computed(() => [1, 2, 3, 4, 5].map(n =>
  props.value >= n ? "bi-star-fill" : props.value >= n - 0.5 ? "bi-star-half" : "bi-star"
));
</script>

<template>
  <div v-if="editable" class="star-rating editable" role="radiogroup" :aria-label="label">
    <button v-for="n in 5" :key="n" type="button" class="star-btn" role="radio" :aria-checked="value === n"
      :aria-label="`${n} sao`" :title="`${n} sao`" @click="emit('update:value', n)">
      <i class="bi" :class="value >= n ? 'bi-star-fill' : 'bi-star'" aria-hidden="true"></i>
    </button>
  </div>
  <span v-else class="star-rating" role="img" :aria-label="`${value} trên 5 sao`">
    <i v-for="(icon, i) in icons" :key="i" class="bi" :class="icon" aria-hidden="true"></i>
  </span>
</template>
