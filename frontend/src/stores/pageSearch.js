import { reactive } from "vue";

// Ô tìm kiếm trên thanh trên cùng dùng chung cho cả ứng dụng.
// Trang danh sách (PageHeader có search) "mượn" ô này để lọc dữ liệu của chính trang,
// nên mỗi trang chỉ còn một khung tìm kiếm. Khi không có trang nào mượn, ô làm nhiệm vụ tìm nhanh toàn hệ thống.
export const pageSearch = reactive({
  owner: null,      // mã của trang đang mượn ô tìm kiếm (null: tìm nhanh toàn hệ thống)
  placeholder: "",
  value: ""
});

let nextId = 0;

// Trang hiện tại "mượn" ô tìm kiếm trên thanh trên cùng để lọc danh sách của trang.
// Trả về id; trang chỉ được trả lại ô tìm kiếm khi id này vẫn đang giữ quyền.
export function claimPageSearch(placeholder, value) {
  const id = ++nextId;
  pageSearch.owner = id;
  pageSearch.placeholder = placeholder;
  pageSearch.value = value || "";
  return id;
}

// Chỉ trả lại ô khi trang này vẫn đang giữ (tránh trang cũ gỡ nhầm của trang mới).
export function releasePageSearch(id) {
  if (pageSearch.owner !== id) return;
  pageSearch.owner = null;
  pageSearch.placeholder = "";
  pageSearch.value = "";
}
