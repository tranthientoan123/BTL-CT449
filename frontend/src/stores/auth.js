import { reactive } from "vue";
import { authService } from "../services/resources";

// Trạng thái đăng nhập dùng chung: tài khoản hiện tại, đăng nhập/đăng ký/đăng xuất, trang chủ theo vai trò.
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

// Hỏi server tài khoản của phiên hiện tại (gọi khi mở web); lỗi thì coi như chưa đăng nhập.
export async function loadSession() {
  try {
    auth.account = await authService.me();
  } catch {
    auth.account = null;
  } finally {
    auth.checked = true;
  }
}

// Đăng nhập và lưu tài khoản vào store.
export async function login(identifier, password, ghiNho = false) {
  auth.account = await authService.login(identifier, password, ghiNho);
  return auth.account;
}

// Đăng ký tài khoản độc giả; server đăng nhập luôn sau khi đăng ký.
export async function register(data) {
  auth.account = await authService.register(data);
  return auth.account;
}

// Đăng xuất; vẫn xóa tài khoản ở trình duyệt kể cả khi gọi server lỗi.
export async function logout() {
  await authService.logout().catch(() => {});
  auth.account = null;
}
