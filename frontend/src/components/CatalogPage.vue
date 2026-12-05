<script setup>
import { computed, onMounted, ref, watch } from "vue";
import { useRoute } from "vue-router";
import PageHeader from "./PageHeader.vue";
import LoadState from "./LoadState.vue";
import EntityForm from "./EntityForm.vue";
import ConfirmDialog from "./ConfirmDialog.vue";
import PaginationBar from "./PaginationBar.vue";
import { usePagination } from "../utils/usePagination";
import BaseModal from "./BaseModal.vue";
import { errorMessage } from "../services/api";
import { notify } from "../stores/toast";
import { normalizeText } from "../utils/format";
import { auth } from "../stores/auth";

// Trang danh mục dùng chung cho Sách, Độc giả, Nhà xuất bản, Trích dẫn: bảng có tìm kiếm, phân trang
// và form thêm/sửa sinh từ danh sách trường (config/fields.js).
// Màn hình danh mục dùng chung: bảng + tìm kiếm + thêm/sửa/xem/xóa.
const props = defineProps({
  title: { type: String, required: true },
  itemName: { type: String, required: true }, // "sách", "độc giả"...
  addLabel: { type: String, required: true },
  searchPlaceholder: { type: String, default: "Tìm kiếm…" },
  load: { type: Function, required: true }, // async () => array
  columns: { type: Array, required: true }, // [{ label, value: item => text, class, slot? }] — slot: tên slot tự vẽ ô
  searchText: { type: Function, required: true }, // item => chuỗi để tìm
  fields: { type: [Array, Function], required: true }, // mảng hoặc (isEdit) => mảng
  options: { type: Object, default: () => ({}) },
  toForm: { type: Function, default: item => ({ ...item }) },
  save: { type: Function, required: true }, // async (values, item|null)
  remove: { type: Function, default: null }, // async (item) — null thì dùng sự kiện request-delete
  detailRows: { type: Function, default: null }, // item => [{ label, value }]
  itemLabel: { type: Function, required: true }
});
const emit = defineEmits(["request-delete", "loaded"]);

const items = ref([]);
const loading = ref(true);
const loadError = ref("");
const route = useRoute();
const search = ref(typeof route.query.q === "string" ? route.query.q : "");
watch(() => route.query.q, q => { if (typeof q === "string") search.value = q; });

// Tải lại danh sách từ server bằng hàm load của trang.
async function reload() {
  loading.value = true;
  loadError.value = "";
  try {
    items.value = await props.load();
    emit("loaded", items.value);
  } catch (e) {
    loadError.value = errorMessage(e);
  } finally {
    loading.value = false;
  }
}
onMounted(reload);
defineExpose({ reload, items });

const filtered = computed(() => {
  const q = normalizeText(search.value.trim());
  if (!q) return items.value;
  return items.value.filter(item => normalizeText(props.searchText(item)).includes(q));
});

// Phân trang 10 dòng mỗi trang; đổi từ khóa tìm kiếm thì quay về trang 1.
const { page, pageCount, pageItems, total, from, to, resetPage, goToItem } = usePagination(filtered, 10);
watch(search, resetPage);

// Thêm / sửa
const editing = ref(null); // { item: null | object }
const formFields = computed(() => typeof props.fields === "function" ? props.fields(!!editing.value?.item) : props.fields);
const formInitial = computed(() => (editing.value?.item ? props.toForm(editing.value.item) : {}));
// Lưu form thêm/sửa; lỗi từ server được đổi thành thông báo dễ hiểu để form hiển thị.
// Ghi nhớ id của mục vừa thêm để sau khi tải lại thì chuyển tới trang chứa mục đó.
let savedId = null;
async function submitForm(values) {
  try {
    const saved = await props.save(values, editing.value.item);
    savedId = editing.value.item ? null : saved?._id || null;
  } catch (e) {
    throw new Error(errorMessage(e, `Không thể lưu ${props.itemName}`));
  }
}
// Lưu thành công: báo cho người dùng, đóng form, tải lại danh sách và mở trang có mục vừa thêm.
async function onSaved() {
  notify(editing.value.item ? `Đã cập nhật ${props.itemName}` : `Đã thêm ${props.itemName}`);
  editing.value = null;
  await reload();
  if (savedId) goToItem(item => item._id === savedId);
}

// Xem chi tiết
const viewing = ref(null);

// Xóa
const deleting = ref(null);
const deleteBusy = ref(false);
const deleteError = ref("");
// Mở hộp thoại xác nhận xóa. Trang có quy trình xóa riêng (không truyền remove) thì để trang cha tự xử lý.
function askDelete(item) {
  if (!props.remove) return emit("request-delete", item);
  deleting.value = item;
  deleteError.value = "";
}
// Xóa sau khi người dùng xác nhận, rồi tải lại danh sách.
async function confirmDelete() {
  deleteBusy.value = true;
  deleteError.value = "";
  try {
    await props.remove(deleting.value);
    notify(`Đã xóa ${props.itemName}`);
    deleting.value = null;
    reload();
  } catch (e) {
    deleteError.value = errorMessage(e, `Không thể xóa ${props.itemName}`);
  } finally {
    deleteBusy.value = false;
  }
}
</script>

<template>
  <div>
    <PageHeader v-model:search="search" :title="title" :search-placeholder="searchPlaceholder" :action-label="addLabel"
      @action="editing = { item: null }" />
    <slot name="notice" />
    <div class="card">
      <LoadState :loading="loading" :error="loadError" :empty="!filtered.length"
        :empty-text="search ? 'Không tìm thấy kết quả phù hợp' : `Chưa có ${itemName} nào`" @retry="reload">
        <div class="table-responsive">
          <table class="table table-hover mb-0">
            <thead>
              <tr>
                <th v-for="c in columns" :key="c.label" scope="col" :class="c.class">{{ c.label }}</th>
                <th scope="col" class="text-end">Thao tác</th>
              </tr>
            </thead>
            <tbody>
              <tr v-for="item in pageItems" :key="item._id">
                <td v-for="c in columns" :key="c.label" :class="c.class">
                  <slot v-if="c.slot" :name="c.slot" :item="item" />
                  <template v-else>{{ c.value(item) }}</template>
                </td>
                <td class="text-end text-nowrap">
                  <button v-if="detailRows" type="button" class="btn btn-sm btn-outline-secondary me-1"
                    :aria-label="`Xem ${itemLabel(item)}`" title="Xem chi tiết" @click="viewing = item">
                    <i class="bi bi-eye" aria-hidden="true"></i>
                  </button>
                  <button type="button" class="btn btn-sm btn-outline-primary me-1"
                    :aria-label="`Sửa ${itemLabel(item)}`" title="Sửa" @click="editing = { item }">
                    <i class="bi bi-pencil" aria-hidden="true"></i>
                  </button>
                  <!-- Chỉ admin được xóa; thủ thư chỉ xem / thêm / sửa -->
                  <button v-if="auth.isAdmin" type="button" class="btn btn-sm btn-outline-danger"
                    :aria-label="`Xóa ${itemLabel(item)}`" title="Xóa" @click="askDelete(item)">
                    <i class="bi bi-trash" aria-hidden="true"></i>
                  </button>
                </td>
              </tr>
            </tbody>
          </table>
        </div>
      </LoadState>
    </div>
    <PaginationBar v-if="!loading && !loadError" v-model:page="page" :page-count="pageCount" :total="total" :from="from" :to="to"
      :item-name="search ? `${itemName} tìm thấy (trên ${items.length})` : itemName" />

    <EntityForm v-if="editing" :title="editing.item ? `Sửa ${itemName}` : addLabel" :fields="formFields"
      :initial="formInitial" :options="options" :submit="submitForm" @close="editing = null" @saved="onSaved" />

    <BaseModal v-if="viewing" :title="`Chi tiết ${itemName}`" @close="viewing = null">
      <div class="row g-4">
        <!-- Phần hình bên trái (ví dụ ảnh bìa sách), nếu trang có truyền slot detail-aside -->
        <div v-if="$slots['detail-aside']" class="col-sm-4 text-center">
          <slot name="detail-aside" :item="viewing" />
        </div>
        <div class="col">
          <dl class="row mb-0">
            <template v-for="r in detailRows(viewing)" :key="r.label">
              <dt class="col-sm-5 text-muted fw-normal">{{ r.label }}</dt>
              <dd class="col-sm-7">{{ r.value ?? "—" }}</dd>
            </template>
          </dl>
        </div>
      </div>
    </BaseModal>

    <ConfirmDialog v-if="deleting" :title="`Xóa ${itemName}`" danger confirm-label="Xóa" :busy="deleteBusy" :error="deleteError"
      :message="`Bạn có chắc muốn xóa ${itemLabel(deleting)}? Thao tác này không thể hoàn tác.`"
      @confirm="confirmDelete" @cancel="deleting = null" />
  </div>
</template>
