import { invoke, isTauri } from "@tauri-apps/api/core";
import { watch } from "vue";
import { useDocumentsStore } from "@/stores/documents";
import { useSettingsStore } from "@/stores/settings";
import { installActionHandlers } from "./actions";
import { checkExternalChange, closeAll, newDocument, openPaths } from "./file";
import { persist } from "./persist";
import { installRecovery, offerDraftRecovery } from "./recovery";
import { syncMenuLanguage } from "./nativeMenu";

interface Session {
  files: string[];
  activePath: string | null;
}

/** 应用启动时的一次性初始化：恢复设置与会话、安装事件监听。 */
export async function bootstrap() {
  const settings = useSettingsStore();
  const docs = useDocumentsStore();
  await settings.load();
  // 原生菜单跟随界面语言（含设置对话框里的切换）
  watch(() => settings.language, syncMenuLanguage, { immediate: true });
  await installActionHandlers();

  if (isTauri()) {
    await setupWindowTitle();
    await setupDragDrop();
    await setupCloseGuard();
    await setupSecondInstanceFiles();
    setupFocusCheck();
  }

  const startup = isTauri() ? await invoke<string[]>("startup_files").catch(() => []) : [];
  if (startup.length) {
    await openPaths(startup);
  } else if (settings.restoreSession) {
    const p = await persist();
    const session = await p.get<Session>("session");
    if (session?.files.length) {
      await openPaths(session.files);
      const active = session.activePath ? docs.findByPath(session.activePath) : null;
      if (active) docs.setActive(active.id);
    }
  }
  await offerDraftRecovery();
  if (docs.docs.length === 0) newDocument();
  installRecovery();

  watch(
    () => [docs.docs.map((d) => d.filePath), docs.active?.filePath] as const,
    () => {
      if (!shuttingDown) void saveSession();
    },
    { deep: true },
  );
}

/** 退出流程开始后置位：关闭 Tab 的过程不再覆盖已保存的会话 */
let shuttingDown = false;

async function saveSession() {
  const docs = useDocumentsStore();
  const p = await persist();
  await p.set<Session>("session", {
    files: docs.docs.map((d) => d.filePath).filter((f): f is string => !!f),
    activePath: docs.active?.filePath ?? null,
  });
}

async function setupWindowTitle() {
  const { getCurrentWindow } = await import("@tauri-apps/api/window");
  const win = getCurrentWindow();
  const docs = useDocumentsStore();
  watch(
    () => {
      const d = docs.active;
      if (!d) return "mdEdit";
      return `${docs.isDirty(d) ? "● " : ""}${d.title} - mdEdit`;
    },
    (title) => void win.setTitle(title),
    { immediate: true },
  );
}

/** 用户在已运行时再次双击 .md 文件：由 Rust 侧单实例插件转发路径过来 */
async function setupSecondInstanceFiles() {
  const { listen } = await import("@tauri-apps/api/event");
  await listen<string[]>("open-files", (e) => {
    void openPaths(e.payload);
  });
}

async function setupDragDrop() {
  const { getCurrentWebview } = await import("@tauri-apps/api/webview");
  await getCurrentWebview().onDragDropEvent((event) => {
    if (event.payload.type === "drop") {
      void openPaths(event.payload.paths);
    }
  });
}

async function setupCloseGuard() {
  const { getCurrentWindow } = await import("@tauri-apps/api/window");
  const win = getCurrentWindow();
  const docs = useDocumentsStore();
  await win.onCloseRequested(async (event) => {
    // 先把当前打开的 Tab 列表落盘，之后的逐个关闭不再改写会话
    shuttingDown = true;
    await saveSession();
    await (await persist()).flush();
    if (docs.dirtyDocs.length === 0) return;
    event.preventDefault();
    const ok = await closeAll();
    if (ok) {
      await (await persist()).flush();
      await win.destroy();
    } else {
      shuttingDown = false;
    }
  });
}

/** 窗口重新获得焦点时检查当前文档是否被外部修改 */
function setupFocusCheck() {
  const docs = useDocumentsStore();
  window.addEventListener("focus", () => {
    if (docs.active) void checkExternalChange(docs.active);
  });
}
