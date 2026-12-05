<script setup>
import { computed, onMounted, ref, watch } from "vue";
import PageHeader from "../components/PageHeader.vue";
import LoadState from "../components/LoadState.vue";
import PaginationBar from "../components/PaginationBar.vue";
import { trichDanService } from "../services/resources";
import { errorMessage } from "../services/api";

// Trích dẫn (độc giả): trích dẫn nổi bật và danh sách trích dẫn có tìm kiếm.
// Trang Trích dẫn cho độc giả: trích dẫn hôm nay (đổi được câu ngẫu nhiên) và danh sách trích dẫn
// tìm theo nội dung / tác giả, phân trang ở server.
const PAGE_SIZE = 12;
const search = ref("");
const page = ref(1);
const result = ref({ items: [], total: 0, totalPages: 0 });
const loading = ref(true);
const loadError = ref("");

// Tải một trang trích dẫn theo từ khóa hiện tại.
async function load() {
  loading.value = true;
  loadError.value = "";
  try {
    result.value = await trichDanService.list({ page: page.value, limit: PAGE_SIZE, q: search.value.trim() || undefined });
  } catch (e) {
    loadError.value = errorMessage(e);
  } finally {
    loading.value = false;
  }
}
onMounted(load);
watch(page, load);
// Gõ tìm kiếm: chờ người dùng ngừng gõ 300 ms rồi tải lại từ trang 1.
let timer = null;
watch(search, () => {
  clearTimeout(timer);
  timer = setTimeout(() => {
    if (page.value === 1) load();
    else page.value = 1;
  }, 300);
});

const from = computed(() => (result.value.total ? (page.value - 1) * PAGE_SIZE + 1 : 0));
const to = computed(() => Math.min(page.value * PAGE_SIZE, result.value.total));

// Trích dẫn hôm nay; bấm "Câu khác" để lấy ngẫu nhiên.
const featured = ref(null);
const featuredLoading = ref(false);
async function loadFeatured(random = false) {
  featuredLoading.value = true;
  try {
    featured.value = await trichDanService.today(random);
  } catch {
    featured.value = null;
  } finally {
    featuredLoading.value = false;
  }
}
onMounted(() => loadFeatured());
</script>

<template>
  <div>
    <PageHeader v-model:search="search" title="Trích dẫn" search-placeholder="Tìm theo nội dung hoặc tác giả" />

    <section v-if="featured" class="card quote-card mb-4" aria-labelledby="featured-title">
      <div class="card-body p-4">
        <div class="d-flex align-items-center gap-2 mb-2">
          <h2 id="featured-title" class="section-title me-auto"><i class="bi bi-quote me-1" aria-hidden="true"></i>Trích dẫn hôm nay</h2>
          <button type="button" class="btn btn-sm btn-outline-primary" :disabled="featuredLoading" @click="loadFeatured(true)">
            <i class="bi bi-shuffle me-1" aria-hidden="true"></i>Câu khác
          </button>
        </div>
        <blockquote class="mb-0">
          <p class="quote-text mb-1">{{ featured.noiDung }}</p>
          <footer class="small text-muted">— {{ featured.tacGia || "Khuyết danh" }}<template v-if="featured.nguon">, <cite>{{ featured.nguon }}</cite></template></footer>
        </blockquote>
      </div>
    </section>

    <LoadState empty-icon="bi-quote" :loading="loading" :error="loadError" :empty="!result.items.length"
      :empty-text="search ? 'Không tìm thấy trích dẫn phù hợp' : 'Chưa có trích dẫn nào'" @retry="load">
      <div class="row g-3">
        <div v-for="q in result.items" :key="q._id" class="col-12 col-md-6 col-xl-4">
          <blockquote class="card h-100 mb-0">
            <div class="card-body d-flex flex-column">
              <p class="quote-text mb-2">{{ q.noiDung }}</p>
              <footer class="small text-muted mt-auto">— {{ q.tacGia || "Khuyết danh" }}<template v-if="q.nguon">, <cite>{{ q.nguon }}</cite></template></footer>
            </div>
          </blockquote>
        </div>
      </div>
    </LoadState>
    <PaginationBar v-if="!loading && !loadError" v-model:page="page" :page-count="result.totalPages" :total="result.total"
      :from="from" :to="to" item-name="trích dẫn" />
  </div>
</template>
