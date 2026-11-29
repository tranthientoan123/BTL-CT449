import axios from "axios";

// Một axios client dùng chung. Backend dùng cookie phiên nên phải gửi kèm cookie (withCredentials).
const api = axios.create({
  baseURL: import.meta.env.VITE_API_URL || "/api",
  withCredentials: true,
  headers: { "Content-Type": "application/json" }
});

// Lấy câu thông báo lỗi tiếng Việt do backend trả về (trường message).
export function errorMessage(error, fallback = "Có lỗi xảy ra, vui lòng thử lại") {
  if (error?.response?.data?.message) return error.response.data.message;
  if (error?.request && !error?.response) return "Không kết nối được máy chủ. Hãy kiểm tra backend đang chạy.";
  // Có phản hồi nhưng không phải từ backend (vd. GitHub Pages trả 404/405 vì không có API):
  // giao diện đang chạy mà không trỏ tới backend nào.
  if ([404, 405, 502, 503, 504].includes(error?.response?.status) && typeof error.response.data !== "object") {
    return "Không tìm thấy máy chủ API. Bản giao diện này chưa được kết nối với backend.";
  }
  return fallback;
}

// Hết phiên đăng nhập: chuyển về trang đăng nhập.
// Bỏ qua các API công khai (đăng nhập sai trả 401 nhưng không phải hết phiên) và /auth/me (dùng để kiểm tra phiên).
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

// Ảnh do backend lưu có dạng "/uploads/...". Khi API ở tên miền khác (VITE_API_URL là địa chỉ đầy đủ,
// vd. khi giao diện chạy trên GitHub Pages) thì phải ghép thêm địa chỉ backend, nếu không ảnh sẽ được tìm trên tên miền của giao diện.
const API_ORIGIN = /^https?:\/\//.test(import.meta.env.VITE_API_URL || "") ? new URL(import.meta.env.VITE_API_URL).origin : "";
export function assetUrl(path) {
  return typeof path === "string" && path.startsWith("/uploads/") ? API_ORIGIN + path : path;
}

export default api;
