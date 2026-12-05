<script setup>
import PageHeader from "../components/PageHeader.vue";
import { onMounted, ref } from "vue";
import LoadState from "../components/LoadState.vue";
import { thongBaoService } from "../services/resources";
import { errorMessage } from "../services/api";
import { notificationState } from "../stores/notifications";
import { formatDateTime } from "../utils/format";

// Thông báo: danh sách thông báo của tài khoản, đánh dấu đã đọc từng cái hoặc tất cả.
const items = ref([]);
const loading = ref(true);
const loadError = ref("");
const onlyUnread = ref(false);

const icons = {
  yeuCauMoi: "bi-send", daDuyet: "bi-check2-circle", tuChoi: "bi-x-circle", daNhanSach: "bi-book",
  giaHan: "bi-arrow-repeat", sapDenHan: "bi-alarm", quaHan: "bi-exclamation-triangle", traSach: "bi-box-arrow-in-down",
  thanhToanPhat: "bi-cash-coin", sapHetGiuCho: "bi-hourglass-split", quaHanNhan: "bi-hourglass-bottom", taiKhoan: "bi-person-lock", danhGia: "bi-star", heThong: "bi-megaphone"
};

// Tải 100 thông báo gần nhất (có thể chỉ lấy thông báo chưa đọc).
async function load() {
  loading.value = true;
  loadError.value = "";
  try {
    const data = await thongBaoService.list({ limit: 100, chuaDoc: onlyUnread.value ? "true" : undefined });
    items.value = data.items;
    notificationState.unread = data.chuaDoc;
  } catch (e) {
    loadError.value = errorMessage(e);
  } finally {
    loading.value = false;
  }
}
onMounted(load);

// Đánh dấu đã đọc một thông báo và cập nhật số trên chuông.
async function markRead(item) {
  if (item.daDoc) return;
  try {
    await thongBaoService.markRead(item._id);
    item.daDoc = true;
    notificationState.unread = Math.max(0, notificationState.unread - 1);
  } catch { /* bỏ qua */ }
}
// Đánh dấu đã đọc tất cả thông báo.
async function markAll() {
  await thongBaoService.markAllRead();
  await load();
}
// Định dạng ngày giờ ngắn kiểu Việt Nam.
</script>

<template>
  <div>
    <PageHeader title="Thông báo">
      <template #extra>
      <div class="form-check me-2">
        <input id="only-unread" v-model="onlyUnread" class="form-check-input" type="checkbox" @change="load" />
        <label for="only-unread" class="form-check-label">Chỉ chưa đọc</label>
      </div>
      <button type="button" class="btn btn-outline-secondary btn-sm" :disabled="!notificationState.unread" @click="markAll">
        <i class="bi bi-check2-all me-1" aria-hidden="true"></i>Đánh dấu tất cả đã đọc
      </button>
      </template>
    </PageHeader>
    <div class="card">
      <LoadState empty-icon="bi-bell" :loading="loading" :error="loadError" :empty="!items.length" empty-text="Không có thông báo" @retry="load">
        <ul class="list-group list-group-flush">
          <li v-for="n in items" :key="n._id" class="list-group-item d-flex gap-3" :class="{ 'notification-unread': !n.daDoc }">
            <i class="bi fs-4 text-primary" :class="icons[n.loai] || 'bi-bell'" aria-hidden="true"></i>
            <div class="flex-grow-1">
              <div class="d-flex flex-wrap justify-content-between gap-2">
                <strong>{{ n.tieuDe }}</strong>
                <small class="text-muted">{{ formatDateTime(n.createdAt) }}</small>
              </div>
              <div class="small">{{ n.noiDung }}</div>
            </div>
            <button v-if="!n.daDoc" type="button" class="btn btn-sm btn-link align-self-start" @click="markRead(n)">Đã đọc</button>
          </li>
        </ul>
      </LoadState>
    </div>
  </div>
</template>
