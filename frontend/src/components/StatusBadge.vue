<script setup>
import { computed } from "vue";
import { STATUS } from "../utils/loanStatus";

// Nhãn trạng thái phiếu mượn (màu, biểu tượng, chữ) lấy từ utils/loanStatus.js.
const props = defineProps({ status: { type: String, required: true } });
const info = computed(() => STATUS[props.status] || { label: props.status, cls: "badge-gray" });
</script>

<template>
  <!-- Trạng thái luôn có chữ; chấm màu chỉ để hỗ trợ nhận biết nhanh -->
  <span class="status-badge" :class="info.cls"><span class="dot" aria-hidden="true"></span>{{ info.label }}</span>
</template>
