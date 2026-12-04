import { createApp } from "vue";
import "@fontsource/be-vietnam-pro/400.css";
import "@fontsource/be-vietnam-pro/500.css";
import "@fontsource/be-vietnam-pro/600.css";
import "@fontsource/be-vietnam-pro/700.css";
import "@fontsource/be-vietnam-pro/800.css";
import "bootstrap/dist/css/bootstrap.min.css";
import "bootstrap-icons/font/bootstrap-icons.css";
import "./style.css";
import App from "./App.vue";
import router from "./router";
import { initTheme } from "./stores/theme";

// Áp dụng chế độ sáng / tối đã chọn trước khi vẽ giao diện.
initTheme();
createApp(App).use(router).mount("#app");
