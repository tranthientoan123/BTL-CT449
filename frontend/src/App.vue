<script setup>
import { computed, onBeforeUnmount, onMounted, ref, watch } from "vue";
import { useRoute, useRouter } from "vue-router";
import { auth, homeRoute, logout } from "./stores/auth";
import { toasts } from "./stores/toast";
import { notificationState, refreshUnread } from "./stores/notifications";
import UserAvatar from "./components/UserAvatar.vue";
import LogoMark from "./components/LogoMark.vue";
import SidebarArt from "./components/SidebarArt.vue";
import SidebarDecor from "./components/SidebarDecor.vue";
import GlobalSearch from "./components/GlobalSearch.vue";

const route = useRoute();
const router = useRouter();
const sidebarOpen = ref(false);
const isPublic = computed(() => route.meta.public);

// Menu theo vai trò. exact: chỉ sáng khi đúng đường dẫn (dùng cho trang chủ "/").
const staffMenu = [
  { to: "/", label: "Tổng quan", icon: "bi-house-door", exact: true },
  { to: "/phieu-muon", label: "Phiếu mượn", icon: "bi-file-earmark-text" },
  { to: "/sach", label: "Sách", icon: "bi-book" },
  { to: "/doc-gia", label: "Độc giả", icon: "bi-people-fill" },
  { to: "/nha-xuat-ban", label: "Nhà xuất bản", icon: "bi-bank" },
  { to: "/lien-he-doc-gia", label: "Liên hệ độc giả", icon: "bi-chat-left-dots" },
  { to: "/quan-ly-danh-gia", label: "Đánh giá sách", icon: "bi-star" },
  { to: "/quan-ly-trich-dan", label: "Trích dẫn", icon: "bi-quote" }
];
const adminMenu = [
  { to: "/nhan-vien", label: "Nhân viên", icon: "bi-gear-fill" },
  { to: "/quan-ly-tai-khoan", label: "Quản lý tài khoản", icon: "bi-shield-lock" },
  { to: "/yeu-cau-xoa-tai-khoan", label: "Yêu cầu xóa", icon: "bi-person-x" }
];
const readerMenu = [
  { to: "/trang-chu", label: "Trang chủ", icon: "bi-house-door" },
  { to: "/tra-cuu", label: "Tra cứu sách", icon: "bi-search" },
  { to: "/phieu-cua-toi", label: "Phiếu mượn của tôi", icon: "bi-journal-bookmark" },
  { to: "/tu-sach", label: "Tủ sách của tôi", icon: "bi-heart" },
  { to: "/trich-dan", label: "Trích dẫn", icon: "bi-quote" },
  { to: "/lien-he", label: "Liên hệ", icon: "bi-chat-dots" }
];
const menuGroups = computed(() => {
  if (auth.isReader) return [{ label: null, items: readerMenu }];
  return [
    { label: null, items: staffMenu },
    ...(auth.isAdmin ? [{ label: "Quản trị", items: adminMenu }] : [])
  ];
});
const roleLabel = computed(() => ({ admin: "Quản trị viên", nhanvien: "Thủ thư", docgia: "Độc giả" })[auth.account?.vaiTro] || "");
const displayName = computed(() => auth.account?.ten || auth.account?.email || auth.account?.soDienThoai || "");

watch(() => route.fullPath, () => {
  sidebarOpen.value = false;
  if (auth.account && !route.meta.public) refreshUnread();
});

// Đăng xuất rồi về trang đăng nhập kèm thông báo "đã đăng xuất".
async function onLogout() {
  await logout();
  router.push({ name: "login", query: { tb: "dangXuat" } });
}

// Phiên đăng nhập hết hạn (api.js phát sự kiện auth:expired khi nhận 401):
// xóa tài khoản đang lưu và chuyển về trang đăng nhập, nhớ trang hiện tại để quay lại sau.
function onExpired() {
  auth.account = null;
  if (!route.meta.public) router.push({ name: "login", query: { tb: "hetPhien", next: route.fullPath } });
}
onMounted(() => window.addEventListener("auth:expired", onExpired));
onBeforeUnmount(() => window.removeEventListener("auth:expired", onExpired));
</script>

<template>
  <router-view v-if="isPublic" />
  <div v-else-if="auth.account" class="app-shell">
    <div v-if="sidebarOpen" class="sidebar-backdrop d-lg-none" @click="sidebarOpen = false"></div>
    <aside class="app-sidebar" :class="{ open: sidebarOpen, compact: auth.isAdmin }" aria-label="Điều hướng chính">
      <SidebarDecor />
      <router-link :to="homeRoute()" class="sidebar-brand" aria-label="Về trang chủ">
        <LogoMark :size="96" />
        <span class="brand-name">THƯ VIỆN</span>
      </router-link>
      <nav class="sidebar-nav">
        <template v-for="group in menuGroups" :key="group.label || 'main'">
          <div v-if="group.label" class="nav-group">{{ group.label }}</div>
          <router-link v-for="m in group.items" :key="m.to" :to="m.to" class="nav-link"
            :exact-active-class="m.exact ? 'active' : ''" :active-class="m.exact ? '' : 'active'">
            <i class="bi" :class="m.icon" aria-hidden="true"></i>{{ m.label }}
          </router-link>
        </template>
      </nav>
      <div class="sidebar-art"><SidebarArt /></div>
      <div class="sidebar-user">
        <router-link to="/tai-khoan" class="user-link" title="Tài khoản của tôi">
          <UserAvatar :src="auth.account.anhDaiDien" :name="displayName" :size="50" />
          <span class="min-w-0">
            <span class="d-block user-role">{{ roleLabel }}</span>
            <span class="d-block user-name">{{ displayName }}</span>
          </span>
        </router-link>
        <button type="button" class="btn-logout" title="Đăng xuất" aria-label="Đăng xuất" @click="onLogout">
          <i class="bi bi-box-arrow-right" aria-hidden="true"></i>
        </button>
      </div>
    </aside>

    <div class="app-main">
      <header class="app-topbar">
        <button type="button" class="btn-icon d-lg-none" aria-label="Mở menu" @click="sidebarOpen = true">
          <i class="bi bi-list" aria-hidden="true"></i>
        </button>
        <GlobalSearch />
        <router-link to="/thong-bao" class="btn-icon ms-auto" :aria-label="`Thông báo, ${notificationState.unread} chưa đọc`" title="Thông báo">
          <i class="bi bi-bell" aria-hidden="true"></i>
          <span v-if="notificationState.unread" class="badge rounded-pill text-bg-danger">
            {{ notificationState.unread > 99 ? "99+" : notificationState.unread }}
          </span>
        </router-link>
      </header>
      <main class="page-content"><router-view /></main>
    </div>
  </div>
  <div class="toast-container position-fixed bottom-0 end-0 p-3" aria-live="polite">
    <div v-for="t in toasts" :key="t.id" class="toast show align-items-center border-0"
      :class="t.type === 'success' ? 'text-bg-success' : 'text-bg-danger'" role="status">
      <div class="toast-body">{{ t.message }}</div>
    </div>
  </div>
</template>
