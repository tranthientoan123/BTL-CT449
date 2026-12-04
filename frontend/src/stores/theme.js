import { reactive } from "vue";

// Chế độ giao diện: "auto" (theo cài đặt sáng/tối của máy), "light" hoặc "dark".
// Lưu trong localStorage để lần sau mở web vẫn giữ lựa chọn. index.html áp dụng sớm cùng khóa này
// (trước khi Vue chạy) để trang không chớp trắng khi đang ở chế độ tối.
const STORAGE_KEY = "tv-theme";
const MODES = ["auto", "light", "dark"];
const media = window.matchMedia("(prefers-color-scheme: dark)");

// Đọc lựa chọn đã lưu; trình duyệt chặn localStorage (chế độ riêng tư) thì dùng "auto".
function readSaved() {
  try {
    const value = localStorage.getItem(STORAGE_KEY);
    return MODES.includes(value) ? value : "auto";
  } catch {
    return "auto";
  }
}

export const theme = reactive({
  mode: readSaved(),
  // Chế độ đang hiển thị thật sự (đã quy "auto" về sáng hoặc tối).
  get resolved() {
    return this.mode === "auto" ? (media.matches ? "dark" : "light") : this.mode;
  }
});

// Gắn data-theme (cho style.css) và data-bs-theme (cho các thành phần Bootstrap) lên thẻ <html>.
function apply() {
  const root = document.documentElement;
  root.dataset.theme = theme.resolved;
  root.dataset.bsTheme = theme.resolved;
  root.style.colorScheme = theme.resolved;
}

// Đổi chế độ và lưu lại.
export function setTheme(mode) {
  theme.mode = MODES.includes(mode) ? mode : "auto";
  try {
    localStorage.setItem(STORAGE_KEY, theme.mode);
  } catch {
    // Không lưu được thì vẫn đổi giao diện cho lần mở hiện tại.
  }
  apply();
}

// Lần lượt: Theo máy → Sáng → Tối → Theo máy.
export function cycleTheme() {
  setTheme(MODES[(MODES.indexOf(theme.mode) + 1) % MODES.length]);
}

// Gọi một lần khi khởi động: áp dụng chế độ và theo dõi khi máy đổi sáng/tối (lúc đang để "auto").
export function initTheme() {
  apply();
  media.addEventListener("change", () => {
    if (theme.mode === "auto") apply();
  });
}
