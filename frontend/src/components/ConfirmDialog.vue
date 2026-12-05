<script setup>
import BaseModal from "./BaseModal.vue";

// Hộp thoại xác nhận trước thao tác không hoàn tác được (xóa, hủy phiếu...).
defineProps({
  title: { type: String, default: "Xác nhận" },
  message: { type: String, required: true },
  confirmLabel: { type: String, default: "Xác nhận" },
  danger: { type: Boolean, default: false },
  busy: { type: Boolean, default: false },
  error: { type: String, default: "" }
});
const emit = defineEmits(["confirm", "cancel"]);
</script>

<template>
  <BaseModal :title="title" size="sm" :close-disabled="busy" @close="emit('cancel')">
    <p class="mb-0">{{ message }}</p>
    <slot />
    <div v-if="error" class="alert alert-danger mt-3 mb-0 py-2" role="alert">{{ error }}</div>
    <template #footer>
      <button type="button" class="btn btn-outline-secondary" :disabled="busy" @click="emit('cancel')">Hủy</button>
      <button type="button" class="btn" :class="danger ? 'btn-danger' : 'btn-primary'" :disabled="busy" @click="emit('confirm')">
        <span v-if="busy" class="spinner-border spinner-border-sm me-1" aria-hidden="true"></span>
        {{ confirmLabel }}
      </button>
    </template>
  </BaseModal>
</template>
