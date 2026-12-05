<script setup>
import { onBeforeUnmount, watch } from "vue";
import { claimPageSearch, pageSearch, releasePageSearch } from "../stores/pageSearch";

// Đầu trang dùng chung cho mọi trang: tiêu đề (+ dòng mô tả), các điều khiển phụ (slot extra) và nút chính bên phải.
// Nút chính là nút bấm (sự kiện action) hoặc liên kết sang trang khác (actionTo).
const props = defineProps({
  title: { type: String, required: true },
  subtitle: { type: String, default: "" },
  search: { type: String, default: null },
  searchPlaceholder: { type: String, default: "Tìm kiếm…" },
  actionLabel: { type: String, default: "" },
  actionIcon: { type: String, default: "bi-plus-lg" },
  actionTo: { type: [String, Object], default: null }
});
const emit = defineEmits(["update:search", "action"]);

// Trang có tìm kiếm thì dùng ô tìm kiếm trên thanh trên cùng (không vẽ thêm ô thứ hai).
if (props.search !== null) {
  const id = claimPageSearch(props.searchPlaceholder, props.search);
  const isMine = () => pageSearch.owner === id;
  watch(() => pageSearch.value, value => { if (isMine() && value !== props.search) emit("update:search", value); });
  watch(() => props.search, value => { if (isMine() && value !== pageSearch.value) pageSearch.value = value || ""; });
  watch(() => props.searchPlaceholder, value => { if (isMine()) pageSearch.placeholder = value; });
  onBeforeUnmount(() => releasePageSearch(id));
}
</script>

<template>
  <div class="page-header">
    <div class="me-auto min-w-0">
      <h1 class="page-title mb-0">{{ title }}</h1>
      <p v-if="subtitle || $slots.subtitle" class="page-subtitle mb-0"><slot name="subtitle">{{ subtitle }}</slot></p>
    </div>
    <slot name="extra" />
    <router-link v-if="actionLabel && actionTo" :to="actionTo" class="btn btn-primary">
      <i class="bi me-1" :class="actionIcon" aria-hidden="true"></i>{{ actionLabel }}
    </router-link>
    <button v-else-if="actionLabel" type="button" class="btn btn-primary" @click="emit('action')">
      <i class="bi me-1" :class="actionIcon" aria-hidden="true"></i>{{ actionLabel }}
    </button>
  </div>
</template>
