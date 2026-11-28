import { reactive } from "vue";
import { thongBaoService } from "../services/resources";

// Số thông báo chưa đọc hiển thị trên chuông ở thanh trên cùng.
export const notificationState = reactive({ unread: 0 });

// Cập nhật số thông báo chưa đọc hiển thị ở chuông.
export async function refreshUnread() {
  try {
    const { chuaDoc } = await thongBaoService.list({ limit: 1 });
    notificationState.unread = chuaDoc;
  } catch {
    /* không chặn giao diện nếu lỗi */
  }
}
