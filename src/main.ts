import { createApp } from "vue";
import { createPinia } from "pinia";
import App from "./App.vue";
import "./styles/main.css";
import { t } from "@/i18n";

const app = createApp(App);
app.use(createPinia());

// 把未捕获的错误显示出来，避免生产环境静默失败
function report(err: unknown) {
  const msg = err instanceof Error ? `${err.message}` : String(err);
  console.error(err);
  import("@/stores/ui").then(({ useUiStore }) => useUiStore().toast(t("app.error", { error: msg }), "error", 8000)).catch(() => {});
}
app.config.errorHandler = (err) => report(err);
window.addEventListener("error", (e) => report(e.error ?? e.message));
window.addEventListener("unhandledrejection", (e) => report(e.reason));

app.mount("#app");
