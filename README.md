# Website quản lý mượn sách – CT449

Đồ án môn CT449: hệ thống quản lý thư viện (mượn trả sách) cho ba vai trò **độc giả**, **thủ thư** và **quản trị viên**.

| Thư mục | Nội dung |
|---|---|
| [`backend/`](backend) | REST API: Node.js, Express 5, MongoDB (Mongoose), phiên đăng nhập lưu trong MongoDB |
| [`frontend/`](frontend) | Giao diện web: Vue 3, Vue Router, Bootstrap 5, Vite |

## Chạy nhanh

Yêu cầu: Node.js 20 trở lên và MongoDB đang chạy.

```bash
# 1. Backend: http://localhost:3000
cd backend
cp .env.example .env      # sửa MONGODB_URI, SESSION_SECRET...
npm install
npm run seed              # (tuỳ chọn) tạo dữ liệu mẫu
npm run dev

# 2. Frontend: http://localhost:5173 (chuyển /api sang backend)
cd ../frontend
npm install
npm run dev               # cổng thủ thư / admin
npm run dev:docgia        # (tuỳ chọn) cổng độc giả: http://localhost:5174
```

Hai cổng giữ phiên đăng nhập riêng, nên có thể đăng nhập admin ở 5173 và độc giả ở 5174 cùng lúc trên một trình duyệt.

Khi triển khai: chạy `npm run build` trong `frontend/`, backend sẽ tự phục vụ `frontend/dist` tại cùng địa chỉ `http://localhost:3000`.

Chi tiết cấu hình, API và kiểm thử xem [backend/README.md](backend/README.md) và [frontend/README.md](frontend/README.md).
