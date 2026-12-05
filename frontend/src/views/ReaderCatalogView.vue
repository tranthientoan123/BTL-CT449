<script setup>
import { computed, onMounted, ref, watch } from "vue";
import { useRoute, useRouter } from "vue-router";
import PageHeader from "../components/PageHeader.vue";
import LoadState from "../components/LoadState.vue";
import PaginationBar from "../components/PaginationBar.vue";
import BaseModal from "../components/BaseModal.vue";
import BookCover from "../components/BookCover.vue";
import StarRating from "../components/StarRating.vue";
import BookReviews from "../components/BookReviews.vue";
import { inShelf, loadShelf, toggleShelf } from "../stores/tuSach";
import { muonSachService, sachService } from "../services/resources";
import { assetUrl, errorMessage } from "../services/api";
import { notify } from "../stores/toast";
import { usePagination } from "../utils/usePagination";
import { addDays, formatMoney, normalizeText, toDateInput } from "../utils/format";
import { availableCopies } from "../utils/loanStatus";
import { MAX_OPEN_BOOKS, MAX_PICKUP_DAYS_AHEAD } from "../config/library";

// Tra cứu sách (độc giả): lọc theo tên/thể loại/còn sách, xem chi tiết, đánh giá, thêm vào tủ sách, gửi yêu cầu mượn.
const router = useRouter();
const route = useRoute();
const books = ref([]);
const loading = ref(true);
const loadError = ref("");
// Nhận từ khóa / thể loại từ đường dẫn (liên kết ở Trang chủ).
const search = ref(typeof route.query.q === "string" ? route.query.q : "");
const category = ref(typeof route.query.theLoai === "string" ? route.query.theLoai : "");
const onlyAvailable = ref(false);

// Tải danh mục sách.
async function load() {
  loading.value = true;
  loadError.value = "";
  try {
    books.value = await sachService.list();
  } catch (e) {
    loadError.value = errorMessage(e);
  } finally {
    loading.value = false;
  }
}
onMounted(load);
// Tải tủ sách để biết sách nào đã lưu; lỗi thì chỉ ẩn trạng thái đã lưu, không chặn trang tra cứu.
onMounted(() => loadShelf().catch(() => {}));

// Lưu sách vào tủ sách cá nhân hoặc bỏ ra.
const shelfBusy = ref(null);
async function onToggleShelf(b) {
  shelfBusy.value = b._id;
  try {
    const added = await toggleShelf(b);
    notify(added ? `Đã lưu “${b.tenSach}” vào tủ sách` : `Đã bỏ “${b.tenSach}” khỏi tủ sách`);
  } catch (e) {
    notify(errorMessage(e, "Không cập nhật được tủ sách"), "danger");
  } finally {
    shelfBusy.value = null;
  }
}

// Đánh giá vừa thay đổi trong hộp thoại chi tiết: cập nhật điểm trên thẻ sách mà không tải lại cả danh mục.
function onReviewChanged(rating) {
  const book = books.value.find(b => b._id === viewing.value?._id);
  if (book) Object.assign(book, rating);
}

const categories = computed(() =>
  [...new Set(books.value.map(b => b.theLoai).filter(Boolean))].sort((a, b) => a.localeCompare(b, "vi"))
);
const filtered = computed(() => {
  const q = normalizeText(search.value.trim());
  return books.value.filter(b =>
    (!category.value || b.theLoai === category.value) &&
    (!onlyAvailable.value || availableCopies(b) > 0) &&
    (!q || normalizeText(`${b.tenSach} ${b.nguonGocTacGia || ""} ${b.maSach} ${b.isbn || ""}`).includes(q))
  );
});
// Phân trang 12 mục mỗi trang; đổi bộ lọc hoặc từ khóa thì quay về trang 1.
const { page, pageCount, pageItems, total, from, to, resetPage } = usePagination(filtered, 12);
watch([search, category, onlyAvailable], resetPage);

// Giỏ mượn: gửi nhiều sách trong một phiếu.
const cart = ref([]);
// Sách đã có trong giỏ mượn chưa.
const inCart = b => cart.value.some(x => x._id === b._id);
// Thêm sách vào giỏ mượn, hoặc bỏ ra nếu đã có.
function toggleCart(b) {
  cart.value = inCart(b) ? cart.value.filter(x => x._id !== b._id) : [...cart.value, b];
}
const MAX_LOAN_DAYS = 14;
const pickupDate = ref(toDateInput());
// Ngày hẹn nhận: từ hôm nay đến tối đa MAX_PICKUP_DAYS_AHEAD ngày sau.
const pickupMax = toDateInput(addDays(new Date(), MAX_PICKUP_DAYS_AHEAD));
// Hạn trả dự kiến: sau ngày hẹn nhận 1–14 ngày; mặc định tối đa.
const dueMin = computed(() => pickupDate.value ? toDateInput(addDays(pickupDate.value, 1)) : "");
const dueMax = computed(() => pickupDate.value ? toDateInput(addDays(pickupDate.value, MAX_LOAN_DAYS)) : "");
const dueDate = ref(toDateInput(addDays(new Date(), MAX_LOAN_DAYS)));
// Đổi ngày hẹn nhận thì kéo hạn trả dự kiến về trong khoảng cho phép.
watch(pickupDate, () => {
  if (!pickupDate.value) return;
  if (!dueDate.value || dueDate.value < dueMin.value || dueDate.value > dueMax.value) dueDate.value = dueMax.value;
});
const sending = ref(false);
const sendError = ref("");
// Gửi yêu cầu mượn tất cả sách trong giỏ với ngày hẹn nhận và hạn trả dự kiến đã chọn.
async function submitRequest() {
  if (!cart.value.length) return;
  if (!pickupDate.value || pickupDate.value < toDateInput()) {
    sendError.value = "Ngày hẹn nhận không được trước hôm nay";
    return;
  }
  if (pickupDate.value > pickupMax) {
    sendError.value = `Ngày hẹn nhận tối đa ${MAX_PICKUP_DAYS_AHEAD} ngày kể từ hôm nay`;
    return;
  }
  if (!dueDate.value || dueDate.value < dueMin.value || dueDate.value > dueMax.value) {
    sendError.value = `Hạn trả dự kiến phải sau ngày hẹn nhận và tối đa ${MAX_LOAN_DAYS} ngày`;
    return;
  }
  sending.value = true;
  sendError.value = "";
  try {
    await muonSachService.create({
      sachIds: cart.value.map(b => b._id),
      ngayMuon: pickupDate.value,
      hanTraDuKien: dueDate.value
    });
    notify(`Đã gửi yêu cầu mượn ${cart.value.length} cuốn. Vui lòng chờ thư viện duyệt.`);
    cart.value = [];
    router.push("/phieu-cua-toi");
  } catch (e) {
    sendError.value = errorMessage(e, "Không gửi được yêu cầu mượn");
  } finally {
    sending.value = false;
  }
}

// Chi tiết sách
const viewing = ref(null);
const activeImage = ref(null);
// Mở hộp thoại chi tiết sách, hiển thị ảnh bìa trước.
function openBook(b) {
  viewing.value = b;
  activeImage.value = b.anhBia || b.anhPhu?.[0] || null;
}
const gallery = computed(() => viewing.value ? [viewing.value.anhBia, ...(viewing.value.anhPhu || [])].filter(Boolean) : []);
</script>

<template>
  <div>
    <PageHeader v-model:search="search" title="Tra cứu sách" search-placeholder="Tên sách, tác giả, mã hoặc ISBN">
      <template #extra>
        <select v-model="category" class="form-select w-auto" aria-label="Lọc theo thể loại">
          <option value="">Mọi thể loại</option>
          <option v-for="c in categories" :key="c">{{ c }}</option>
        </select>
        <div class="form-check ms-1">
          <input id="only-available" v-model="onlyAvailable" class="form-check-input" type="checkbox" />
          <label for="only-available" class="form-check-label">Còn sách</label>
        </div>
      </template>
    </PageHeader>

    <div class="card mb-3 border-primary-subtle">
      <div class="card-body d-flex flex-wrap align-items-end gap-3">
        <div class="me-auto">
          <div class="fw-semibold"><i class="bi bi-basket me-1" aria-hidden="true"></i>Giỏ mượn: {{ cart.length }} cuốn</div>
          <div v-if="cart.length" class="d-flex flex-wrap gap-2 mt-1">
            <span v-for="b in cart" :key="b._id" class="d-inline-flex align-items-center gap-2 small" :title="b.tenSach">
              <BookCover :src="b.anhBia" :title="b.tenSach" size="xs" />
              <span class="text-truncate" style="max-width: 160px">{{ b.tenSach }}</span>
            </span>
          </div>
          <div v-else class="small text-muted">Chọn “Thêm vào giỏ” ở các sách bên dưới.</div>
          <div class="small text-muted mt-1">Mỗi độc giả mượn tối đa {{ MAX_OPEN_BOOKS }} cuốn cùng lúc (tính cả yêu cầu đang chờ).</div>
        </div>
        <div>
          <label for="pickup" class="form-label small mb-1">Ngày hẹn nhận sách</label>
          <input id="pickup" v-model="pickupDate" type="date" class="form-control" :min="toDateInput()" :max="pickupMax" />
        </div>
        <div>
          <label for="due" class="form-label small mb-1">Hạn trả dự kiến</label>
          <input id="due" v-model="dueDate" type="date" class="form-control" :min="dueMin" :max="dueMax" aria-describedby="due-hint" />
          <div id="due-hint" class="visually-hidden">Tối đa {{ MAX_LOAN_DAYS }} ngày sau ngày hẹn nhận</div>
        </div>
        <button type="button" class="btn btn-primary" :disabled="!cart.length || sending" @click="submitRequest">
          <span v-if="sending" class="spinner-border spinner-border-sm me-1" aria-hidden="true"></span>Gửi yêu cầu mượn
        </button>
        <div v-if="sendError" class="alert alert-danger py-2 mb-0 w-100" role="alert">{{ sendError }}</div>
      </div>
    </div>

    <LoadState empty-icon="bi-search" :loading="loading" :error="loadError" :empty="!filtered.length" empty-text="Không tìm thấy sách phù hợp" @retry="load">
      <div class="row g-3">
        <div v-for="b in pageItems" :key="b._id" class="col-12 col-sm-6 col-lg-4 col-xxl-3">
          <article class="card h-100 book-card position-relative">
            <button type="button" class="book-cover-btn" :aria-label="`Xem chi tiết ${b.tenSach}`" @click="openBook(b)">
              <BookCover :src="b.anhBia" :title="b.tenSach" />
            </button>
            <button type="button" class="shelf-toggle" :class="{ active: inShelf(b) }" :disabled="shelfBusy === b._id"
              :aria-pressed="inShelf(b)" :aria-label="inShelf(b) ? `Bỏ ${b.tenSach} khỏi tủ sách` : `Lưu ${b.tenSach} vào tủ sách`"
              :title="inShelf(b) ? 'Bỏ khỏi tủ sách' : 'Lưu vào tủ sách'" @click="onToggleShelf(b)">
              <i class="bi" :class="inShelf(b) ? 'bi-heart-fill' : 'bi-heart'" aria-hidden="true"></i>
            </button>
            <div class="card-body d-flex flex-column">
              <div class="small text-muted">{{ b.theLoai || "Chưa phân loại" }}</div>
              <h2 class="h6 mt-1 mb-1">{{ b.tenSach }}</h2>
              <div class="small text-muted mb-1">{{ b.nguonGocTacGia || "Chưa rõ tác giả" }}</div>
              <div class="small mb-2">
                <template v-if="b.soDanhGia">
                  <StarRating :value="b.diemTrungBinh" /> <span class="text-muted">{{ b.diemTrungBinh }} ({{ b.soDanhGia }})</span>
                </template>
                <span v-else class="text-muted">Chưa có đánh giá</span>
              </div>
              <div class="mt-auto d-flex justify-content-between align-items-center mb-2">
                <span class="small fw-semibold" :class="availableCopies(b) > 0 ? 'text-success' : 'text-danger'">
                  {{ availableCopies(b) > 0 ? `Còn ${availableCopies(b)} cuốn` : "Đã hết" }}
                </span>
                <span class="small text-muted">{{ formatMoney(b.donGia) }}</span>
              </div>
              <button type="button" class="btn btn-sm" :class="inCart(b) ? 'btn-outline-danger' : 'btn-outline-primary'"
                :disabled="!inCart(b) && availableCopies(b) <= 0" @click="toggleCart(b)">
                <i class="bi" :class="inCart(b) ? 'bi-x-lg' : 'bi-plus-lg'" aria-hidden="true"></i>
                {{ inCart(b) ? "Bỏ khỏi giỏ" : "Thêm vào giỏ" }}
              </button>
            </div>
          </article>
        </div>
      </div>
    </LoadState>
    <PaginationBar v-if="!loading && !loadError" v-model:page="page" :page-count="pageCount" :total="total" :from="from" :to="to" item-name="sách" />

    <BaseModal v-if="viewing" :title="viewing.tenSach" size="lg" @close="viewing = null">
      <div class="row g-3">
        <div class="col-md-5">
          <div class="text-center">
            <img v-if="activeImage && activeImage !== viewing.anhBia" :src="assetUrl(activeImage)" class="img-fluid rounded border" :alt="`Ảnh sách ${viewing.tenSach}`" />
            <BookCover v-else :src="viewing.anhBia" :title="viewing.tenSach" size="md" />
          </div>
          <div v-if="gallery.length > 1" class="d-flex flex-wrap gap-2 mt-2">
            <button v-for="img in gallery" :key="img" type="button" class="thumb-btn" :class="{ active: img === activeImage }"
              aria-label="Xem ảnh" @click="activeImage = img"><img :src="assetUrl(img)" alt="" /></button>
          </div>
        </div>
        <div class="col-md-7">
          <dl class="row small mb-2">
            <dt class="col-5 text-muted fw-normal">Tác giả</dt><dd class="col-7">{{ viewing.nguonGocTacGia || "—" }}</dd>
            <dt class="col-5 text-muted fw-normal">Thể loại</dt><dd class="col-7">{{ viewing.theLoai || "—" }}</dd>
            <dt class="col-5 text-muted fw-normal">Nhà xuất bản</dt><dd class="col-7">{{ viewing.nhaXuatBanId?.tenNXB || "—" }}</dd>
            <dt class="col-5 text-muted fw-normal">Năm xuất bản</dt><dd class="col-7">{{ viewing.namXuatBan || "—" }}</dd>
            <dt class="col-5 text-muted fw-normal">Ngôn ngữ / Số trang</dt><dd class="col-7">{{ viewing.ngonNgu || "—" }} / {{ viewing.soTrang || "—" }}</dd>
            <dt class="col-5 text-muted fw-normal">ISBN</dt><dd class="col-7">{{ viewing.isbn || "—" }}</dd>
            <dt class="col-5 text-muted fw-normal">Vị trí</dt><dd class="col-7">{{ viewing.viTri || "—" }}</dd>
            <dt class="col-5 text-muted fw-normal">Có thể mượn</dt><dd class="col-7">{{ availableCopies(viewing) }} cuốn</dd>
          </dl>
          <p v-if="viewing.moTa" class="small" style="white-space: pre-line">{{ viewing.moTa }}</p>
        </div>
        <div class="col-12 border-top pt-3">
          <BookReviews :sach-id="viewing._id" @changed="onReviewChanged" />
        </div>
      </div>
      <template #footer>
        <button type="button" class="btn btn-outline-secondary" @click="viewing = null">Đóng</button>
        <button type="button" class="btn" :class="inShelf(viewing) ? 'btn-outline-danger' : 'btn-outline-primary'"
          :disabled="shelfBusy === viewing._id" @click="onToggleShelf(viewing)">
          <i class="bi me-1" :class="inShelf(viewing) ? 'bi-heart-fill' : 'bi-heart'" aria-hidden="true"></i>
          {{ inShelf(viewing) ? "Bỏ khỏi tủ sách" : "Lưu vào tủ sách" }}
        </button>
        <button type="button" class="btn btn-primary" :disabled="!inCart(viewing) && availableCopies(viewing) <= 0" @click="toggleCart(viewing)">
          {{ inCart(viewing) ? "Bỏ khỏi giỏ" : "Thêm vào giỏ" }}
        </button>
      </template>
    </BaseModal>
  </div>
</template>
