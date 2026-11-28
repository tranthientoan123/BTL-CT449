import { reactive } from "vue";
import { thongBaoService } from "../services/resources";

export const notificationState = reactive({ unread: 0 });

export async function refreshUnread() {
  try {
    const { chuaDoc } = await thongBaoService.list({ limit: 1 });
    notificationState.unread = chuaDoc;
  } catch {
  }
}
