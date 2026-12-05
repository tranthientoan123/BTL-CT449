<script setup>
import { computed } from "vue";
import { useRoute } from "vue-router";
import LogoMark from "./LogoMark.vue";
import UserAvatar from "./UserAvatar.vue";
import GlobalSearch from "./GlobalSearch.vue";
import ThemeToggle from "./ThemeToggle.vue";
import { auth } from "../stores/auth";
import { notificationState } from "../stores/notifications";

// Thanh điều hướng ngang của độc giả: logo, menu, chuông thông báo, đổi giao diện sáng/tối, tài khoản.
// Thanh điều hướng ngang của độc giả: hàng trên màu tím đậm (logo, menu, thông báo, tài khoản),
// hàng dưới là ô tìm kiếm chung. Trên điện thoại menu ẩn đi (đã có thanh tab dưới đáy).
defineProps({
  menu: { type: Array, required: true } // readerMenu trong config/menu.js
});
const emit = defineEmits(["logout"]);

const route = useRoute();
// Trang chủ đã có ô tìm kiếm lớn giữa banner nên không hiện thêm hàng tìm kiếm.
const showSearch = computed(() => route.name !== "trang-chu");
const displayName = computed(() => auth.account?.ten || auth.account?.email || auth.account?.soDienThoai || "");
</script>

<template>
  <header class="reader-header">
    <div class="reader-nav">
      <div class="reader-container reader-nav-inner">
        <router-link to="/trang-chu" class="reader-brand" aria-label="Về trang chủ">
          <LogoMark :size="40" />
          <span>THƯ VIỆN</span>
        </router-link>
        <nav class="reader-links d-none d-lg-flex" aria-label="Điều hướng chính">
          <router-link v-for="m in menu" :key="m.to" :to="m.to" class="reader-link" active-class="active">
            <i class="bi" :class="m.icon" aria-hidden="true"></i>{{ m.short }}
          </router-link>
        </nav>
        <div class="reader-actions">
          <ThemeToggle button-class="reader-icon-btn" />
          <router-link to="/thong-bao" class="reader-icon-btn" :aria-label="`Thông báo, ${notificationState.unread} chưa đọc`" title="Thông báo">
            <i class="bi bi-bell" aria-hidden="true"></i>
            <span v-if="notificationState.unread" class="badge rounded-pill text-bg-danger">
              {{ notificationState.unread > 99 ? "99+" : notificationState.unread }}
            </span>
          </router-link>
          <router-link to="/tai-khoan" class="reader-user d-none d-lg-flex" title="Tài khoản của tôi">
            <UserAvatar :src="auth.account.anhDaiDien" :name="displayName" :size="36" />
            <span class="reader-user-name">{{ displayName }}</span>
          </router-link>
          <button type="button" class="reader-icon-btn d-none d-lg-inline-grid" title="Đăng xuất" aria-label="Đăng xuất" @click="emit('logout')">
            <i class="bi bi-box-arrow-right" aria-hidden="true"></i>
          </button>
        </div>
      </div>
    </div>
    <div v-if="showSearch" class="reader-searchbar">
      <div class="reader-container"><GlobalSearch /></div>
    </div>
  </header>
</template>
