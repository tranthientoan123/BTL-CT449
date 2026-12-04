<script setup>
import BookCover from "./BookCover.vue";
import StarRating from "./StarRating.vue";
import { availableCopies } from "../utils/loanStatus";

// Một "kệ sách": tiêu đề + hàng sách cuộn ngang. Bấm vào sách mở trang Tra cứu đã tìm sẵn tên sách.
defineProps({
  title: { type: String, required: true },
  icon: { type: String, default: "bi-book" },
  books: { type: Array, required: true },
  moreTo: { type: [String, Object], default: "/tra-cuu" } // liên kết "Xem tất cả"
});
</script>

<template>
  <section class="book-shelf" :aria-label="title">
    <div class="d-flex align-items-center gap-2 mb-2">
      <h2 class="section-title me-auto"><i class="bi me-2" :class="icon" aria-hidden="true"></i>{{ title }}</h2>
      <router-link :to="moreTo" class="fw-semibold text-decoration-none small">Xem tất cả <i class="bi bi-arrow-right" aria-hidden="true"></i></router-link>
    </div>
    <div class="shelf-row">
      <router-link v-for="b in books" :key="b._id" :to="{ path: '/tra-cuu', query: { q: b.tenSach } }" class="shelf-item">
        <div class="shelf-cover"><BookCover :src="b.anhBia" :title="b.tenSach" /></div>
        <div class="shelf-title">{{ b.tenSach }}</div>
        <div class="small text-muted text-truncate">{{ b.nguonGocTacGia || "Chưa rõ tác giả" }}</div>
        <div v-if="b.soDanhGia" class="small"><StarRating :value="b.diemTrungBinh" /></div>
        <div class="small fw-semibold" :class="availableCopies(b) > 0 ? 'text-success' : 'text-danger'">
          {{ availableCopies(b) > 0 ? `Còn ${availableCopies(b)} cuốn` : "Đã hết" }}
        </div>
      </router-link>
    </div>
  </section>
</template>
