import { defineConfig } from "vite";
import vue from "@vitejs/plugin-vue";

// Khi chạy "npm run dev", mọi request /api và /uploads được chuyển sang backend Express (cổng 3000).
// Nhờ vậy cookie phiên đăng nhập (qtlv.sid) dùng chung một địa chỉ, không cần cấu hình CORS.
// changeOrigin: false giữ nguyên header Host (localhost:5173) để khớp với header Origin của trình duyệt;
// nếu đổi Host thành localhost:3000, backend sẽ coi request ghi dữ liệu là từ trang lạ (chống CSRF) và trả 403.
const backend = { target: "http://localhost:3000", changeOrigin: false };

export default defineConfig({
  plugins: [vue()],
  server: {
    port: 5173,
    proxy: {
      "/api": backend,
      "/uploads": backend
    }
  }
});
