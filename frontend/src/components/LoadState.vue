<script setup>
// Phân biệt rõ 3 trạng thái: đang tải, lỗi tải dữ liệu, danh sách trống.
defineProps({
  loading: Boolean,
  error: { type: String, default: "" },
  empty: Boolean,
  emptyText: { type: String, default: "Chưa có dữ liệu" }
});
const emit = defineEmits(["retry"]);
</script>

<template>
  <div v-if="loading" class="text-center text-muted py-5" role="status">
    <div class="spinner-border text-primary mb-2" aria-hidden="true"></div>
    <div>Đang tải dữ liệu…</div>
  </div>
  <div v-else-if="error" class="alert alert-danger d-flex flex-wrap align-items-center gap-2 m-3" role="alert">
    <i class="bi bi-exclamation-octagon" aria-hidden="true"></i>
    <span class="me-auto">Không tải được dữ liệu: {{ error }}</span>
    <button type="button" class="btn btn-sm btn-outline-danger" @click="emit('retry')">Thử lại</button>
  </div>
  <div v-else-if="empty" class="text-center text-muted py-5">
    <i class="bi bi-inbox fs-2 d-block mb-2" aria-hidden="true"></i>{{ emptyText }}
  </div>
  <slot v-else />
</template>
