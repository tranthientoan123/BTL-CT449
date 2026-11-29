import { computed, ref, watch } from "vue";

// Chia một danh sách (đã lọc) thành các trang để hiển thị.
// source: ref/computed chứa mảng; pageSize: số mục mỗi trang.
// Khi danh sách đổi (lọc, tìm kiếm, tải lại) mà trang hiện tại vượt quá số trang thì lùi về trang cuối;
// khi đổi bộ lọc thì trang gọi resetPage() để về trang 1.
export function usePagination(source, pageSize = 10) {
  const page = ref(1);
  const total = computed(() => source.value.length);
  const pageCount = computed(() => Math.max(1, Math.ceil(total.value / pageSize)));
  const pageItems = computed(() => source.value.slice((page.value - 1) * pageSize, page.value * pageSize));
  // Vị trí mục đầu/cuối của trang hiện tại (đếm từ 1) để hiện "Hiển thị 11–20 / 95".
  const from = computed(() => (total.value ? (page.value - 1) * pageSize + 1 : 0));
  const to = computed(() => Math.min(total.value, page.value * pageSize));

  watch(pageCount, count => {
    if (page.value > count) page.value = count;
  });

  const resetPage = () => { page.value = 1; };
  // Chuyển tới trang chứa mục thỏa điều kiện (vd. mục vừa thêm), nếu tìm thấy.
  function goToItem(predicate) {
    const index = source.value.findIndex(predicate);
    if (index >= 0) page.value = Math.floor(index / pageSize) + 1;
  }

  return { page, pageCount, pageItems, total, from, to, resetPage, goToItem };
}
