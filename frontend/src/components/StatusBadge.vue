<script setup>
import { computed } from "vue";
import { STATUS } from "../utils/loanStatus";

const props = defineProps({ status: { type: String, required: true } });
const info = computed(() => STATUS[props.status] || { label: props.status, cls: "badge-gray" });
</script>

<template>
  <span class="status-badge" :class="info.cls"><span class="dot" aria-hidden="true"></span>{{ info.label }}</span>
</template>
