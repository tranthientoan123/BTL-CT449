import { reactive } from "vue";
import { authService } from "../services/resources";

const STAFF_ROLES = ["admin", "nhanvien"];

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
