<script setup>
import { computed, onMounted, reactive, ref } from "vue";
import PageHeader from "../components/PageHeader.vue";
import LoadState from "../components/LoadState.vue";
import { lienHeService } from "../services/resources";
import { errorMessage } from "../services/api";
import { notify } from "../stores/toast";
import { auth } from "../stores/auth";
import { CHU_DE_LIEN_HE, chuDeLabel, LIBRARY_INFO } from "../config/library";
import { formatDateTime } from "../utils/format";

// Liên hệ với chúng tôi (độc giả): thông tin thư viện, form gửi liên hệ và lịch sử liên hệ kèm phản hồi.
const form = reactive({ chuDe: "hoiDap", tieuDe: "", noiDung: "" });
const submitted = ref(false);
const busy = ref(false);
const error = ref("");

const errors = computed(() => ({
  tieuDe: !form.tieuDe.trim() ? "Hãy nhập tiêu đề" : form.tieuDe.length > 200 ? "Tiêu đề tối đa 200 ký tự" : "",
  noiDung: form.noiDung.trim().length < 10 ? "Nội dung cần ít nhất 10 ký tự" : form.noiDung.length > 3000 ? "Nội dung tối đa 3000 ký tự" : ""
}));

const messages = ref([]);
const loading = ref(true);
const loadError = ref("");
// Tải các liên hệ mình đã gửi và phản hồi của thư viện.
async function loadMine() {
  loading.value = true;
  loadError.value = "";
  try {
    messages.value = await lienHeService.mine();
  } catch (e) {
    loadError.value = errorMessage(e);
  } finally {
    loading.value = false;
  }
}
onMounted(loadMine);

// Gửi liên hệ mới tới thư viện.
async function onSubmit() {
  submitted.value = true;
  if (errors.value.tieuDe || errors.value.noiDung) return;
  busy.value = true;
  error.value = "";
  try {
    await lienHeService.create({ chuDe: form.chuDe, tieuDe: form.tieuDe.trim(), noiDung: form.noiDung.trim() });
    notify("Đã gửi liên hệ. Thư viện sẽ phản hồi qua mục Thông báo.");
    Object.assign(form, { chuDe: "hoiDap", tieuDe: "", noiDung: "" });
    submitted.value = false;
    await loadMine();
  } catch (e) {
    error.value = errorMessage(e, "Không gửi được liên hệ");
  } finally {
    busy.value = false;
  }
}
// Tên chủ đề liên hệ và thời gian gửi để hiển thị.
</script>

<template>
  <div>
    <PageHeader title="Liên hệ với chúng tôi" subtitle="Gửi câu hỏi hoặc góp ý; thư viện phản hồi qua mục Thông báo." />
    <div class="row g-3">
      <div class="col-lg-4">
        <div class="card h-100">
          <div class="card-body">
            <h2 class="h6">{{ LIBRARY_INFO.name }}</h2>
            <ul class="list-unstyled small mb-3">
              <li class="mb-2"><i class="bi bi-geo-alt me-2 text-primary" aria-hidden="true"></i>{{ LIBRARY_INFO.address }}</li>
              <li class="mb-2"><i class="bi bi-telephone me-2 text-primary" aria-hidden="true"></i>{{ LIBRARY_INFO.phone }}</li>
              <li class="mb-2"><i class="bi bi-envelope me-2 text-primary" aria-hidden="true"></i>{{ LIBRARY_INFO.email }}</li>
            </ul>
            <h3 class="h6">Giờ mở cửa</h3>
            <ul class="list-unstyled small mb-3">
              <li v-for="h in LIBRARY_INFO.hours" :key="h.days" class="d-flex justify-content-between border-bottom py-1">
                <span>{{ h.days }}</span><span class="fw-semibold">{{ h.time }}</span>
              </li>
            </ul>
            <h3 class="h6">Nội quy mượn sách</h3>
            <ul class="small ps-3 mb-0">
              <li v-for="r in LIBRARY_INFO.rules" :key="r" class="mb-1">{{ r }}</li>
            </ul>
          </div>
        </div>
      </div>
      <div class="col-lg-8">
        <div class="card mb-3">
          <div class="card-header bg-white"><h2 class="h6 mb-0">Gửi câu hỏi hoặc góp ý</h2></div>
          <div class="card-body">
            <p class="small text-muted">
              Gửi với tên <strong>{{ auth.account?.ten }}</strong>
              ({{ auth.account?.email || auth.account?.soDienThoai }}). Phản hồi của thư viện sẽ hiện bên dưới và trong mục Thông báo.
            </p>
            <form novalidate class="row g-3" @submit.prevent="onSubmit">
              <div class="col-sm-4">
                <label for="chuDe" class="form-label">Chủ đề</label>
                <select id="chuDe" v-model="form.chuDe" class="form-select">
                  <option v-for="c in CHU_DE_LIEN_HE" :key="c.value" :value="c.value">{{ c.label }}</option>
                </select>
              </div>
              <div class="col-sm-8">
                <label for="tieuDe" class="form-label">Tiêu đề <span class="text-danger" aria-hidden="true">*</span></label>
                <input id="tieuDe" v-model="form.tieuDe" class="form-control" maxlength="200"
                  :class="{ 'is-invalid': submitted && errors.tieuDe }" />
                <div class="invalid-feedback">{{ errors.tieuDe }}</div>
              </div>
              <div class="col-12">
                <label for="noiDung" class="form-label">Nội dung <span class="text-danger" aria-hidden="true">*</span></label>
                <textarea id="noiDung" v-model="form.noiDung" class="form-control" rows="5" maxlength="3000"
                  :class="{ 'is-invalid': submitted && errors.noiDung }"></textarea>
                <div class="invalid-feedback">{{ errors.noiDung }}</div>
                <div class="form-text text-end">{{ form.noiDung.length }}/3000</div>
              </div>
              <div v-if="error" class="col-12"><div class="alert alert-danger py-2 mb-0" role="alert">{{ error }}</div></div>
              <div class="col-12">
                <button type="submit" class="btn btn-primary" :disabled="busy">
                  <span v-if="busy" class="spinner-border spinner-border-sm me-1" aria-hidden="true"></span>
                  <i v-else class="bi bi-send me-1" aria-hidden="true"></i>Gửi liên hệ
                </button>
              </div>
            </form>
          </div>
        </div>

        <div class="card">
          <div class="card-header bg-white"><h2 class="h6 mb-0">Liên hệ đã gửi</h2></div>
          <LoadState empty-icon="bi-chat-dots" :loading="loading" :error="loadError" :empty="!messages.length" empty-text="Bạn chưa gửi liên hệ nào" @retry="loadMine">
            <ul class="list-group list-group-flush">
              <li v-for="m in messages" :key="m._id" class="list-group-item">
                <div class="d-flex flex-wrap gap-2 align-items-center">
                  <span class="badge text-bg-light border">{{ chuDeLabel(m.chuDe) }}</span>
                  <strong class="me-auto">{{ m.tieuDe }}</strong>
                  <span class="status-badge" :class="m.trangThai === 'daPhanHoi' ? 'badge-green' : 'badge-purple'">
                    {{ m.trangThai === "daPhanHoi" ? "Đã phản hồi" : "Đang chờ" }}
                  </span>
                  <small class="text-muted">{{ formatDateTime(m.createdAt) }}</small>
                </div>
                <p class="small mb-1 mt-2" style="white-space: pre-line">{{ m.noiDung }}</p>
                <div v-if="m.phanHoi" class="reply-box small mt-2">
                  <div class="fw-semibold mb-1"><i class="bi bi-reply me-1" aria-hidden="true"></i>Thư viện phản hồi ({{ formatDateTime(m.ngayPhanHoi) }})</div>
                  <div style="white-space: pre-line">{{ m.phanHoi }}</div>
                </div>
              </li>
            </ul>
          </LoadState>
        </div>
      </div>
    </div>
  </div>
</template>
