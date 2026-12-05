<script setup>
import { nextTick, onBeforeUnmount, onMounted, ref } from "vue";

// Hộp thoại dùng chung: tiêu đề, nội dung qua slot mặc định, chân hộp thoại qua slot footer.
// Bấm nền tối hoặc phím Esc phát sự kiện close (trừ khi closeDisabled, vd. đang gửi dữ liệu).
const props = defineProps({
  title: { type: String, required: true },
  size: { type: String, default: "" }, // "lg", "sm"
  closeDisabled: { type: Boolean, default: false }
});
const emit = defineEmits(["close"]);
const dialog = ref(null);
let lastFocused = null;

// Phím tắt trong hộp thoại: Esc để đóng, Tab chỉ di chuyển giữa các phần tử bên trong hộp thoại.
function onKey(e) {
  if (e.key === "Escape" && !props.closeDisabled) emit("close");
  // Giữ phím Tab trong hộp thoại
  if (e.key === "Tab" && dialog.value) {
    const items = dialog.value.querySelectorAll(
      'button:not([disabled]), [href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])'
    );
    if (!items.length) return;
    const first = items[0], last = items[items.length - 1];
    if (e.shiftKey && document.activeElement === first) { last.focus(); e.preventDefault(); }
    else if (!e.shiftKey && document.activeElement === last) { first.focus(); e.preventDefault(); }
  }
}

onMounted(async () => {
  lastFocused = document.activeElement;
  document.addEventListener("keydown", onKey);
  document.body.classList.add("overflow-hidden");
  await nextTick();
  const target = dialog.value?.querySelector("[autofocus], input, select, textarea, .modal-footer .btn-primary, .modal-footer .btn-danger");
  target?.focus();
});
onBeforeUnmount(() => {
  document.removeEventListener("keydown", onKey);
  document.body.classList.remove("overflow-hidden");
  lastFocused?.focus?.();
});
</script>

<template>
  <Teleport to="body">
    <div class="modal-backdrop-custom" @click="!closeDisabled && emit('close')"></div>
    <div class="modal d-block" tabindex="-1" role="dialog" aria-modal="true" :aria-label="title" @click.self="!closeDisabled && emit('close')">
      <div ref="dialog" class="modal-dialog modal-dialog-scrollable modal-dialog-centered" :class="size && `modal-${size}`">
        <div class="modal-content">
          <div class="modal-header">
            <h2 class="modal-title fs-5">{{ title }}</h2>
            <button type="button" class="btn-close" aria-label="Đóng" :disabled="closeDisabled" @click="emit('close')"></button>
          </div>
          <div class="modal-body"><slot /></div>
          <div v-if="$slots.footer" class="modal-footer"><slot name="footer" /></div>
        </div>
      </div>
    </div>
  </Teleport>
</template>
