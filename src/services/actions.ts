import { isTauri } from "@tauri-apps/api/core";
import { useDocumentsStore } from "@/stores/documents";
import { useSettingsStore } from "@/stores/settings";
import { useUiStore } from "@/stores/ui";
import { sendToEditor } from "./editorBus";
import { closeDocument, newDocument, openFileDialog, saveAll, saveDocument } from "./file";
import { exportHtml, exportPdf, printDocument } from "./export";
import { t, type Locale } from "@/i18n";
import { syncMenuLanguage } from "./nativeMenu";

/** 与 src-tauri/src/menu.rs 中的菜单 id 保持一致 */
export type ActionId =
  | "file.new"
  | "file.open"
  | "file.save"
  | "file.saveAs"
  | "file.saveAll"
  | "file.exportPdf"
  | "file.exportHtml"
  | "file.print"
  | "file.recent"
  | "app.settings"
  | "file.close"
  | "edit.find"
  | "edit.replace"
  | "view.toggleMode"
  | "view.toggleSidebar"
  | "view.themeLight"
  | "view.themeDark"
  | "view.themeSystem"
  | "view.langZh"
  | "view.langEn"
  | "view.nextTab"
  | "view.prevTab"
  | "help.about";

let lastAction: { id: string; at: number } | null = null;

/**
 * 原生菜单加速键与 webview 内的 keydown 可能对同一次按键各触发一次，
 * 用极短的时间窗去重。
 */
function dedupe(id: ActionId) {
  const now = performance.now();
  if (lastAction && lastAction.id === id && now - lastAction.at < 150) return true;
  lastAction = { id, at: now };
  return false;
}

export async function runAction(id: ActionId) {
  if (dedupe(id)) return;
  const docs = useDocumentsStore();
  const settings = useSettingsStore();
  const ui = useUiStore();
  const active = docs.active;

  switch (id) {
    case "file.new":
      newDocument();
      break;
    case "file.open":
      await openFileDialog();
      break;
    case "file.save":
      if (active) await saveDocument(active);
      break;
    case "file.saveAs":
      if (active) await saveDocument(active, true);
      break;
    case "file.saveAll":
      await saveAll();
      break;
    case "file.close":
      if (active) await closeDocument(active.id);
      break;
    case "file.print":
      if (active) await printDocument(active);
      break;
    case "file.exportPdf":
      if (active) await exportPdf(active);
      break;
    case "file.exportHtml":
      if (active) await exportHtml(active);
      break;
    case "file.recent":
      ui.recentOpen = true;
      break;
    case "app.settings":
      ui.settingsOpen = true;
      break;
    case "edit.find":
      sendToEditor(active?.id ?? null, { type: "find" });
      break;
    case "edit.replace":
      sendToEditor(active?.id ?? null, { type: "replace" });
      break;
    case "view.toggleMode":
      if (active) {
        docs.toggleMode(active.id);
        // 最近使用的模式作为之后打开文档的默认模式
        settings.defaultMode = active.mode;
      }
      break;
    case "view.toggleSidebar":
      settings.toggleSidebar();
      break;
    case "view.themeLight":
      settings.setTheme("light");
      break;
    case "view.themeDark":
      settings.setTheme("dark");
      break;
    case "view.themeSystem":
      settings.setTheme("system");
      break;
    case "view.langZh":
    case "view.langEn": {
      const lang: Locale = id === "view.langZh" ? "zh" : "en";
      settings.language = lang;
      // 语言未变时 watch 不会触发，但点击已让勾选状态翻转，这里总是重建一次菜单
      syncMenuLanguage(lang);
      break;
    }
    case "view.nextTab":
      docs.activateOffset(1);
      break;
    case "view.prevTab":
      docs.activateOffset(-1);
      break;
    case "help.about":
      await ui.ask({
        title: t("about.title"),
        message: t("about.message", { version: __APP_VERSION__, time: __BUILD_TIME__ }),
        buttons: [{ id: "ok", label: t("common.ok"), kind: "primary" }],
        cancelId: "ok",
      });
      break;
  }
}

const KEYMAP: Array<{ key: string; ctrl?: boolean; shift?: boolean; alt?: boolean; action: ActionId }> = [
  { key: "n", ctrl: true, action: "file.new" },
  { key: "o", ctrl: true, action: "file.open" },
  { key: "o", ctrl: true, shift: true, action: "file.recent" },
  { key: ",", ctrl: true, action: "app.settings" },
  { key: "s", ctrl: true, action: "file.save" },
  { key: "s", ctrl: true, shift: true, action: "file.saveAs" },
  { key: "s", ctrl: true, alt: true, action: "file.saveAll" },
  { key: "w", ctrl: true, action: "file.close" },
  { key: "p", ctrl: true, action: "file.print" },
  { key: "f", ctrl: true, action: "edit.find" },
  { key: "h", ctrl: true, action: "edit.replace" },
  { key: "/", ctrl: true, action: "view.toggleMode" },
  { key: "b", ctrl: true, action: "view.toggleSidebar" },
  { key: "Tab", ctrl: true, action: "view.nextTab" },
  { key: "Tab", ctrl: true, shift: true, action: "view.prevTab" },
];

function matchShortcut(e: KeyboardEvent): ActionId | null {
  const ctrl = e.ctrlKey || e.metaKey;
  for (const k of KEYMAP) {
    if (
      k.key.toLowerCase() === e.key.toLowerCase() &&
      !!k.ctrl === ctrl &&
      !!k.shift === e.shiftKey &&
      !!k.alt === e.altKey
    ) {
      return k.action;
    }
  }
  return null;
}

/** 安装菜单事件监听与键盘快捷键，返回卸载函数 */
export async function installActionHandlers(): Promise<() => void> {
  const disposers: Array<() => void> = [];

  const onKeydown = (e: KeyboardEvent) => {
    const action = matchShortcut(e);
    if (!action) return;
    e.preventDefault();
    void runAction(action);
  };
  window.addEventListener("keydown", onKeydown, { capture: true });
  disposers.push(() => window.removeEventListener("keydown", onKeydown, { capture: true }));

  if (isTauri()) {
    const { listen } = await import("@tauri-apps/api/event");
    const unlisten = await listen<string>("menu", (e) => {
      void runAction(e.payload as ActionId);
    });
    disposers.push(unlisten);
  }

  return () => disposers.forEach((d) => d());
}
