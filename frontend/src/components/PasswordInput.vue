<script setup>
import { ref } from "vue";

// Ô mật khẩu có nút hiện/ẩn. Dùng v-model.
defineProps({
  id: { type: String, required: true },
  modelValue: { type: String, default: "" },
  autocomplete: { type: String, default: "current-password" },
  invalid: { type: Boolean, default: false },
  describedby: { type: String, default: undefined },
  required: { type: Boolean, default: false }
});
const emit = defineEmits(["update:modelValue", "blur"]);
const visible = ref(false);
</script>

<template>
  <div class="input-group" :class="{ 'has-validation': invalid }">
    <input :id="id" :type="visible ? 'text' : 'password'" class="form-control" :class="{ 'is-invalid': invalid }"
      :value="modelValue" :autocomplete="autocomplete" :aria-invalid="invalid" :aria-describedby="describedby"
      :required="required" @input="emit('update:modelValue', $event.target.value)" @blur="emit('blur')" />
    <button type="button" class="btn btn-outline-secondary" :aria-label="visible ? 'Ẩn mật khẩu' : 'Hiện mật khẩu'"
      :aria-pressed="visible" @click="visible = !visible">
      <i class="bi" :class="visible ? 'bi-eye-slash' : 'bi-eye'" aria-hidden="true"></i>
    </button>
    <slot />
  </div>
</template>
