import { reactive } from "vue";
import { authService } from "../services/resources";

const STAFF_ROLES = ["admin", "nhanvien"];

// Trạng thái đăng nhập dùng chung cho toàn ứng dụng (thủ thư, quản trị viên và độc giả).
export const auth = reactive({
  account: null,
  checked: false,
  get isStaff() {
    return STAFF_ROLES.includes(this.account?.vaiTro);
  },
  get isAdmin() {
    return this.account?.vaiTro === "admin";
  },
  get isReader() {
    return this.account?.vaiTro === "docgia";
  }
});

// Trang mặc định sau khi đăng nhập theo vai trò.
export function homeRoute(account = auth.account) {
  return account?.vaiTro === "docgia" ? "/trang-chu" : "/";
}

export async function loadSession() {
  try {
    auth.account = await authService.me();
  } catch {
    auth.account = null;
  } finally {
    auth.checked = true;
  }
}

export async function login(identifier, password, ghiNho = false) {
  auth.account = await authService.login(identifier, password, ghiNho);
  return auth.account;
}

export async function register(data) {
  auth.account = await authService.register(data);
  return auth.account;
}

export async function logout() {
  await authService.logout().catch(() => {});
  auth.account = null;
}
