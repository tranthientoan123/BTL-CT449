import { reactive } from "vue";
import { tuSachService } from "../services/resources";

// Tủ sách cá nhân (My Shelf) của độc giả: id các sách đã lưu, dùng chung cho trang Tra cứu và Tủ sách.
export const shelf = reactive({
  ids: new Set(),
  loaded: false
});

// Sách đã có trong tủ sách chưa.
export const inShelf = book => shelf.ids.has(book?._id);

// Tải tủ sách từ server; trả về danh sách sách (kèm số quyển có thể mượn).
export async function loadShelf() {
  const books = await tuSachService.list();
  shelf.ids = new Set(books.map(b => b._id));
  shelf.loaded = true;
  return books;
}

// Thêm sách vào tủ sách, hoặc bỏ ra nếu đã có. Trả về true khi sách đang ở trong tủ sau thao tác.
export async function toggleShelf(book) {
  if (inShelf(book)) {
    await tuSachService.remove(book._id);
    shelf.ids.delete(book._id);
    return false;
  }
  await tuSachService.add(book._id);
  shelf.ids.add(book._id);
  return true;
}
