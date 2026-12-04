<script setup>
import { computed, ref, watch } from "vue";
import { useRoute } from "vue-router";
import { notificationState } from "../stores/notifications";
import SidebarDecor from "./SidebarDecor.vue";
import SidebarArt from "./SidebarArt.vue";

// Thanh tab cố định dưới đáy cho độc giả trên màn hình hẹp (điện thoại, máy tính bảng dọc).
// Các mục có tab: true hiện thẳng; mục còn lại cùng Thông báo, Tài khoản, Đăng xuất nằm trong nút "Thêm".
const props = defineProps({
  menu: { type: Array, required: true } // readerMenu trong config/menu.js
});
const emit = defineEmits(["logout"]);

const route = useRoute();
const tabs = computed(() => props.menu.filter(m => m.tab));
const more = computed(() => [
  ...props.menu.filter(m => !m.tab),
  { to: "/thong-bao", short: "Thông báo", icon: "bi-bell" },
  { to: "/tai-khoan", short: "Tài khoản", icon: "bi-person-circle" }
]);
// Nút "Thêm" sáng khi đang ở một trang nằm trong danh sách "Thêm".
const moreActive = computed(() => more.value.some(m => route.path.startsWith(m.to)));

const moreOpen = ref(false);
// Chuyển trang thì đóng bảng "Thêm".
watch(() => route.fullPath, () => { moreOpen.value = false; });

// Đóng bảng rồi đăng xuất.
function logout() {
  moreOpen.value = false;
  emit("logout");
}
</script>

<template>
  <div class="d-lg-none">
    <div v-if="moreOpen" class="tabbar-backdrop" @click="moreOpen = false"></div>
    <!-- Bảng "Thêm" giống một sidebar thu nhỏ: nền tím đậm, mục đang mở sáng xanh ngọc, chồng sách mờ ở đáy -->
    <div v-if="moreOpen" id="tabbar-more" class="tabbar-sheet tv-dark-surface" role="menu" aria-label="Mục khác">
      <div class="tv-decor-corner"><SidebarDecor /></div>
      <div class="tv-art"><SidebarArt /></div>
      <router-link v-for="m in more" :key="m.to" :to="m.to" class="tabbar-sheet-item" role="menuitem">
        <i class="bi" :class="m.icon" aria-hidden="true"></i>{{ m.short }}
        <span v-if="m.to === '/thong-bao' && notificationState.unread" class="badge rounded-pill text-bg-danger ms-auto">{{ notificationState.unread }}</span>
      </router-link>
      <button type="button" class="tabbar-sheet-item tabbar-logout" role="menuitem" @click="logout">
        <i class="bi bi-box-arrow-right" aria-hidden="true"></i>Đăng xuất
      </button>
    </div>
    <nav class="reader-tabbar" aria-label="Điều hướng nhanh">
      <router-link v-for="m in tabs" :key="m.to" :to="m.to" class="tabbar-item" active-class="active">
        <i class="bi" :class="m.icon" aria-hidden="true"></i><span>{{ m.short }}</span>
      </router-link>
      <button type="button" class="tabbar-item" :class="{ active: moreOpen || moreActive }" aria-controls="tabbar-more"
        :aria-expanded="moreOpen" @click="moreOpen = !moreOpen">
        <i class="bi bi-grid" aria-hidden="true"></i><span>Thêm</span>
      </button>
    </nav>
  </div>
</template>
