<script setup>
// Phân biệt rõ 3 trạng thái: đang tải, lỗi tải dữ liệu, danh sách trống — cùng một kiểu hiển thị ở mọi trang.
// Ô trống: biểu tượng trong vòng tròn + câu thông báo + (tùy chọn) nút gợi ý qua slot "empty-action".
defineProps({
  loading: Boolean,
  error: { type: String, default: "" },
  empty: Boolean,
  emptyText: { type: String, default: "Chưa có dữ liệu" },
  emptyIcon: { type: String, default: "bi-inbox" }
});
const emit = defineEmits(["retry"]);
</script>

<template>
  <div v-if="loading" class="state-box" role="status">
    <div class="spinner-border text-primary" aria-hidden="true"></div>
    <div class="text-muted">Đang tải dữ liệu…</div>
  </div>
  <div v-else-if="error" class="state-box" role="alert">
    <span class="state-icon state-icon-error"><i class="bi bi-exclamation-octagon" aria-hidden="true"></i></span>
    <div class="fw-semibold">Không tải được dữ liệu</div>
    <div class="small text-muted">{{ error }}</div>
    <button type="button" class="btn btn-sm btn-outline-danger mt-1" @click="emit('retry')">
      <i class="bi bi-arrow-clockwise me-1" aria-hidden="true"></i>Thử lại
    </button>
  </div>
  <div v-else-if="empty" class="state-box">
    <span class="state-icon"><i class="bi" :class="emptyIcon" aria-hidden="true"></i></span>
    <div class="fw-semibold">{{ emptyText }}</div>
    <slot name="empty-action" />
  </div>
  <slot v-else />
</template>
