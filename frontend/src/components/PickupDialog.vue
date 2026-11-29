<script setup>
import { onMounted, ref } from "vue";
import BaseModal from "./BaseModal.vue";
import { auth } from "../stores/auth";
import { muonSachService, nhanVienService } from "../services/resources";
import { errorMessage } from "../services/api";
import { addDays, formatDate, fullName, startOfDay, toDateInput } from "../utils/format";

// Xác nhận giao sách: ghi ngayNhan (hôm nay) và hạn trả (tối đa 14 ngày). Backend tự giảm soQuyen.
const props = defineProps({ loan: { type: Object, required: true } });
const emit = defineEmits(["close", "done"]);

const minDue = toDateInput(addDays(new Date(), 1));
const maxDue = toDateInput(addDays(new Date(), 14));
// Mặc định giữ đúng số ngày mượn độc giả đã chọn (hạn trả dự kiến − ngày hẹn nhận), tính từ hôm nay;
// khớp với cách backend chốt hạn khi không nhập. Phiếu cũ không có hạn dự kiến thì lấy tối đa 14 ngày.
function proposedDue() {
  const { ngayMuon, hanTraDuKien } = props.loan;
  if (!ngayMuon || !hanTraDuKien) return maxDue;
  const days = Math.round((startOfDay(hanTraDuKien) - startOfDay(ngayMuon)) / 86400000);
  return toDateInput(addDays(new Date(), Math.min(Math.max(days, 1), 14)));
}
const ngayHenTra = ref(proposedDue());
const nhanVienId = ref(props.loan.nhanVienId?._id || "");
const nhanViens = ref([]);
const busy = ref(false);
const error = ref("");

onMounted(async () => {
  if (auth.isAdmin) {
    try { nhanViens.value = await nhanVienService.list(); }
    catch (e) { error.value = errorMessage(e); }
  }
});

// Xác nhận giao sách cho độc giả với hạn trả đã chọn.
async function onConfirm() {
  error.value = "";
  if (auth.isAdmin && !nhanVienId.value) return (error.value = "Cần chọn nhân viên chịu trách nhiệm giao sách");
  busy.value = true;
  try {
    const data = { ngayHenTra: ngayHenTra.value };
    if (auth.isAdmin) data.nhanVienId = nhanVienId.value;
    const updated = await muonSachService.confirmPickup(props.loan._id, data);
    emit("done", updated);
  } catch (e) {
    error.value = errorMessage(e, "Không thể xác nhận nhận sách");
  } finally {
    busy.value = false;
  }
}
</script>

<template>
  <BaseModal title="Xác nhận nhận sách" :close-disabled="busy" @close="emit('close')">
    <p class="mb-3">
      Giao <strong>{{ loan.sachId?.tenSach }}</strong> cho <strong>{{ fullName(loan.docGiaId) }}</strong>
      ({{ loan.docGiaId?.maDocGia }}).
    </p>
    <div class="mb-3">
      <label for="pickup-due" class="form-label">Hạn trả</label>
      <input id="pickup-due" v-model="ngayHenTra" type="date" class="form-control" :min="minDue" :max="maxDue" required />
      <div class="form-text">
        Tối đa 14 ngày kể từ hôm nay.
        <template v-if="loan.hanTraDuKien">Độc giả dự kiến trả ngày {{ formatDate(loan.hanTraDuKien) }} (hẹn nhận {{ formatDate(loan.ngayMuon) }}).</template>
      </div>
    </div>
    <div v-if="auth.isAdmin" class="mb-3">
      <label for="pickup-nv" class="form-label">Nhân viên giao sách</label>
      <select id="pickup-nv" v-model="nhanVienId" class="form-select" required>
        <option value="">— Chọn nhân viên —</option>
        <option v-for="nv in nhanViens" :key="nv._id" :value="nv._id">{{ nv.msnv }} – {{ nv.hoTenNV }}</option>
      </select>
    </div>
    <div v-if="error" class="alert alert-danger mb-0 py-2" role="alert">{{ error }}</div>
    <template #footer>
      <button type="button" class="btn btn-outline-secondary" :disabled="busy" @click="emit('close')">Hủy</button>
      <button type="button" class="btn btn-primary" :disabled="busy" @click="onConfirm">
        <span v-if="busy" class="spinner-border spinner-border-sm me-1" aria-hidden="true"></span>Xác nhận đã giao sách
      </button>
    </template>
  </BaseModal>
</template>
