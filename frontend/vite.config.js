import { defineConfig } from "vite";
import vue from "@vitejs/plugin-vue";

// Khi chạy "npm run dev", mọi request /api và /uploads được chuyển sang backend Express (cổng 3000).
// Nhờ vậy cookie phiên đăng nhập (qtlv.sid) dùng chung một địa chỉ, không cần cấu hình CORS.
export default defineConfig({
  plugins: [vue()],
  server: {
    port: 5173,
    proxy: {
      "/api": "http://localhost:3000",
      "/uploads": "http://localhost:3000"
    }
  }
});
