<script setup>
// Hàng nút lọc dạng chip dùng chung cho các trang danh sách. "Tất cả" (giá trị rỗng) luôn đứng đầu;
// trên điện thoại hàng nút cuộn ngang thay vì xuống nhiều dòng (lớp filter-scroll).
defineProps({
  modelValue: { type: String, default: "" },
  total: { type: Number, default: 0 },          // số mục khi chọn "Tất cả"
  options: { type: Array, required: true },     // [{ value, label, count }]
  label: { type: String, default: "Lọc theo trạng thái" }
});
const emit = defineEmits(["update:modelValue"]);
</script>

<template>
  <div class="d-flex flex-wrap gap-2 mb-3 filter-scroll" role="group" :aria-label="label">
    <button type="button" class="btn btn-sm" :class="!modelValue ? 'btn-primary' : 'btn-outline-secondary'"
      :aria-pressed="!modelValue" @click="emit('update:modelValue', '')">Tất cả ({{ total }})</button>
    <button v-for="o in options" :key="o.value" type="button" class="btn btn-sm"
      :class="modelValue === o.value ? 'btn-primary' : 'btn-outline-secondary'" :aria-pressed="modelValue === o.value"
      @click="emit('update:modelValue', o.value)">{{ o.label }} ({{ o.count || 0 }})</button>
  </div>
</template>
