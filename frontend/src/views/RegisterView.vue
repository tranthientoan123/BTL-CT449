<script setup>
import { computed, reactive, ref } from "vue";
import { useRouter } from "vue-router";
import AuthCard from "../components/AuthCard.vue";
import PasswordInput from "../components/PasswordInput.vue";
import { homeRoute, register } from "../stores/auth";
import { errorMessage } from "../services/api";
import { notify } from "../stores/toast";
import { toDateInput } from "../utils/format";
import { birthDateError, isEmail, isPhone, passwordError, passwordStrength } from "../utils/validators";

// Đăng ký tài khoản độc giả: hồ sơ + thông tin đăng nhập; đăng ký xong được đăng nhập luôn.
const router = useRouter();
const form = reactive({
  hoLot: "", ten: "", email: "", soDienThoai: "", ngaySinh: "", phai: "", diaChi: "",
  password: "", confirm: "", dongY: false
});
const touched = reactive({});
const submitted = ref(false);
const busy = ref(false);
const error = ref("");
const today = toDateInput();

const errors = computed(() => {
  const e = {};
  if (!form.hoLot.trim()) e.hoLot = "Hãy nhập họ và tên lót";
  if (!form.ten.trim()) e.ten = "Hãy nhập tên";
  if (!form.email.trim() && !form.soDienThoai.trim()) {
    e.email = e.soDienThoai = "Cần ít nhất email hoặc số điện thoại để đăng nhập";
  }
  if (form.email.trim() && !isEmail(form.email)) e.email = "Email không hợp lệ";
  if (form.soDienThoai.trim() && !isPhone(form.soDienThoai)) e.soDienThoai = "Số điện thoại gồm 10–11 chữ số";
  const birth = birthDateError(form.ngaySinh);
  if (birth) e.ngaySinh = birth;
  const pw = passwordError(form.password);
  if (pw) e.password = pw;
  if (!form.confirm) e.confirm = "Hãy nhập lại mật khẩu";
  else if (form.confirm !== form.password) e.confirm = "Mật khẩu nhập lại không khớp";
  if (!form.dongY) e.dongY = "Bạn cần đồng ý với nội quy thư viện";
  return e;
});
// Hiện lỗi của trường sau khi người dùng đã chạm vào trường hoặc đã bấm đăng ký.
const show = field => (submitted.value || touched[field]) && errors.value[field];
const strength = computed(() => passwordStrength(form.password));

// Kiểm tra form, đăng ký tài khoản độc giả rồi vào trang chủ.
async function onSubmit() {
  submitted.value = true;
  if (Object.keys(errors.value).length) {
    document.querySelector(".is-invalid")?.focus();
    return;
  }
  busy.value = true;
  error.value = "";
  try {
    const account = await register({
      hoLot: form.hoLot.trim(),
      ten: form.ten.trim(),
      email: form.email.trim() || undefined,
      soDienThoai: form.soDienThoai.trim() || undefined,
      ngaySinh: form.ngaySinh || undefined,
      phai: form.phai || undefined,
      diaChi: form.diaChi.trim() || undefined,
      password: form.password
    });
    notify("Đăng ký thành công. Chào mừng bạn đến với Thư Viện!");
    router.replace(homeRoute(account));
  } catch (e) {
    error.value = errorMessage(e, "Không thể đăng ký tài khoản");
  } finally {
    busy.value = false;
  }
}
</script>

<template>
  <AuthCard title="Đăng ký tài khoản độc giả" subtitle="Tạo tài khoản để tra cứu và đặt mượn sách trực tuyến" wide>
    <form novalidate @submit.prevent="onSubmit">
      <div class="row g-3">
        <div class="col-sm-7">
          <label for="hoLot" class="form-label">Họ và tên lót <span class="text-danger" aria-hidden="true">*</span></label>
          <input id="hoLot" v-model="form.hoLot" class="form-control" :class="{ 'is-invalid': show('hoLot') }"
            autocomplete="family-name" maxlength="100" @blur="touched.hoLot = true" />
          <div class="invalid-feedback">{{ errors.hoLot }}</div>
        </div>
        <div class="col-sm-5">
          <label for="ten" class="form-label">Tên <span class="text-danger" aria-hidden="true">*</span></label>
          <input id="ten" v-model="form.ten" class="form-control" :class="{ 'is-invalid': show('ten') }"
            autocomplete="given-name" maxlength="50" @blur="touched.ten = true" />
          <div class="invalid-feedback">{{ errors.ten }}</div>
        </div>
        <div class="col-sm-6">
          <label for="email" class="form-label">Email</label>
          <input id="email" v-model="form.email" type="email" class="form-control" :class="{ 'is-invalid': show('email') }"
            autocomplete="email" @blur="touched.email = true" />
          <div class="invalid-feedback">{{ errors.email }}</div>
        </div>
        <div class="col-sm-6">
          <label for="soDienThoai" class="form-label">Số điện thoại</label>
          <input id="soDienThoai" v-model="form.soDienThoai" type="tel" class="form-control"
            :class="{ 'is-invalid': show('soDienThoai') }" autocomplete="tel" @blur="touched.soDienThoai = true" />
          <div class="invalid-feedback">{{ errors.soDienThoai }}</div>
        </div>
        <div class="col-12 form-text mt-1">Dùng email hoặc số điện thoại để đăng nhập. Email giúp bạn tự lấy lại mật khẩu khi quên.</div>
        <div class="col-sm-6">
          <label for="ngaySinh" class="form-label">Ngày sinh</label>
          <input id="ngaySinh" v-model="form.ngaySinh" type="date" class="form-control" :max="today"
            :class="{ 'is-invalid': show('ngaySinh') }" autocomplete="bday" @blur="touched.ngaySinh = true" />
          <div class="invalid-feedback">{{ errors.ngaySinh }}</div>
        </div>
        <div class="col-sm-6">
          <label for="phai" class="form-label">Giới tính</label>
          <select id="phai" v-model="form.phai" class="form-select">
            <option value="">— Không chọn —</option>
            <option>Nam</option><option>Nữ</option><option>Khác</option>
          </select>
        </div>
        <div class="col-12">
          <label for="diaChi" class="form-label">Địa chỉ</label>
          <input id="diaChi" v-model="form.diaChi" class="form-control" autocomplete="street-address" maxlength="300" />
        </div>
        <div class="col-sm-6">
          <label for="password" class="form-label">Mật khẩu <span class="text-danger" aria-hidden="true">*</span></label>
          <PasswordInput id="password" v-model="form.password" autocomplete="new-password"
            :invalid="Boolean(show('password'))" describedby="pw-help" @blur="touched.password = true">
            <div class="invalid-feedback">{{ errors.password }}</div>
          </PasswordInput>
          <div v-if="form.password" class="mt-2" aria-live="polite">
            <div class="progress" style="height: 6px" role="presentation">
              <div class="progress-bar" :class="strength.cls" :style="{ width: `${(strength.score / 4) * 100}%` }"></div>
            </div>
            <div class="form-text">Độ mạnh: {{ strength.label }}</div>
          </div>
          <div id="pw-help" class="form-text">Tối thiểu 8 ký tự. Nên kết hợp chữ hoa, chữ thường, số và ký tự đặc biệt.</div>
        </div>
        <div class="col-sm-6">
          <label for="confirm" class="form-label">Nhập lại mật khẩu <span class="text-danger" aria-hidden="true">*</span></label>
          <PasswordInput id="confirm" v-model="form.confirm" autocomplete="new-password"
            :invalid="Boolean(show('confirm'))" @blur="touched.confirm = true">
            <div class="invalid-feedback">{{ errors.confirm }}</div>
          </PasswordInput>
        </div>
        <div class="col-12">
          <div class="form-check">
            <input id="dongY" v-model="form.dongY" class="form-check-input" :class="{ 'is-invalid': show('dongY') }" type="checkbox" />
            <label class="form-check-label" for="dongY">
              Tôi đồng ý với nội quy thư viện: trả sách đúng hạn (tối đa 14 ngày, gia hạn 1 lần) và chịu phí phạt khi trễ hạn hoặc làm hư hỏng sách.
            </label>
            <div class="invalid-feedback">{{ errors.dongY }}</div>
          </div>
        </div>
      </div>
      <div v-if="error" class="alert alert-danger py-2 mt-3 mb-0" role="alert">{{ error }}</div>
      <button type="submit" class="btn btn-primary w-100 mt-4" :disabled="busy">
        <span v-if="busy" class="spinner-border spinner-border-sm me-1" aria-hidden="true"></span>Tạo tài khoản
      </button>
    </form>
    <p class="text-center small mt-4 mb-0">Đã có tài khoản? <router-link to="/dang-nhap">Đăng nhập</router-link></p>
  </AuthCard>
</template>
