<script setup>
import { computed, onMounted, ref, watch } from "vue";
import PageHeader from "../components/PageHeader.vue";
import LoadState from "../components/LoadState.vue";
import PaginationBar from "../components/PaginationBar.vue";
import BaseModal from "../components/BaseModal.vue";
import ConfirmDialog from "../components/ConfirmDialog.vue";
import BookCover from "../components/BookCover.vue";
import StarRating from "../components/StarRating.vue";
import { danhGiaService } from "../services/resources";
import { errorMessage } from "../services/api";
import { notify } from "../stores/toast";
import { auth } from "../stores/auth";
import { formatDateTime, fullName, normalizeText } from "../utils/format";
import { usePagination } from "../utils/usePagination";

// Quản lý đánh giá: thủ thư/admin ẩn đánh giá vi phạm (kèm lý do) hoặc hiện lại; chỉ admin được xóa.
const items = ref([]);
const loading = ref(true);
const loadError = ref("");
const search = ref("");
const statusFilter = ref("");

// Tải mọi đánh giá (mới nhất trước).
async function load() {
  loading.value = true;
  loadError.value = "";
  try {
    items.value = await danhGiaService.list();
  } catch (e) {
    loadError.value = errorMessage(e);
  } finally {
    loading.value = false;
  }
}
onMounted(load);

const counts = computed(() => ({
  hienThi: items.value.filter(i => !i.an).length,
  an: items.value.filter(i => i.an).length
}));
const filtered = computed(() => {
  const q = normalizeText(search.value.trim());
  return items.value.filter(i =>
    (!statusFilter.value || (statusFilter.value === "an") === i.an) &&
    (!q || normalizeText(`${i.sachId?.tenSach} ${i.sachId?.maSach} ${fullName(i.docGiaId)} ${i.docGiaId?.maDocGia} ${i.binhLuan}`).includes(q))
  );
});
// Phân trang 10 mục mỗi trang; đổi bộ lọc hoặc từ khóa thì quay về trang 1.
const { page, pageCount, pageItems, total, from, to, resetPage } = usePagination(filtered, 10);
watch([search, statusFilter], resetPage);

// Thay một đánh giá trong danh sách bằng bản mới từ server (giữ nguyên phần đã populate).
function replaceItem(updated) {
  const index = items.value.findIndex(i => i._id === updated._id);
  if (index >= 0) items.value[index] = { ...items.value[index], an: updated.an, lyDoAn: updated.lyDoAn };
}

// Ẩn đánh giá: mở hộp thoại nhập lý do (lý do được gửi tới độc giả).
const hiding = ref(null);
const hideReason = ref("");
const hideBusy = ref(false);
const hideError = ref("");
function openHide(item) {
  hiding.value = item;
  hideReason.value = "";
  hideError.value = "";
}
async function confirmHide() {
  if (!hideReason.value.trim()) return (hideError.value = "Hãy nhập lý do ẩn đánh giá");
  hideBusy.value = true;
  hideError.value = "";
  try {
    replaceItem(await danhGiaService.setHidden(hiding.value._id, true, hideReason.value.trim()));
    notify("Đã ẩn đánh giá và báo cho độc giả");
    hiding.value = null;
  } catch (e) {
    hideError.value = errorMessage(e);
  } finally {
    hideBusy.value = false;
  }
}

// Hiện lại đánh giá đã ẩn.
const showing = ref(null);
async function unhide(item) {
  showing.value = item._id;
  try {
    replaceItem(await danhGiaService.setHidden(item._id, false));
    notify("Đã hiện lại đánh giá");
  } catch (e) {
    notify(errorMessage(e, "Không cập nhật được đánh giá"), "danger");
  } finally {
    showing.value = null;
  }
}

// Xóa (chỉ admin)
const deleting = ref(null);
const deleteBusy = ref(false);
const deleteError = ref("");
async function confirmDelete() {
  deleteBusy.value = true;
  deleteError.value = "";
  try {
    await danhGiaService.remove(deleting.value._id);
    items.value = items.value.filter(i => i._id !== deleting.value._id);
    notify("Đã xóa đánh giá");
    deleting.value = null;
  } catch (e) {
    deleteError.value = errorMessage(e);
  } finally {
    deleteBusy.value = false;
  }
}
</script>

<template>
  <div>
    <PageHeader v-model:search="search" title="Đánh giá sách" search-placeholder="Tìm theo sách, độc giả, nội dung" />
    <div class="d-flex flex-wrap gap-2 mb-3" role="group" aria-label="Lọc theo trạng thái">
      <button type="button" class="btn btn-sm" :class="!statusFilter ? 'btn-primary' : 'btn-outline-secondary'"
        :aria-pressed="!statusFilter" @click="statusFilter = ''">Tất cả ({{ items.length }})</button>
      <button type="button" class="btn btn-sm" :class="statusFilter === 'hienThi' ? 'btn-primary' : 'btn-outline-secondary'"
        :aria-pressed="statusFilter === 'hienThi'" @click="statusFilter = 'hienThi'">Đang hiển thị ({{ counts.hienThi }})</button>
      <button type="button" class="btn btn-sm" :class="statusFilter === 'an' ? 'btn-primary' : 'btn-outline-secondary'"
        :aria-pressed="statusFilter === 'an'" @click="statusFilter = 'an'">Đã ẩn ({{ counts.an }})</button>
    </div>
    <div class="card">
      <LoadState :loading="loading" :error="loadError" :empty="!filtered.length" empty-text="Không có đánh giá nào" @retry="load">
        <ul class="list-group list-group-flush">
          <li v-for="r in pageItems" :key="r._id" class="list-group-item d-flex gap-3">
            <div class="review-cover"><BookCover :src="r.sachId?.anhBia" :title="r.sachId?.tenSach || ''" /></div>
            <div class="flex-grow-1">
              <div class="d-flex flex-wrap gap-2 align-items-center">
                <strong class="me-auto">{{ r.sachId?.tenSach || "Sách đã xóa" }} <span class="text-muted fw-normal small">{{ r.sachId?.maSach }}</span></strong>
                <small class="text-muted">{{ formatDateTime(r.updatedAt) }}</small>
              </div>
              <div class="small text-muted mt-1">
                <i class="bi bi-person me-1" aria-hidden="true"></i>{{ fullName(r.docGiaId) }} <span v-if="r.docGiaId?.maDocGia">({{ r.docGiaId.maDocGia }})</span>
                <StarRating class="ms-2" :value="r.soSao" />
              </div>
              <p v-if="r.binhLuan" class="small mb-2 mt-2" style="white-space: pre-line">{{ r.binhLuan }}</p>
              <div v-if="r.an" class="alert alert-warning py-1 px-2 small mb-2" role="status">
                <i class="bi bi-eye-slash me-1" aria-hidden="true"></i>Đã ẩn: {{ r.lyDoAn }}
              </div>
              <div class="d-flex gap-2">
                <button v-if="!r.an" type="button" class="btn btn-sm btn-outline-warning" @click="openHide(r)">
                  <i class="bi bi-eye-slash me-1" aria-hidden="true"></i>Ẩn
                </button>
                <button v-else type="button" class="btn btn-sm btn-outline-primary" :disabled="showing === r._id" @click="unhide(r)">
                  <i class="bi bi-eye me-1" aria-hidden="true"></i>Hiện lại
                </button>
                <!-- Chỉ admin được xóa -->
                <button v-if="auth.isAdmin" type="button" class="btn btn-sm btn-outline-danger" @click="deleting = r; deleteError = ''">
                  <i class="bi bi-trash me-1" aria-hidden="true"></i>Xóa
                </button>
              </div>
            </div>
          </li>
        </ul>
      </LoadState>
    </div>
    <PaginationBar v-if="!loading && !loadError" v-model:page="page" :page-count="pageCount" :total="total" :from="from" :to="to" item-name="đánh giá" />

    <BaseModal v-if="hiding" title="Ẩn đánh giá" :close-disabled="hideBusy" @close="hiding = null">
      <p class="small text-muted mb-2">Đánh giá bị ẩn không hiển thị với độc giả khác và không tính vào điểm trung bình. Lý do được gửi tới người viết qua mục Thông báo.</p>
      <label for="hide-reason" class="form-label">Lý do ẩn</label>
      <textarea id="hide-reason" v-model="hideReason" class="form-control" rows="3" maxlength="300"></textarea>
      <div v-if="hideError" class="alert alert-danger mt-3 mb-0 py-2" role="alert">{{ hideError }}</div>
      <template #footer>
        <button type="button" class="btn btn-outline-secondary" :disabled="hideBusy" @click="hiding = null">Hủy</button>
        <button type="button" class="btn btn-warning" :disabled="hideBusy" @click="confirmHide">
          <span v-if="hideBusy" class="spinner-border spinner-border-sm me-1" aria-hidden="true"></span>Ẩn đánh giá
        </button>
      </template>
    </BaseModal>

    <ConfirmDialog v-if="deleting" title="Xóa đánh giá" danger confirm-label="Xóa" :busy="deleteBusy" :error="deleteError"
      :message="`Xóa đánh giá của ${fullName(deleting.docGiaId)} về “${deleting.sachId?.tenSach || 'sách'}”? Thao tác này không thể hoàn tác.`"
      @confirm="confirmDelete" @cancel="deleting = null" />
  </div>
</template>
