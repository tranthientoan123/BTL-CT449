<script setup>
import { computed, onMounted, ref } from "vue";
import PageHeader from "../components/PageHeader.vue";
import LoadState from "../components/LoadState.vue";
import BookCover from "../components/BookCover.vue";
import StarRating from "../components/StarRating.vue";
import { loadShelf, toggleShelf } from "../stores/tuSach";
import { errorMessage } from "../services/api";
import { notify } from "../stores/toast";
import { normalizeText } from "../utils/format";
import { availableCopies } from "../utils/loanStatus";

// Tủ sách của tôi (độc giả): các sách đã lưu để đọc sau, bỏ khỏi tủ hoặc mở ở trang Tra cứu để mượn.
// Tủ sách cá nhân (My Shelf): các sách độc giả đã lưu để đọc / mượn sau.
const books = ref([]);
const loading = ref(true);
const loadError = ref("");
const search = ref("");

// Tải tủ sách (sách mới lưu đứng trước).
async function load() {
  loading.value = true;
  loadError.value = "";
  try {
    books.value = await loadShelf();
  } catch (e) {
    loadError.value = errorMessage(e);
  } finally {
    loading.value = false;
  }
}
onMounted(load);

// Lọc tủ sách theo ô tìm kiếm (tên, tác giả, mã sách; không phân biệt dấu).
const filtered = computed(() => {
  const q = normalizeText(search.value.trim());
  return books.value.filter(b => !q || normalizeText(`${b.tenSach} ${b.nguonGocTacGia || ""} ${b.maSach}`).includes(q));
});

// Bỏ sách khỏi tủ sách rồi xóa khỏi danh sách đang hiển thị.
const removing = ref(null);
async function remove(b) {
  removing.value = b._id;
  try {
    await toggleShelf(b);
    books.value = books.value.filter(x => x._id !== b._id);
    notify(`Đã bỏ “${b.tenSach}” khỏi tủ sách`);
  } catch (e) {
    notify(errorMessage(e, "Không cập nhật được tủ sách"), "danger");
  } finally {
    removing.value = null;
  }
}
</script>

<template>
  <div>
    <PageHeader v-model:search="search" title="Tủ sách của tôi" search-placeholder="Tìm trong tủ sách" />
    <p class="text-muted small">Lưu sách bạn muốn đọc bằng nút <i class="bi bi-heart" aria-hidden="true"></i> ở trang Tra cứu sách, rồi mượn khi sẵn sàng.</p>

    <LoadState empty-icon="bi-heart" :loading="loading" :error="loadError" :empty="!filtered.length"
      :empty-text="search ? 'Không có sách phù hợp trong tủ sách' : 'Tủ sách đang trống'" @retry="load">
      <template #empty-action>
        <router-link v-if="!search" to="/tra-cuu" class="btn btn-sm btn-primary">Tra cứu sách</router-link>
      </template>
      <div class="row g-3">
        <div v-for="b in filtered" :key="b._id" class="col-12 col-sm-6 col-lg-4 col-xxl-3">
          <article class="card h-100 book-card">
            <router-link :to="{ path: '/tra-cuu', query: { q: b.tenSach } }" class="book-cover-btn" :aria-label="`Xem ${b.tenSach} ở trang Tra cứu`">
              <BookCover :src="b.anhBia" :title="b.tenSach" />
            </router-link>
            <div class="card-body d-flex flex-column">
              <div class="small text-muted">{{ b.theLoai || "Chưa phân loại" }}</div>
              <h2 class="h6 mt-1 mb-1">{{ b.tenSach }}</h2>
              <div class="small text-muted mb-1">{{ b.nguonGocTacGia || "Chưa rõ tác giả" }}</div>
              <div class="small mb-2">
                <template v-if="b.soDanhGia"><StarRating :value="b.diemTrungBinh" /> <span class="text-muted">{{ b.diemTrungBinh }} ({{ b.soDanhGia }})</span></template>
                <span v-else class="text-muted">Chưa có đánh giá</span>
              </div>
              <div class="mt-auto small fw-semibold mb-2" :class="availableCopies(b) > 0 ? 'text-success' : 'text-danger'">
                {{ availableCopies(b) > 0 ? `Còn ${availableCopies(b)} cuốn` : "Đã hết, chờ sách được trả" }}
              </div>
              <div class="d-flex gap-2">
                <router-link :to="{ path: '/tra-cuu', query: { q: b.tenSach } }" class="btn btn-sm btn-primary flex-fill">
                  <i class="bi bi-basket me-1" aria-hidden="true"></i>Mượn
                </router-link>
                <button type="button" class="btn btn-sm btn-outline-danger" :disabled="removing === b._id"
                  :aria-label="`Bỏ ${b.tenSach} khỏi tủ sách`" title="Bỏ khỏi tủ sách" @click="remove(b)">
                  <i class="bi bi-heartbreak" aria-hidden="true"></i>
                </button>
              </div>
            </div>
          </article>
        </div>
      </div>
    </LoadState>
  </div>
</template>
