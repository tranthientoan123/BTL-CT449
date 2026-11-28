<script setup>
import { reactive, ref, watch } from "vue";
import BaseModal from "./BaseModal.vue";

// Form sinh từ cấu hình fields (src/config/fields.js).
const props = defineProps({
  title: { type: String, required: true },
  fields: { type: Array, required: true },
  initial: { type: Object, default: () => ({}) },
  options: { type: Object, default: () => ({}) }, // { nhaXuatBan: [{value,label}] }
  submit: { type: Function, required: true }, // async (values) => void, ném lỗi nếu thất bại
  size: { type: String, default: "lg" }
});
const emit = defineEmits(["close", "saved"]);

const values = reactive({});
const saving = ref(false);
const error = ref("");

watch(() => props.initial, init => {
  for (const f of props.fields) values[f.key] = init?.[f.key] ?? "";
}, { immediate: true });

function optionsFor(f) {
  return f.staticOptions || props.options[f.optionsKey] || [];
}

async function onSubmit() {
  saving.value = true;
  error.value = "";
  try {
    await props.submit({ ...values });
    emit("saved");
  } catch (e) {
    // Giữ nguyên dữ liệu đã nhập, chỉ hiển thị lỗi
    error.value = e.message;
  } finally {
    saving.value = false;
  }
}
</script>

<template>
  <BaseModal :title="title" :size="size" :close-disabled="saving" @close="emit('close')">
    <form id="entity-form" class="row g-3" novalidate @submit.prevent="onSubmit">
      <div v-for="f in fields" :key="f.key" :class="`col-12 col-md-${f.col || 6}`">
        <label :for="`f-${f.key}`" class="form-label">
          {{ f.label }}<span v-if="f.required" class="text-danger" aria-hidden="true"> *</span>
        </label>
        <select v-if="f.type === 'select'" :id="`f-${f.key}`" v-model="values[f.key]" class="form-select" :required="f.required">
          <option value="">— Chọn {{ f.label.toLowerCase() }} —</option>
          <option v-for="o in optionsFor(f)" :key="o.value" :value="o.value">{{ o.label }}</option>
        </select>
        <textarea v-else-if="f.type === 'textarea'" :id="`f-${f.key}`" v-model="values[f.key]" class="form-control" rows="3"></textarea>
        <input v-else :id="`f-${f.key}`" v-model="values[f.key]" class="form-control" :type="f.type || 'text'"
          :min="f.min" :step="f.step" :required="f.required" :autocomplete="f.autocomplete" />
        <div v-if="f.hint" class="form-text">{{ f.hint }}</div>
      </div>
    </form>
    <div v-if="error" class="alert alert-danger mt-3 mb-0 py-2" role="alert">{{ error }}</div>
    <template #footer>
      <button type="button" class="btn btn-outline-secondary" :disabled="saving" @click="emit('close')">Hủy</button>
      <button type="submit" form="entity-form" class="btn btn-primary" :disabled="saving">
        <span v-if="saving" class="spinner-border spinner-border-sm me-1" aria-hidden="true"></span>Lưu
      </button>
    </template>
  </BaseModal>
</template>
