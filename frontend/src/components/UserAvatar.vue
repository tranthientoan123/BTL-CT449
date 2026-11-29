<script setup>
import { computed, ref, watch } from "vue";
import { assetUrl } from "../services/api";

// Ảnh đại diện tròn; chưa có ảnh (hoặc ảnh lỗi) thì hiện chữ cái đầu của tên.
const props = defineProps({
  src: { type: String, default: null },
  name: { type: String, default: "" },
  size: { type: Number, default: 32 }
});

const failed = ref(false);
watch(() => props.src, () => { failed.value = false; });

const initial = computed(() => (props.name || "?").trim().charAt(0).toUpperCase() || "?");
const style = computed(() => ({
  width: `${props.size}px`,
  height: `${props.size}px`,
  fontSize: `${Math.round(props.size * 0.42)}px`
}));
</script>

<template>
  <img v-if="src && !failed" :src="assetUrl(src)" :alt="`Ảnh đại diện ${name}`" class="user-avatar" :style="style" @error="failed = true" />
  <span v-else class="user-avatar user-avatar-initial" :style="style" aria-hidden="true">{{ initial }}</span>
</template>
