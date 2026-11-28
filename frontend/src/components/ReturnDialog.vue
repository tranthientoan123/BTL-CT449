<script setup>
import { ref } from "vue";
import BaseModal from "./BaseModal.vue";
import { muonSachService } from "../services/resources";
import { errorMessage } from "../services/api";
import { formatDate, formatMoney, fullName, toDateInput } from "../utils/format";
import { TINH_TRANG_SACH } from "../utils/loanStatus";

// Ghi nhận trả sách. Backend tự tăng soQuyen (trừ sách rách) và tính tiền phạt.
const props = defineProps({ loan: { type: Object, required: true } });
const emit = defineEmits(["close", "done"]);

const today = toDateInput();
const ngayTra = ref(today);
const tinhTrangSach = ref("tot");
const busy = ref(false);
const error = ref("");

// Xác nhận trả sách với ngày trả và tình trạng sách; server tính tiền phạt.
async function onConfirm() {
  busy.value = true;
  error.value = "";
  try {
    const updated = await muonSachService.returnBook(props.loan._id, { ngayTra: ngayTra.value, tinhTrangSach: tinhTrangSach.value });
    emit("done", updated);
  } catch (e) {
    error.value = errorMessage(e, "Không thể ghi nhận trả sách");
  } finally {
    busy.value = false;
  }
}
</script>

<template>
  <BaseModal title="Trả sách" :close-disabled="busy" @close="emit('close')">
    <p class="mb-1"><strong>{{ loan.sachId?.tenSach }}</strong> – {{ fullName(loan.docGiaId) }} ({{ loan.docGiaId?.maDocGia }})</p>
    <p class="text-muted small mb-3">Nhận ngày {{ formatDate(loan.ngayNhan) }} · Hạn trả {{ formatDate(loan.ngayHenTra) }}</p>
    <div class="mb-3">
      <label for="return-date" class="form-label">Ngày trả</label>
      <input id="return-date" v-model="ngayTra" type="date" class="form-control" :min="toDateInput(loan.ngayNhan)" :max="today" required />
      <div class="form-text">Trễ hạn: {{ formatMoney(10000) }} mỗi ngày.</div>
    </div>
    <fieldset class="mb-3">
      <legend class="form-label fs-6">Tình trạng sách</legend>
      <div v-for="o in TINH_TRANG_SACH" :key="o.value" class="form-check">
        <input :id="`tt-${o.value}`" v-model="tinhTrangSach" class="form-check-input" type="radio" :value="o.value" />
        <label :for="`tt-${o.value}`" class="form-check-label">{{ o.label }}</label>
      </div>
    </fieldset>
    <div v-if="error" class="alert alert-danger mb-0 py-2" role="alert">{{ error }}</div>
    <template #footer>
      <button type="button" class="btn btn-outline-secondary" :disabled="busy" @click="emit('close')">Hủy</button>
      <button type="button" class="btn btn-primary" :disabled="busy" @click="onConfirm">
        <span v-if="busy" class="spinner-border spinner-border-sm me-1" aria-hidden="true"></span>Xác nhận trả sách
      </button>
    </template>
  </BaseModal>
</template>
