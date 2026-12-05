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
import ReaderTopNav from "./components/ReaderTopNav.vue";
import ReaderTabBar from "./components/ReaderTabBar.vue";
import ReaderFooter from "./components/ReaderFooter.vue";
import ReaderSideDecor from "./components/ReaderSideDecor.vue";
import ThemeToggle from "./components/ThemeToggle.vue";
import { adminMenu, readerMenu, staffMenuGroups } from "./config/menu";

// Khung ứng dụng: độc giả dùng menu ngang + thanh tab dưới (mobile); thủ thư/admin dùng sidebar chia nhóm.
// Trang đăng nhập/đăng ký (meta.public) hiển thị không có khung.
const route = useRoute();
const router = useRouter();
const sidebarOpen = ref(false);
const isPublic = computed(() => route.meta.public);

// Sidebar chỉ dùng cho thủ thư/admin; độc giả dùng menu ngang (ReaderTopNav) và thanh tab dưới đáy (ReaderTabBar).
const menuGroups = computed(() => [
  ...staffMenuGroups,
  ...(auth.isAdmin ? [{ label: "Quản trị", items: adminMenu }] : [])
]);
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
  <!-- Độc giả: menu ngang trên cùng, nội dung căn giữa, thanh tab dưới đáy trên điện thoại -->
  <div v-else-if="auth.account && auth.isReader" class="app-main reader-shell">
    <ReaderSideDecor />
    <ReaderTopNav :menu="readerMenu" @logout="onLogout" />
    <main class="page-content reader-container"><router-view /></main>
    <ReaderFooter :menu="readerMenu" />
    <ReaderTabBar :menu="readerMenu" @logout="onLogout" />
  </div>
  <div v-else-if="auth.account" class="app-shell">
    <div v-if="sidebarOpen" class="sidebar-backdrop d-lg-none" @click="sidebarOpen = false"></div>
    <aside class="app-sidebar" :class="{ open: sidebarOpen }" aria-label="Thanh bên">
      <SidebarDecor />
      <!-- Đầu sidebar: logo nằm ngang, cao bằng thanh trên cùng, đường kẻ dưới nối liền với đường viền thanh trên -->
      <router-link :to="homeRoute()" class="sidebar-brand" aria-label="Về trang chủ">
        <LogoMark :size="46" />
        <span class="min-w-0">
          <span class="brand-name">THƯ VIỆN</span>
          <span class="brand-sub">{{ auth.isAdmin ? "Trang quản trị" : "Trang thủ thư" }}</span>
        </span>
      </router-link>
      <!-- Menu chia nhóm theo công việc, đặt chung trong một khung kính mờ -->
      <nav class="sidebar-nav" aria-label="Điều hướng chính">
        <div class="sidebar-panel">
          <section v-for="group in menuGroups" :key="group.label" class="nav-section" :aria-label="group.label">
            <div class="nav-group">{{ group.label }}</div>
            <router-link v-for="m in group.items" :key="m.to" :to="m.to" class="nav-link"
              :exact-active-class="m.exact ? 'active' : ''" :active-class="m.exact ? '' : 'active'">
              <i class="bi" :class="m.icon" aria-hidden="true"></i>{{ m.label }}
            </router-link>
          </section>
        </div>
      </nav>
      <div class="sidebar-art"><SidebarArt /></div>
      <div class="sidebar-user">
        <router-link to="/tai-khoan" class="user-link" title="Tài khoản của tôi">
          <UserAvatar :src="auth.account.anhDaiDien" :name="displayName" :size="42" />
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
        <ThemeToggle class="ms-auto" />
        <router-link to="/thong-bao" class="btn-icon" :aria-label="`Thông báo, ${notificationState.unread} chưa đọc`" title="Thông báo">
          <i class="bi bi-bell" aria-hidden="true"></i>
          <span v-if="notificationState.unread" class="badge rounded-pill text-bg-danger">
            {{ notificationState.unread > 99 ? "99+" : notificationState.unread }}
          </span>
        </router-link>
      </header>
      <main class="page-content"><router-view /></main>
    </div>
  </div>
  <div class="toast-container position-fixed bottom-0 end-0 p-3" :class="{ 'above-tabbar': auth.isReader }" aria-live="polite">
    <div v-for="t in toasts" :key="t.id" class="toast show align-items-center border-0"
      :class="t.type === 'success' ? 'text-bg-success' : 'text-bg-danger'" role="status">
      <div class="toast-body">{{ t.message }}</div>
    </div>
  </div>
</template>
