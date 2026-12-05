import { createRouter, createWebHistory } from "vue-router";
import { auth, homeRoute, loadSession } from "../stores/auth";

// Định tuyến: trang công khai (đăng nhập, đăng ký...), trang thủ thư/admin và trang độc giả.
// Chưa đăng nhập thì chuyển tới trang đăng nhập (kèm ?next=); vào trang không đúng vai trò thì về trang chủ của vai trò đó.
const STAFF = ["admin", "nhanvien"];
const ADMIN = ["admin"];
const READER = ["docgia"];

// meta.public: trang không cần đăng nhập; meta.guestOnly: đã đăng nhập thì chuyển về trang chủ theo vai trò.
// meta.roles: vai trò được vào; không khai báo nghĩa là mọi tài khoản đã đăng nhập.
const routes = [
  { path: "/dang-nhap", name: "login", component: () => import("../views/LoginView.vue"), meta: { public: true, guestOnly: true, title: "Đăng nhập" } },
  { path: "/dang-ky", name: "register", component: () => import("../views/RegisterView.vue"), meta: { public: true, guestOnly: true, title: "Đăng ký" } },
  { path: "/quen-mat-khau", name: "forgot", component: () => import("../views/ForgotPasswordView.vue"), meta: { public: true, guestOnly: true, title: "Quên mật khẩu" } },
  { path: "/dat-lai-mat-khau", name: "reset", component: () => import("../views/ResetPasswordView.vue"), meta: { public: true, title: "Đặt lại mật khẩu" } },

  // Thủ thư và quản trị viên
  { path: "/", name: "dashboard", component: () => import("../views/DashboardView.vue"), meta: { title: "Tổng quan", roles: STAFF } },
  { path: "/phieu-muon", name: "phieu-muon", component: () => import("../views/PhieuMuonView.vue"), meta: { title: "Phiếu mượn", roles: STAFF } },
  { path: "/sach", name: "sach", component: () => import("../views/SachView.vue"), meta: { title: "Sách", roles: STAFF } },
  { path: "/doc-gia", name: "doc-gia", component: () => import("../views/DocGiaView.vue"), meta: { title: "Độc giả", roles: STAFF } },
  { path: "/nha-xuat-ban", name: "nha-xuat-ban", component: () => import("../views/NhaXuatBanView.vue"), meta: { title: "Nhà xuất bản", roles: STAFF } },
  { path: "/nhan-vien", name: "nhan-vien", component: () => import("../views/NhanVienView.vue"), meta: { title: "Nhân viên", roles: ADMIN } },
  { path: "/lien-he-doc-gia", name: "lien-he-admin", component: () => import("../views/ContactAdminView.vue"), meta: { title: "Liên hệ từ độc giả", roles: STAFF } },
  { path: "/quan-ly-danh-gia", name: "danh-gia-admin", component: () => import("../views/ReviewAdminView.vue"), meta: { title: "Đánh giá sách", roles: STAFF } },
  { path: "/quan-ly-trich-dan", name: "trich-dan-admin", component: () => import("../views/QuoteAdminView.vue"), meta: { title: "Trích dẫn", roles: STAFF } },
  { path: "/quan-ly-tai-khoan", name: "tai-khoan-admin", component: () => import("../views/AccountManagementView.vue"), meta: { title: "Quản lý tài khoản", roles: ADMIN } },
  { path: "/yeu-cau-xoa-tai-khoan", name: "yeu-cau-xoa", component: () => import("../views/DeletionRequestsView.vue"), meta: { title: "Yêu cầu xóa tài khoản", roles: ADMIN } },

  // Độc giả
  { path: "/trang-chu", name: "trang-chu", component: () => import("../views/ReaderHomeView.vue"), meta: { title: "Trang chủ", roles: READER } },
  { path: "/lien-he", name: "lien-he", component: () => import("../views/ContactView.vue"), meta: { title: "Liên hệ với chúng tôi", roles: READER } },
  { path: "/tra-cuu", name: "tra-cuu", component: () => import("../views/ReaderCatalogView.vue"), meta: { title: "Tra cứu sách", roles: READER } },
  { path: "/phieu-cua-toi", name: "phieu-cua-toi", component: () => import("../views/MyLoansView.vue"), meta: { title: "Phiếu mượn của tôi", roles: READER } },
  { path: "/tu-sach", name: "tu-sach", component: () => import("../views/MyShelfView.vue"), meta: { title: "Tủ sách của tôi", roles: READER } },
  { path: "/trich-dan", name: "trich-dan", component: () => import("../views/QuotesView.vue"), meta: { title: "Trích dẫn", roles: READER } },

  // Mọi tài khoản
  { path: "/thong-bao", name: "thong-bao", component: () => import("../views/NotificationsView.vue"), meta: { title: "Thông báo" } },
  { path: "/tai-khoan", name: "tai-khoan", component: () => import("../views/AccountView.vue"), meta: { title: "Tài khoản của tôi" } },

  { path: "/:pathMatch(.*)*", redirect: () => (auth.account ? homeRoute() : "/dang-nhap") }
];

// Đường dẫn gốc lấy theo cấu hình build (vd. /BTL-CT449/ khi chạy trên GitHub Pages) để URL giữ đúng tiền tố.
const router = createRouter({
  history: createWebHistory(import.meta.env.BASE_URL),
  routes,
  linkActiveClass: "active"
});

router.beforeEach(async to => {
  if (!auth.checked) await loadSession();
  if (to.meta.public) {
    return to.meta.guestOnly && auth.account ? homeRoute() : true;
  }
  if (!auth.account) return { name: "login", query: { next: to.fullPath } };
  if (to.meta.roles && !to.meta.roles.includes(auth.account.vaiTro)) return homeRoute();
  return true;
});

router.afterEach(to => {
  document.title = to.meta.title ? `${to.meta.title} – Thư Viện` : "Thư Viện";
});

export default router;
