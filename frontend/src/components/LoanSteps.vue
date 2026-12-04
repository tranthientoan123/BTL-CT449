<script setup>
import { computed } from "vue";
import { formatDate } from "../utils/format";
import { loanStatus } from "../utils/loanStatus";

// Thanh tiến trình 4 bước của một lượt mượn: Gửi yêu cầu → Duyệt → Nhận sách → Trả sách.
// Bước đã xong tô xanh ngọc, bước đang chờ tô một nửa, bước bị dừng (từ chối / quá hạn nhận) tô đỏ.
const props = defineProps({
  loan: { type: Object, required: true }
});

const steps = computed(() => {
  const l = props.loan;
  const status = loanStatus(l);
  const rejected = status === "tuChoi";
  const noShow = status === "quaHanNhan";
  const approved = !["choDuyet", "tuChoi"].includes(status);
  const result = [
    { label: "Gửi yêu cầu", state: "done", note: formatDate(l.createdAt) },
    rejected
      ? { label: "Bị từ chối", state: "failed", note: "" }
      : { label: "Duyệt", state: approved ? "done" : "current", note: approved ? "Đã duyệt" : "Chờ thư viện" },
    noShow
      ? { label: "Quá hạn nhận", state: "failed", note: "Phiếu tự hủy" }
      : { label: "Nhận sách", state: l.ngayNhan ? "done" : approved && !rejected ? "current" : "todo", note: l.ngayNhan ? formatDate(l.ngayNhan) : `Hẹn ${formatDate(l.ngayMuon)}` },
    { label: "Trả sách", state: l.ngayTra ? "done" : l.ngayNhan ? "current" : "todo", note: l.ngayTra ? formatDate(l.ngayTra) : l.ngayHenTra ? `Hạn ${formatDate(l.ngayHenTra)}` : "" }
  ];
  // Sau bước bị dừng, các bước còn lại không diễn ra.
  const stop = result.findIndex(s => s.state === "failed");
  return stop >= 0 ? result.map((s, i) => (i > stop ? { ...s, state: "skipped", note: "" } : s)) : result;
});
// Mô tả cho trình đọc màn hình: bước hiện tại hoặc bước bị dừng.
const summary = computed(() => {
  const s = steps.value.find(x => x.state === "failed") || steps.value.find(x => x.state === "current");
  return s ? `Tiến trình mượn: ${s.label}` : "Tiến trình mượn: đã hoàn tất";
});
</script>

<template>
  <ol class="loan-steps" :aria-label="summary">
    <li v-for="s in steps" :key="s.label" class="loan-step" :class="s.state" :aria-current="s.state === 'current' ? 'step' : undefined">
      <span class="loan-step-bar" aria-hidden="true"></span>
      <span class="loan-step-label">
        <i v-if="s.state === 'done'" class="bi bi-check-circle-fill" aria-hidden="true"></i>
        <i v-else-if="s.state === 'failed'" class="bi bi-x-circle-fill" aria-hidden="true"></i>
        {{ s.label }}
      </span>
      <span v-if="s.note" class="loan-step-note">{{ s.note }}</span>
    </li>
  </ol>
</template>
