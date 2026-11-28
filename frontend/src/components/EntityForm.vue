<script setup>
import { onBeforeUnmount, reactive, ref, watch } from "vue";
import BaseModal from "./BaseModal.vue";
import BookCover from "./BookCover.vue";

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

// Trường ảnh (type: "image"): giá trị là đường dẫn ảnh hiện có (chuỗi) hoặc File mới chọn.
const IMAGE_TYPES = ["image/jpeg", "image/png", "image/webp", "image/gif"];
const MAX_IMAGE_MB = 2;
const imageErrors = reactive({});
const previews = reactive({});
// Tạo ảnh xem trước cho file vừa chọn; thu hồi URL cũ để không rò rỉ bộ nhớ.
function setPreview(key, file) {
  if (previews[key]) URL.revokeObjectURL(previews[key]);
  previews[key] = file ? URL.createObjectURL(file) : null;
}
onBeforeUnmount(() => Object.keys(previews).forEach(key => setPreview(key, null)));
// Người dùng chọn ảnh: kiểm tra định dạng và dung lượng trước khi gửi lên server.
function onImagePicked(f, event) {
  const file = event.target.files?.[0];
  event.target.value = "";
  if (!file) return;
  if (!IMAGE_TYPES.includes(file.type)) {
    imageErrors[f.key] = "Chỉ nhận ảnh JPEG, PNG, WebP hoặc GIF.";
    return;
  }
  if (file.size > MAX_IMAGE_MB * 1024 * 1024) {
    imageErrors[f.key] = `Ảnh tối đa ${MAX_IMAGE_MB} MB.`;
    return;
  }
  imageErrors[f.key] = "";
  values[f.key] = file;
  setPreview(f.key, file);
}
// Giá trị trường ảnh là File khi người dùng vừa chọn ảnh mới (chuỗi khi là ảnh đã có trên server).
const isFile = value => value instanceof File;
// Ảnh cần hiển thị: ảnh vừa chọn (xem trước), nếu không có thì dùng ảnh hiện có.
const imageSrc = f => previews[f.key] || (typeof values[f.key] === "string" ? values[f.key] : null) || null;

// Danh sách lựa chọn của ô chọn: cố định trong cấu hình hoặc do trang truyền vào (vd. nhà xuất bản).
function optionsFor(f) {
  return f.staticOptions || props.options[f.optionsKey] || [];
}

// Gửi form: kiểm tra ảnh bắt buộc, gọi hàm submit của trang và hiện lỗi nếu lưu thất bại.
async function onSubmit() {
  error.value = "";
  const missingImage = props.fields.find(f => f.type === "image" && f.required && !values[f.key]);
  if (missingImage) {
    imageErrors[missingImage.key] = `Hãy chọn ${missingImage.label.toLowerCase()}.`;
    error.value = `${missingImage.label} là bắt buộc.`;
    return;
  }
  saving.value = true;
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
        <div v-if="f.type === 'image'" class="cover-picker" :class="{ 'is-invalid': imageErrors[f.key] }">
          <BookCover :src="imageSrc(f)" :title="String(values[f.previewTitleKey] || '')" size="md" />
          <div>
            <label class="btn btn-outline-primary mb-1" :for="`f-${f.key}`">
              <i class="bi bi-image me-1" aria-hidden="true"></i>{{ values[f.key] ? "Đổi ảnh" : "Chọn ảnh" }}
            </label>
            <input :id="`f-${f.key}`" type="file" class="visually-hidden" accept="image/jpeg,image/png,image/webp,image/gif"
              :aria-invalid="!!imageErrors[f.key]" @change="onImagePicked(f, $event)" />
            <div v-if="isFile(values[f.key])" class="small text-muted text-truncate" style="max-width: 260px">{{ values[f.key].name }}</div>
            <div v-if="imageErrors[f.key]" class="small text-danger">{{ imageErrors[f.key] }}</div>
          </div>
        </div>
        <select v-else-if="f.type === 'select'" :id="`f-${f.key}`" v-model="values[f.key]" class="form-select" :required="f.required">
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
