<script setup>
import { computed } from "vue";

// Thanh phân trang: "Hiển thị 11–20 / 95 sách" bên trái, các nút trang bên phải.
// Nhiều trang thì chỉ hiện trang đầu, trang cuối và các trang quanh trang hiện tại, chỗ bị lược hiện "…".
const props = defineProps({
  page: { type: Number, required: true },
  pageCount: { type: Number, required: true },
  total: { type: Number, required: true },
  from: { type: Number, required: true },
  to: { type: Number, required: true },
  itemName: { type: String, default: "mục" }
});
const emit = defineEmits(["update:page"]);

const pages = computed(() => {
  const { page, pageCount } = props;
  const wanted = new Set([1, pageCount, page - 1, page, page + 1].filter(p => p >= 1 && p <= pageCount));
  const sorted = [...wanted].sort((a, b) => a - b);
  const result = [];
  sorted.forEach((p, i) => {
    if (i > 0 && p - sorted[i - 1] > 1) result.push(`gap-${p}`);
    result.push(p);
  });
  return result;
});
const go = p => { if (p >= 1 && p <= props.pageCount && p !== props.page) emit("update:page", p); };
</script>

<template>
  <div v-if="total" class="pagination-bar">
    <span class="small text-muted">Hiển thị {{ from }}–{{ to }} / {{ total }} {{ itemName }}</span>
    <nav v-if="pageCount > 1" :aria-label="`Phân trang danh sách ${itemName}`">
      <ul class="pagination pagination-sm mb-0">
        <li class="page-item" :class="{ disabled: page === 1 }">
          <button type="button" class="page-link" :disabled="page === 1" aria-label="Trang trước" @click="go(page - 1)">
            <i class="bi bi-chevron-left" aria-hidden="true"></i>
          </button>
        </li>
        <li v-for="p in pages" :key="p" class="page-item" :class="{ active: p === page, disabled: typeof p !== 'number' }">
          <span v-if="typeof p !== 'number'" class="page-link" aria-hidden="true">…</span>
          <button v-else type="button" class="page-link" :aria-current="p === page ? 'page' : undefined" :aria-label="`Trang ${p}`" @click="go(p)">{{ p }}</button>
        </li>
        <li class="page-item" :class="{ disabled: page === pageCount }">
          <button type="button" class="page-link" :disabled="page === pageCount" aria-label="Trang sau" @click="go(page + 1)">
            <i class="bi bi-chevron-right" aria-hidden="true"></i>
          </button>
        </li>
      </ul>
    </nav>
  </div>
</template>
