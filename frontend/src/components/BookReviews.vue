<script setup>
import { onMounted, reactive, ref, watch } from "vue";
import StarRating from "./StarRating.vue";
import { danhGiaService } from "../services/resources";
import { errorMessage } from "../services/api";
import { notify } from "../stores/toast";
import { formatDate } from "../utils/format";

// Khối đánh giá trong trang chi tiết sách: điểm trung bình, danh sách đánh giá (tải thêm theo trang)
// và form để độc giả đã mượn sách viết / sửa / xóa đánh giá của mình.
const props = defineProps({
  sachId: { type: String, required: true }
});
// Báo cho trang cha điểm mới sau khi đánh giá thay đổi (để cập nhật thẻ sách).
const emit = defineEmits(["changed"]);

const MAX_COMMENT = 1000;
const data = ref(null);
const items = ref([]);
const loading = ref(true);
const loadingMore = ref(false);
const error = ref("");

// Tải trang đánh giá; page = 1 thì làm mới toàn bộ, trang sau thì nối thêm vào danh sách.
async function load(page = 1) {
  if (page === 1) loading.value = true;
  else loadingMore.value = true;
  error.value = "";
  try {
    const result = await danhGiaService.forBook(props.sachId, { page, limit: 5 });
    data.value = result;
    items.value = page === 1 ? result.items : [...items.value, ...result.items];
    if (page === 1) resetForm();
  } catch (e) {
    error.value = errorMessage(e, "Không tải được đánh giá");
  } finally {
    loading.value = false;
    loadingMore.value = false;
  }
}
onMounted(() => load());
watch(() => props.sachId, () => load());

// Form đánh giá của tôi
const form = reactive({ soSao: 0, binhLuan: "" });
const editing = ref(false);
const saving = ref(false);
const formError = ref("");
// Đưa form về đánh giá hiện có của tôi (hoặc trống nếu chưa đánh giá).
function resetForm() {
  const mine = data.value?.cuaToi;
  form.soSao = mine?.soSao || 0;
  form.binhLuan = mine?.binhLuan || "";
  editing.value = false;
  formError.value = "";
}

// Gửi đánh giá rồi tải lại danh sách và báo điểm mới cho trang cha.
async function save() {
  formError.value = "";
  if (!form.soSao) return (formError.value = "Hãy chọn số sao");
  if (form.binhLuan.length > MAX_COMMENT) return (formError.value = `Bình luận tối đa ${MAX_COMMENT} ký tự`);
  saving.value = true;
  try {
    const result = await danhGiaService.saveMine(props.sachId, { soSao: form.soSao, binhLuan: form.binhLuan.trim() });
    notify(data.value?.cuaToi ? "Đã cập nhật đánh giá" : "Cảm ơn bạn đã đánh giá");
    emit("changed", { diemTrungBinh: result.diemTrungBinh, soDanhGia: result.soDanhGia });
    await load();
  } catch (e) {
    formError.value = errorMessage(e, "Không lưu được đánh giá");
  } finally {
    saving.value = false;
  }
}

// Xóa đánh giá của tôi (sau khi xác nhận ngay trong khối).
const confirmingDelete = ref(false);
const deleting = ref(false);
const deleteError = ref("");
async function removeMine() {
  deleting.value = true;
  deleteError.value = "";
  try {
    const result = await danhGiaService.removeMine(props.sachId);
    notify("Đã xóa đánh giá");
    confirmingDelete.value = false;
    emit("changed", { diemTrungBinh: result.diemTrungBinh, soDanhGia: result.soDanhGia });
    await load();
  } catch (e) {
    deleteError.value = errorMessage(e, "Không xóa được đánh giá");
  } finally {
    deleting.value = false;
  }
}
</script>

<template>
  <section class="book-reviews" aria-labelledby="reviews-title">
    <div class="d-flex flex-wrap align-items-center gap-2 mb-2">
      <h3 id="reviews-title" class="h6 mb-0 me-auto">Đánh giá của độc giả</h3>
      <template v-if="data">
        <StarRating :value="data.diemTrungBinh" />
        <span class="small text-muted">
          {{ data.soDanhGia ? `${data.diemTrungBinh}/5 · ${data.soDanhGia} đánh giá` : "Chưa có đánh giá" }}
        </span>
      </template>
    </div>

    <div v-if="loading" class="text-muted small py-2"><span class="spinner-border spinner-border-sm me-1" aria-hidden="true"></span>Đang tải đánh giá…</div>
    <div v-else-if="error" class="alert alert-warning py-2 small mb-0" role="alert">
      {{ error }} <button type="button" class="btn btn-link btn-sm p-0 align-baseline" @click="load()">Thử lại</button>
    </div>
    <template v-else>
      <!-- Đánh giá của tôi -->
      <div v-if="data.coTheDanhGia" class="review-mine border rounded p-3 mb-3">
        <template v-if="data.cuaToi && !editing">
          <div class="d-flex flex-wrap align-items-center gap-2">
            <span class="small fw-semibold me-auto">Đánh giá của bạn</span>
            <StarRating :value="data.cuaToi.soSao" />
          </div>
          <p v-if="data.cuaToi.binhLuan" class="small mb-2 mt-1" style="white-space: pre-line">{{ data.cuaToi.binhLuan }}</p>
          <div v-if="data.cuaToi.an" class="alert alert-warning py-1 px-2 small mb-2" role="status">
            Đánh giá đang bị thư viện ẩn{{ data.cuaToi.lyDoAn ? `: ${data.cuaToi.lyDoAn}` : "" }}
          </div>
          <!-- Xác nhận xóa ngay trong khối (không mở thêm hộp thoại chồng lên hộp thoại chi tiết sách) -->
          <div v-if="confirmingDelete" class="d-flex flex-wrap align-items-center gap-2" role="alert">
            <span class="small me-auto">Xóa đánh giá của bạn cho sách này?</span>
            <button type="button" class="btn btn-sm btn-outline-secondary" :disabled="deleting" @click="confirmingDelete = false">Hủy</button>
            <button type="button" class="btn btn-sm btn-danger" :disabled="deleting" @click="removeMine">
              <span v-if="deleting" class="spinner-border spinner-border-sm me-1" aria-hidden="true"></span>Xóa
            </button>
          </div>
          <div v-else class="d-flex gap-2">
            <button type="button" class="btn btn-sm btn-outline-primary" @click="editing = true">
              <i class="bi bi-pencil me-1" aria-hidden="true"></i>Sửa
            </button>
            <button type="button" class="btn btn-sm btn-outline-danger" @click="confirmingDelete = true; deleteError = ''">
              <i class="bi bi-trash me-1" aria-hidden="true"></i>Xóa
            </button>
          </div>
          <div v-if="deleteError" class="alert alert-danger py-1 px-2 small mt-2 mb-0" role="alert">{{ deleteError }}</div>
        </template>
        <form v-else @submit.prevent="save">
          <div class="small fw-semibold mb-1">{{ data.cuaToi ? "Sửa đánh giá của bạn" : "Bạn đã mượn sách này, hãy cho thư viện biết cảm nhận của bạn" }}</div>
          <StarRating v-model:value="form.soSao" editable label="Chọn số sao cho sách" />
          <label for="review-comment" class="visually-hidden">Bình luận</label>
          <textarea id="review-comment" v-model="form.binhLuan" class="form-control form-control-sm mt-2" rows="3"
            :maxlength="MAX_COMMENT" placeholder="Viết vài dòng về cuốn sách (không bắt buộc)"></textarea>
          <div class="d-flex flex-wrap align-items-center gap-2 mt-2">
            <span class="small text-muted me-auto">{{ form.binhLuan.length }}/{{ MAX_COMMENT }}</span>
            <button v-if="data.cuaToi" type="button" class="btn btn-sm btn-outline-secondary" :disabled="saving" @click="resetForm">Hủy</button>
            <button type="submit" class="btn btn-sm btn-primary" :disabled="saving">
              <span v-if="saving" class="spinner-border spinner-border-sm me-1" aria-hidden="true"></span>Gửi đánh giá
            </button>
          </div>
          <div v-if="formError" class="alert alert-danger py-1 px-2 small mt-2 mb-0" role="alert">{{ formError }}</div>
        </form>
      </div>
      <p v-else class="small text-muted">Bạn có thể đánh giá sau khi đã mượn sách này.</p>

      <!-- Đánh giá của mọi người -->
      <ul v-if="items.length" class="list-unstyled mb-0">
        <li v-for="r in items" :key="r._id" class="review-item py-2">
          <div class="d-flex flex-wrap align-items-center gap-2">
            <span class="small fw-semibold">{{ r.nguoiDanhGia }}<span v-if="r.laCuaToi" class="text-muted fw-normal"> (bạn)</span></span>
            <StarRating :value="r.soSao" />
            <span class="small text-muted ms-auto">{{ formatDate(r.updatedAt) }}</span>
          </div>
          <p v-if="r.binhLuan" class="small mb-0 mt-1" style="white-space: pre-line">{{ r.binhLuan }}</p>
        </li>
      </ul>
      <p v-else class="small text-muted mb-0">Chưa có đánh giá nào cho sách này.</p>
      <button v-if="data.page < data.totalPages" type="button" class="btn btn-sm btn-link px-0" :disabled="loadingMore" @click="load(data.page + 1)">
        <span v-if="loadingMore" class="spinner-border spinner-border-sm me-1" aria-hidden="true"></span>Xem thêm đánh giá
      </button>
    </template>
  </section>
</template>
