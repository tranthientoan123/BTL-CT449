// Áp dụng chế độ sáng / tối ngay khi tải trang (trước khi Vue chạy) để không bị chớp nền trắng
// khi người dùng đang dùng chế độ tối. Cùng khóa "tv-theme" với src/stores/theme.js.
// Để ở file riêng (không viết thẳng trong index.html) vì chính sách CSP của backend chỉ cho chạy script từ file cùng nguồn.
(function () {
  var mode = "auto";
  try { mode = localStorage.getItem("tv-theme") || "auto"; } catch (e) {}
  var dark = mode === "dark" || (mode !== "light" && window.matchMedia("(prefers-color-scheme: dark)").matches);
  var root = document.documentElement;
  root.setAttribute("data-theme", dark ? "dark" : "light");
  root.setAttribute("data-bs-theme", dark ? "dark" : "light");
  root.style.colorScheme = dark ? "dark" : "light";
})();
