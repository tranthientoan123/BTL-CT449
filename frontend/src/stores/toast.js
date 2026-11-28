import { reactive } from "vue";

export const toasts = reactive([]);
let nextId = 1;

// Thông báo ngắn ở góc màn hình, chỉ dùng sau khi API đã trả về thành công.
export function notify(message, type = "success") {
  const id = nextId++;
  toasts.push({ id, message, type });
  setTimeout(() => {
    const i = toasts.findIndex(t => t.id === id);
    if (i >= 0) toasts.splice(i, 1);
  }, 4000);
}
