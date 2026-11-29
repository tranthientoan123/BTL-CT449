<script setup>
import { computed, onMounted, ref, watch } from "vue";
import PageHeader from "../components/PageHeader.vue";
import LoadState from "../components/LoadState.vue";
import PaginationBar from "../components/PaginationBar.vue";
import BaseModal from "../components/BaseModal.vue";
import ConfirmDialog from "../components/ConfirmDialog.vue";
import { lienHeService } from "../services/resources";
import { errorMessage } from "../services/api";
import { notify } from "../stores/toast";
import { auth } from "../stores/auth";
import { normalizeText } from "../utils/format";
import { usePagination } from "../utils/usePagination";
import { CHU_DE_LIEN_HE } from "../config/library";

const items = ref([]);
const loading = ref(true);
const loadError = ref("");
const search = ref("");
const statusFilter = ref("moi");

// Tải danh sách liên hệ độc giả gửi đến.
async function load() {
  loading.value = true;
  loadError.value = "";
  try {
    items.value = await lienHeService.list();
  } catch (e) {
    loadError.value = errorMessage(e);
  } finally {
    loading.value = false;
  }
}
onMounted(load);

const counts = computed(() => ({
  moi: items.value.filter(i => i.trangThai === "moi").length,
  daPhanHoi: items.value.filter(i => i.trangThai === "daPhanHoi").length
}));
const filtered = computed(() => {
  const q = normalizeText(search.value.trim());
  return items.value.filter(i =>
    (!statusFilter.value || i.trangThai === statusFilter.value) &&
    (!q || normalizeText(`${i.hoTen} ${i.email} ${i.soDienThoai} ${i.tieuDe} ${i.noiDung}`).includes(q))
  );
});
// Phân trang 10 mục mỗi trang; đổi bộ lọc hoặc từ khóa thì quay về trang 1.
const { page, pageCount, pageItems, total, from, to, resetPage } = usePagination(filtered, 10);
watch([search, statusFilter], resetPage);

// Phản hồi
const replying = ref(null);
const replyText = ref("");
const replyBusy = ref(false);
const replyError = ref("");
// Mở hộp thoại phản hồi, điền sẵn phản hồi cũ nếu đã trả lời.
function openReply(item) {
  replying.value = item;
  replyText.value = item.phanHoi || "";
  replyError.value = "";
}
// Gửi phản hồi cho liên hệ; người gửi nhận được thông báo.
async function sendReply() {
  if (!replyText.value.trim()) return (replyError.value = "Hãy nhập nội dung phản hồi");
  replyBusy.value = true;
  replyError.value = "";
  try {
    const updated = await lienHeService.reply(replying.value._id, replyText.value.trim());
    const index = items.value.findIndex(i => i._id === updated._id);
    if (index >= 0) items.value[index] = updated;
    notify("Đã gửi phản hồi tới độc giả");
    replying.value = null;
  } catch (e) {
    replyError.value = errorMessage(e);
  } finally {
    replyBusy.value = false;
  }
}

// Xóa (chỉ admin)
const deleting = ref(null);
const deleteBusy = ref(false);
const deleteError = ref("");
// Xóa liên hệ sau khi xác nhận.
async function confirmDelete() {
  deleteBusy.value = true;
  deleteError.value = "";
  try {
    await lienHeService.remove(deleting.value._id);
    items.value = items.value.filter(i => i._id !== deleting.value._id);
    notify("Đã xóa liên hệ");
    deleting.value = null;
  } catch (e) {
    deleteError.value = errorMessage(e);
  } finally {
    deleteBusy.value = false;
  }
}
// Tên chủ đề liên hệ và thời gian gửi để hiển thị.
const chuDeLabel = value => CHU_DE_LIEN_HE.find(c => c.value === value)?.label || "Khác";
const timeLabel = value => new Date(value).toLocaleString("vi-VN", { dateStyle: "short", timeStyle: "short" });
</script>

<template>
  <div>
    <PageHeader v-model:search="search" title="Liên hệ từ độc giả" search-placeholder="Tìm theo tên, tiêu đề, nội dung" />
    <div class="d-flex flex-wrap gap-2 mb-3" role="group" aria-label="Lọc theo trạng thái">
      <button type="button" class="btn btn-sm" :class="statusFilter === 'moi' ? 'btn-primary' : 'btn-outline-secondary'"
        :aria-pressed="statusFilter === 'moi'" @click="statusFilter = 'moi'">Chưa phản hồi ({{ counts.moi }})</button>
      <button type="button" class="btn btn-sm" :class="statusFilter === 'daPhanHoi' ? 'btn-primary' : 'btn-outline-secondary'"
        :aria-pressed="statusFilter === 'daPhanHoi'" @click="statusFilter = 'daPhanHoi'">Đã phản hồi ({{ counts.daPhanHoi }})</button>
      <button type="button" class="btn btn-sm" :class="!statusFilter ? 'btn-primary' : 'btn-outline-secondary'"
        :aria-pressed="!statusFilter" @click="statusFilter = ''">Tất cả ({{ items.length }})</button>
    </div>
    <div class="card">
      <LoadState :loading="loading" :error="loadError" :empty="!filtered.length" empty-text="Không có liên hệ nào" @retry="load">
        <ul class="list-group list-group-flush">
          <li v-for="m in pageItems" :key="m._id" class="list-group-item">
            <div class="d-flex flex-wrap gap-2 align-items-center">
              <span class="badge text-bg-light border">{{ chuDeLabel(m.chuDe) }}</span>
              <strong class="me-auto">{{ m.tieuDe }}</strong>
              <small class="text-muted">{{ timeLabel(m.createdAt) }}</small>
            </div>
            <div class="small text-muted mt-1">
              <i class="bi bi-person me-1" aria-hidden="true"></i>{{ m.hoTen || "Độc giả" }}
              <span v-if="m.email" class="ms-2"><i class="bi bi-envelope me-1" aria-hidden="true"></i>{{ m.email }}</span>
              <span v-if="m.soDienThoai" class="ms-2"><i class="bi bi-telephone me-1" aria-hidden="true"></i>{{ m.soDienThoai }}</span>
            </div>
            <p class="small mb-2 mt-2" style="white-space: pre-line">{{ m.noiDung }}</p>
            <div v-if="m.phanHoi" class="reply-box small mb-2">
              <div class="fw-semibold mb-1">Đã phản hồi ({{ timeLabel(m.ngayPhanHoi) }})</div>
              <div style="white-space: pre-line">{{ m.phanHoi }}</div>
            </div>
            <div class="d-flex gap-2">
              <button type="button" class="btn btn-sm btn-primary" @click="openReply(m)">
                <i class="bi bi-reply me-1" aria-hidden="true"></i>{{ m.phanHoi ? "Sửa phản hồi" : "Phản hồi" }}
              </button>
              <button v-if="auth.isAdmin" type="button" class="btn btn-sm btn-outline-danger" @click="deleting = m; deleteError = ''">
                <i class="bi bi-trash me-1" aria-hidden="true"></i>Xóa
              </button>
            </div>
          </li>
        </ul>
      </LoadState>
    </div>
    <PaginationBar v-if="!loading && !loadError" v-model:page="page" :page-count="pageCount" :total="total" :from="from" :to="to" item-name="liên hệ" />

    <BaseModal v-if="replying" :title="`Phản hồi: ${replying.tieuDe}`" :close-disabled="replyBusy" @close="replying = null">
      <p class="small text-muted mb-2">Phản hồi được gửi tới độc giả qua mục Thông báo.</p>
      <label for="reply" class="form-label">Nội dung phản hồi</label>
      <textarea id="reply" v-model="replyText" class="form-control" rows="5" maxlength="3000"></textarea>
      <div v-if="replyError" class="alert alert-danger mt-3 mb-0 py-2" role="alert">{{ replyError }}</div>
      <template #footer>
        <button type="button" class="btn btn-outline-secondary" :disabled="replyBusy" @click="replying = null">Hủy</button>
        <button type="button" class="btn btn-primary" :disabled="replyBusy" @click="sendReply">
          <span v-if="replyBusy" class="spinner-border spinner-border-sm me-1" aria-hidden="true"></span>Gửi phản hồi
        </button>
      </template>
    </BaseModal>

    <ConfirmDialog v-if="deleting" title="Xóa liên hệ" danger confirm-label="Xóa" :busy="deleteBusy" :error="deleteError"
      :message="`Xóa liên hệ “${deleting.tieuDe}”? Thao tác này không thể hoàn tác.`" @confirm="confirmDelete" @cancel="deleting = null" />
  </div>
</template>
