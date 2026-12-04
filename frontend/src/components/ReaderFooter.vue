<script setup>
import LogoMark from "./LogoMark.vue";
import SidebarDecor from "./SidebarDecor.vue";
import SidebarArt from "./SidebarArt.vue";
import { LIBRARY_INFO } from "../config/library";

// Chân trang của các trang độc giả: cùng nền và họa tiết với sidebar quản trị.
// Gồm thông tin thư viện, liên kết nhanh, giờ mở cửa và liên hệ.
defineProps({
  menu: { type: Array, required: true } // readerMenu trong config/menu.js
});
const year = new Date().getFullYear();
</script>

<template>
  <footer class="reader-footer tv-dark-surface">
    <div class="tv-decor-corner"><SidebarDecor /></div>
    <div class="tv-art"><SidebarArt /></div>
    <div class="reader-container reader-footer-inner">
      <div class="row g-4">
        <div class="col-lg-4">
          <router-link to="/trang-chu" class="reader-brand mb-2" aria-label="Về trang chủ">
            <LogoMark :size="56" />
            <span class="fs-4">{{ LIBRARY_INFO.name.toUpperCase() }}</span>
          </router-link>
          <p class="footer-muted mb-3">{{ LIBRARY_INFO.slogan }}. Tra cứu, đặt mượn trực tuyến và nhận sách tại quầy.</p>
          <router-link to="/tra-cuu" class="btn btn-primary btn-sm fw-bold"><i class="bi bi-search me-1" aria-hidden="true"></i>Tra cứu sách</router-link>
        </div>
        <div class="col-sm-6 col-lg-2">
          <h2 class="footer-title">Khám phá</h2>
          <ul class="list-unstyled footer-links">
            <li v-for="m in menu" :key="m.to"><router-link :to="m.to">{{ m.label }}</router-link></li>
          </ul>
        </div>
        <div class="col-sm-6 col-lg-3">
          <h2 class="footer-title">Giờ mở cửa</h2>
          <ul class="list-unstyled footer-hours">
            <li v-for="h in LIBRARY_INFO.hours" :key="h.days"><span>{{ h.days }}</span><b>{{ h.time }}</b></li>
          </ul>
        </div>
        <div class="col-lg-3">
          <h2 class="footer-title">Liên hệ</h2>
          <ul class="list-unstyled footer-contact">
            <li><i class="bi bi-geo-alt" aria-hidden="true"></i>{{ LIBRARY_INFO.address }}</li>
            <li><i class="bi bi-telephone" aria-hidden="true"></i>{{ LIBRARY_INFO.phone }}</li>
            <li><i class="bi bi-envelope" aria-hidden="true"></i>{{ LIBRARY_INFO.email }}</li>
          </ul>
        </div>
      </div>
      <div class="footer-bottom">© {{ year }} {{ LIBRARY_INFO.name }} · Website quản lý mượn sách</div>
    </div>
  </footer>
</template>
