<script setup>
import { onBeforeUnmount, watch } from "vue";
import { claimPageSearch, pageSearch, releasePageSearch } from "../stores/pageSearch";

const props = defineProps({
  title: { type: String, required: true },
  search: { type: String, default: null },
  searchPlaceholder: { type: String, default: "Tìm kiếm…" },
  actionLabel: { type: String, default: "" }
});
const emit = defineEmits(["update:search", "action"]);

// Trang có tìm kiếm thì dùng ô tìm kiếm trên thanh trên cùng (không vẽ thêm ô thứ hai).
if (props.search !== null) {
  const id = claimPageSearch(props.searchPlaceholder, props.search);
  const isMine = () => pageSearch.owner === id;
  watch(() => pageSearch.value, value => { if (isMine() && value !== props.search) emit("update:search", value); });
  watch(() => props.search, value => { if (isMine() && value !== pageSearch.value) pageSearch.value = value || ""; });
  watch(() => props.searchPlaceholder, value => { if (isMine()) pageSearch.placeholder = value; });
  onBeforeUnmount(() => releasePageSearch(id));
}
</script>

<template>
  <div class="d-flex flex-wrap align-items-center gap-2 mb-4">
    <h1 class="page-title mb-0 me-auto">{{ title }}</h1>
    <slot name="extra" />
    <button v-if="actionLabel" type="button" class="btn btn-primary" @click="emit('action')">
      <i class="bi bi-plus-lg me-1" aria-hidden="true"></i>{{ actionLabel }}
    </button>
  </div>
</template>
