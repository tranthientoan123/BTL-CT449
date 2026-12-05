import { defineConfig } from "vite";
import vue from "@vitejs/plugin-vue";

// Khi chạy dev, mọi request /api và /uploads được chuyển sang backend Express (cổng 3000).
// Nhờ vậy cookie phiên đăng nhập dùng chung một địa chỉ với giao diện, không cần cấu hình CORS.
// changeOrigin: false giữ nguyên header Host (localhost:5173) để khớp với header Origin của trình duyệt;
// nếu đổi Host thành localhost:3000, backend sẽ coi request ghi dữ liệu là từ trang lạ (chống CSRF) và trả 403.
//
// Có hai cổng để mở song song khi demo:
//   npm run dev         -> http://localhost:5173 cho thủ thư / admin
//   npm run dev:docgia  -> http://localhost:5174 cho độc giả
// Trình duyệt dùng chung cookie cho mọi cổng của localhost, nên nếu để nguyên, đăng nhập ở cổng này
// sẽ đè phiên ở cổng kia. Vì vậy mỗi cổng đổi tên cookie phiên khi đi qua proxy: backend vẫn chỉ thấy
// "qtlv.sid", còn trình duyệt giữ hai cookie riêng cho hai cổng.
const BACKEND_COOKIE = "qtlv.sid";
const PORTALS = {
  nhanvien: { port: 5173, cookie: "qtlv-nhanvien.sid" },
  docgia: { port: 5174, cookie: "qtlv-docgia.sid" }
};
const PORTAL_COOKIES = Object.values(PORTALS).map(p => p.cookie);

const cookieName = pair => pair.slice(0, pair.indexOf("="));

function backendProxy(portalCookie) {
  return {
    target: "http://localhost:3000",
    changeOrigin: false,
    configure(proxy) {
      // Gửi lên backend: chỉ giữ cookie phiên của cổng này, đổi về tên backend dùng.
      proxy.on("proxyReq", proxyReq => {
        const header = proxyReq.getHeader("cookie");
        if (!header) return;
        const pairs = String(header).split(/;\s*/).filter(Boolean).flatMap(pair => {
          const name = cookieName(pair);
          if (name === portalCookie) return [BACKEND_COOKIE + pair.slice(name.length)];
          if (name === BACKEND_COOKIE || PORTAL_COOKIES.includes(name)) return [];
          return [pair];
        });
        if (pairs.length) proxyReq.setHeader("cookie", pairs.join("; "));
        else proxyReq.removeHeader("cookie");
      });
      // Trả về trình duyệt: cookie phiên (kể cả lệnh xóa cookie khi đăng xuất) mang tên riêng của cổng.
      proxy.on("proxyRes", proxyRes => {
        const setCookie = proxyRes.headers["set-cookie"];
        if (!setCookie) return;
        proxyRes.headers["set-cookie"] = setCookie.map(c =>
          cookieName(c) === BACKEND_COOKIE ? portalCookie + c.slice(BACKEND_COOKIE.length) : c
        );
      });
    }
  };
}

export default defineConfig(({ mode }) => {
  const portal = mode === "docgia" ? PORTALS.docgia : PORTALS.nhanvien;
  const backend = backendProxy(portal.cookie);
  return {
    plugins: [vue()],
    server: {
      port: portal.port,
      strictPort: true,
      proxy: {
        "/api": backend,
        "/uploads": backend
      }
    }
  };
});
