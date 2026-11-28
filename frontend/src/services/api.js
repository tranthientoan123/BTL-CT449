import axios from "axios";

const api = axios.create({
  baseURL: import.meta.env.VITE_API_URL || "/api",
  withCredentials: true,
  headers: { "Content-Type": "application/json" }
});

export function errorMessage(error, fallback = "Có lỗi xảy ra, vui lòng thử lại") {
  if (error?.response?.data?.message) return error.response.data.message;
  if (error?.request && !error?.response) return "Không kết nối được máy chủ. Hãy kiểm tra backend đang chạy.";
  return fallback;
}

const PUBLIC_AUTH = ["/auth/login", "/auth/register", "/auth/me", "/auth/quen-mat-khau", "/auth/dat-lai-mat-khau"];
api.interceptors.response.use(
  res => res,
  error => {
    const url = error?.config?.url || "";
    if (error?.response?.status === 401 && !PUBLIC_AUTH.some(path => url.startsWith(path))) {
      window.dispatchEvent(new CustomEvent("auth:expired"));
    }
    return Promise.reject(error);
  }
);

export default api;
