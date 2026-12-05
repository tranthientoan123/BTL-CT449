<script setup>
import { computed, onMounted, reactive, ref } from "vue";
import BaseModal from "./BaseModal.vue";
import LoadState from "./LoadState.vue";
import BookCover from "./BookCover.vue";
import { auth } from "../stores/auth";
import { docGiaService, muonSachService, nhanVienService, sachService } from "../services/resources";
import { errorMessage } from "../services/api";
import { addDays, fullName, normalizeText, toDateInput } from "../utils/format";
import { availableCopies } from "../utils/loanStatus";
import { MAX_PICKUP_DAYS_AHEAD } from "../config/library";

// Form thủ thư lập phiếu mượn hộ độc giả: chọn độc giả, một hoặc nhiều sách, ngày hẹn nhận
// (admin chọn thêm nhân viên phụ trách).
const emit = defineEmits(["close", "created"]);

const docGias = ref([]);
const sachs = ref([]);
const nhanViens = ref([]);
const loading = ref(true);
const loadError = ref("");

const form = reactive({ docGiaId: "", sachIds: [], nhanVienId: "", ngayMuon: toDateInput() });
const bookSearch = ref("");
const saving = ref(false);
const error = ref("");
const today = toDateInput();
// Ngày hẹn nhận xa nhất được chọn (backend cũng chặn ngày quá giới hạn này).
const maxPickup = toDateInput(addDays(new Date(), MAX_PICKUP_DAYS_AHEAD));

// Tải danh sách độc giả và sách (admin tải thêm nhân viên) cho các ô chọn của form lập phiếu.
async function loadOptions() {
  loading.value = true;
  loadError.value = "";
  try {
    const tasks = [docGiaService.list(), sachService.list()];
    // Danh sách nhân viên chỉ admin được xem; nhân viên thường tự động là người lập phiếu.
    if (auth.isAdmin) tasks.push(nhanVienService.list());
    const [dg, s, nv] = await Promise.all(tasks);
    docGias.value = dg;
    sachs.value = s;
    nhanViens.value = nv || [];
  } catch (e) {
    loadError.value = errorMessage(e);
  } finally {
    loading.value = false;
  }
}
onMounted(loadOptions);

const docGiaOptions = computed(() =>
  [...docGias.value].sort((a, b) => a.maDocGia.localeCompare(b.maDocGia))
    .map(d => ({ value: d._id, label: `${d.maDocGia} – ${fullName(d)}${d.dienThoai ? ` (${d.dienThoai})` : ""}` }))
);

const filteredBooks = computed(() => {
  const q = normalizeText(bookSearch.value.trim());
  return sachs.value.filter(s => !q || normalizeText(`${s.maSach} ${s.tenSach} ${s.nguonGocTacGia || ""}`).includes(q));
});
const selectedBooks = computed(() => sachs.value.filter(s => form.sachIds.includes(s._id)));

// Kiểm tra form rồi gửi yêu cầu lập phiếu mượn.
async function onSubmit() {
  error.value = "";
  if (!form.docGiaId) return (error.value = "Hãy chọn độc giả");
  if (!form.sachIds.length) return (error.value = "Hãy chọn ít nhất một cuốn sách");
  if (!form.ngayMuon) return (error.value = "Hãy chọn ngày hẹn nhận");
  if (form.ngayMuon < today || form.ngayMuon > maxPickup) {
    return (error.value = `Ngày hẹn nhận phải từ hôm nay đến tối đa ${MAX_PICKUP_DAYS_AHEAD} ngày sau`);
  }
  if (auth.isAdmin && !form.nhanVienId) return (error.value = "Hãy chọn nhân viên phụ trách");
  saving.value = true;
  try {
    const payload = { docGiaId: form.docGiaId, sachIds: form.sachIds, ngayMuon: form.ngayMuon };
    if (auth.isAdmin) payload.nhanVienId = form.nhanVienId;
    await muonSachService.create(payload);
    emit("created");
  } catch (e) {
    error.value = errorMessage(e, "Không thể lập phiếu mượn");
  } finally {
    saving.value = false;
  }
}
</script>

<template>
  <BaseModal title="Lập phiếu mượn" size="lg" :close-disabled="saving" @close="emit('close')">
    <LoadState :loading="loading" :error="loadError" @retry="loadOptions">
      <form id="loan-form" class="row g-3" @submit.prevent="onSubmit">
        <div class="col-12">
          <label for="loan-docgia" class="form-label">Độc giả <span class="text-danger" aria-hidden="true">*</span></label>
          <select id="loan-docgia" v-model="form.docGiaId" class="form-select" required>
            <option value="">— Chọn độc giả —</option>
            <option v-for="o in docGiaOptions" :key="o.value" :value="o.value">{{ o.label }}</option>
          </select>
        </div>

        <div class="col-12">
          <fieldset>
            <legend class="form-label fs-6 mb-1">Sách <span class="text-danger" aria-hidden="true">*</span>
              <span class="text-muted small">(có thể chọn nhiều cuốn)</span></legend>
            <input v-model="bookSearch" type="search" class="form-control mb-2" placeholder="Tìm theo mã, tên sách hoặc tác giả"
              aria-label="Tìm sách để thêm vào phiếu" />
            <div class="border rounded book-pick-list">
              <div v-if="!filteredBooks.length" class="text-muted p-3 small">Không có sách phù hợp</div>
              <label v-for="s in filteredBooks" :key="s._id" class="d-flex align-items-center gap-2 px-3 py-2 border-bottom"
                :class="{ 'text-muted': availableCopies(s) <= 0 }">
                <input v-model="form.sachIds" class="form-check-input mt-0" type="checkbox" :value="s._id" :disabled="availableCopies(s) <= 0" />
                <BookCover :src="s.anhBia" :title="s.tenSach" size="xs" />
                <span class="me-auto">{{ s.maSach }} – {{ s.tenSach }}</span>
                <span class="small text-nowrap" :class="availableCopies(s) > 0 ? 'text-success' : 'text-danger'">
                  {{ availableCopies(s) > 0 ? `Còn ${availableCopies(s)} quyển` : "Hết sách" }}
                </span>
              </label>
            </div>
            <div v-if="selectedBooks.length" class="mt-2 d-flex flex-wrap gap-1">
              <span v-for="s in selectedBooks" :key="s._id" class="badge text-bg-light border fw-normal">
                {{ s.maSach }} – {{ s.tenSach }}
                <button type="button" class="btn-close ms-1" style="font-size: .55rem" :aria-label="`Bỏ ${s.tenSach}`"
                  @click="form.sachIds = form.sachIds.filter(id => id !== s._id)"></button>
              </span>
            </div>
          </fieldset>
        </div>

        <div class="col-md-6">
          <label for="loan-nhanvien" class="form-label">Nhân viên phụ trách <span v-if="auth.isAdmin" class="text-danger" aria-hidden="true">*</span></label>
          <select v-if="auth.isAdmin" id="loan-nhanvien" v-model="form.nhanVienId" class="form-select" required>
            <option value="">— Chọn nhân viên —</option>
            <option v-for="nv in nhanViens" :key="nv._id" :value="nv._id">{{ nv.msnv }} – {{ nv.hoTenNV }}</option>
          </select>
          <template v-else>
            <input id="loan-nhanvien" class="form-control" :value="auth.account?.ten" disabled />
            <div class="form-text">Phiếu do bạn lập sẽ ghi bạn là người phụ trách.</div>
          </template>
        </div>
        <div class="col-md-6">
          <label for="loan-ngaymuon" class="form-label">Ngày hẹn nhận <span class="text-danger" aria-hidden="true">*</span></label>
          <input id="loan-ngaymuon" v-model="form.ngayMuon" type="date" class="form-control" :min="today" :max="maxPickup" required />
        </div>
      </form>
    </LoadState>
    <div v-if="error" class="alert alert-danger mt-3 mb-0 py-2" role="alert">{{ error }}</div>
    <template #footer>
      <button type="button" class="btn btn-outline-secondary" :disabled="saving" @click="emit('close')">Hủy</button>
      <button type="submit" form="loan-form" class="btn btn-primary" :disabled="saving || loading || !!loadError">
        <span v-if="saving" class="spinner-border spinner-border-sm me-1" aria-hidden="true"></span>Lập phiếu
      </button>
    </template>
  </BaseModal>
</template>
