# Frontend – Thư Viện

Giao diện web cho hệ thống quản lý mượn sách, dùng chung một ứng dụng cho ba vai trò: **độc giả**, **thủ thư** và **quản trị viên**. Dữ liệu lấy từ backend trong thư mục `../backend` (Express + MongoDB).

**Công nghệ:** Vue 3 (Composition API, `<script setup>`), Vue Router 4, Axios, Bootstrap 5 và Bootstrap Icons, phông Be Vietnam Pro, Vite.

**Giao diện:** sidebar tím đậm (logo, menu theo vai trò, hình minh họa chìm, thẻ người dùng và nút đăng xuất), thanh trên cùng có một ô tìm kiếm và chuông thông báo. Bảng màu và các lớp dùng chung (`stat-tile`, `status-badge`, `btn-action`...) khai báo trong `src/style.css`.

**Ô tìm kiếm:** mỗi trang chỉ có ô trên thanh trên cùng. Ở trang danh sách (Sách, Độc giả, Phiếu mượn...) ô này lọc dữ liệu của trang; ở các trang khác nó tìm nhanh sách, độc giả, phiếu mượn trên toàn hệ thống.

## Chạy khi phát triển

Yêu cầu: Node.js 20 trở lên; backend đang chạy ở `http://localhost:3000` (xem README của backend).

```bash
npm install
npm run dev        # http://localhost:5173 (thủ thư / admin)
npm run dev:docgia # http://localhost:5174 (độc giả)
```

Hai cổng chạy song song được. Trình duyệt dùng chung cookie cho mọi cổng của localhost, nên proxy của mỗi cổng đổi tên cookie phiên (`qtlv-nhanvien.sid`, `qtlv-docgia.sid`); backend vẫn chỉ thấy `qtlv.sid`. Nhờ vậy đăng nhập ở cổng này không đè phiên ở cổng kia.

Vite chuyển các request `/api` và `/uploads` sang `http://localhost:3000`, nên cookie đăng nhập dùng chung một địa chỉ và không cần cấu hình CORS. Muốn trỏ tới backend khác khi build, đặt biến `VITE_API_URL`.

## Build

```bash
npm run build      # tạo thư mục dist/
```

Đặt thư mục này cạnh backend, tức `BTL/frontend` và `BTL/backend`. Khi đó backend tự phục vụ `dist/` tại `http://localhost:3000`; nếu đặt ở chỗ khác thì khai báo `FRONTEND_DIST` trong `.env` của backend.

## Chức năng theo vai trò

| Vai trò | Trang |
|---|---|
| Khách | Đăng nhập (ghi nhớ đăng nhập, hiện/ẩn mật khẩu), Đăng ký độc giả, Quên mật khẩu, Đặt lại mật khẩu |
| Độc giả | Trang chủ, Tra cứu sách (lọc thể loại, giỏ mượn), Phiếu mượn của tôi (gia hạn, hủy yêu cầu), Liên hệ với chúng tôi |
| Thủ thư | Tổng quan, Phiếu mượn (duyệt, giao sách, nhận trả, thu phạt), Sách, Độc giả, Nhà xuất bản, Liên hệ từ độc giả. Được xem, thêm, sửa nhưng **không có quyền xóa** |
| Quản trị viên | Toàn bộ quyền của thủ thư và quyền xóa, cùng Nhân viên, Quản lý tài khoản, Yêu cầu xóa (duyệt yêu cầu xóa tài khoản) |
| Mọi tài khoản | Thông báo, Tài khoản của tôi (sửa thông tin, đổi mật khẩu; độc giả và nhân viên gửi yêu cầu xóa tài khoản) |

Trang không thuộc vai trò hiện tại sẽ tự chuyển về trang chủ của vai trò đó (cấu hình ở `src/router/index.js`).

## Cấu trúc thư mục

```
src/
├── main.js, App.vue      Khởi tạo ứng dụng; khung trang (sidebar theo vai trò, thanh trên cùng, thẻ tài khoản)
├── router/               Khai báo trang và phân quyền theo vai trò
├── services/             api.js (axios, xử lý hết phiên), resources.js (hàm gọi từng API)
├── stores/               Trạng thái dùng chung: auth (đăng nhập), notifications (số chưa đọc), toast, pageSearch (ô tìm kiếm dùng chung)
├── config/               fields.js (cấu hình form thêm/sửa), library.js (thông tin thư viện, chủ đề liên hệ)
├── utils/                format.js (ngày, tiền, tìm kiếm không dấu), validators.js, loanStatus.js
├── components/           Thành phần dùng lại: BaseModal, ConfirmDialog, CatalogPage, EntityForm, PageHeader, GlobalSearch, BarChart, BookCover (ảnh bìa sách), StatusBadge, UserAvatar, LogoMark, SidebarArt...
└── views/                Mỗi file là một trang (xem bảng bên dưới)
```

| Nhóm | View |
|---|---|
| Xác thực | `LoginView`, `RegisterView`, `ForgotPasswordView`, `ResetPasswordView` |
| Độc giả | `ReaderHomeView`, `ReaderCatalogView`, `MyLoansView`, `ContactView` |
| Thủ thư / admin | `DashboardView`, `PhieuMuonView`, `SachView`, `DocGiaView`, `NhaXuatBanView`, `NhanVienView`, `ContactAdminView` |
| Chỉ admin | `AccountManagementView`, `DeletionRequestsView` |
| Dùng chung | `AccountView` (tài khoản của tôi), `NotificationsView` |

**Quy ước đặt tên:**
- **Component và view:** PascalCase, view kết thúc bằng `View`.
- **Biến và hàm:** camelCase.
- **Thuật ngữ nghiệp vụ:** tiếng Việt không dấu, trùng với tên trường của backend (`ngayHenTra`, `trangThaiPhat`).
- **Service:** đặt theo tài nguyên API (`sachService`, `yeuCauXoaTaiKhoanService`).
- **Đường dẫn trang:** tiếng Việt dạng kebab-case (`/phieu-cua-toi`).

Thông tin thư viện hiển thị ở Trang chủ và Liên hệ (địa chỉ, giờ mở cửa) sửa trong `src/config/library.js`.
