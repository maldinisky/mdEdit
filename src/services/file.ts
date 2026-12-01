import { isTauri } from "@tauri-apps/api/core";
import { useDocumentsStore, serializeText, type Document } from "@/stores/documents";
import { useSettingsStore } from "@/stores/settings";
import { useUiStore } from "@/stores/ui";
import { flushPendingImages } from "./images";
import { t } from "@/i18n";

const mdFilters = () => [
  { name: "Markdown", extensions: ["md", "markdown", "mdown", "mkd", "txt"] },
  { name: t("file.allFiles"), extensions: ["*"] },
];

async function readFile(path: string): Promise<{ text: string; mtime: number | null }> {
  const fs = await import("@tauri-apps/plugin-fs");
  const [text, info] = await Promise.all([fs.readTextFile(path), fs.stat(path).catch(() => null)]);
  return { text, mtime: info?.mtime ? new Date(info.mtime).getTime() : null };
}

async function writeFile(path: string, contents: string): Promise<number | null> {
  const fs = await import("@tauri-apps/plugin-fs");
  await fs.writeTextFile(path, contents);
  const info = await fs.stat(path).catch(() => null);
  return info?.mtime ? new Date(info.mtime).getTime() : null;
}

function countLines(text: string) {
  let n = 1;
  for (let i = 0; i < text.length; i++) if (text.charCodeAt(i) === 10) n++;
  return n;
}

export function newDocument(initial = "") {
  const docs = useDocumentsStore();
  const settings = useSettingsStore();
  return docs.createNew(settings.defaultMode, initial);
}

export async function openPath(path: string): Promise<Document | null> {
  const docs = useDocumentsStore();
  const settings = useSettingsStore();
  const ui = useUiStore();

  const existing = docs.findByPath(path);
  if (existing) {
    docs.setActive(existing.id);
    return existing;
  }
  try {
    const { text, mtime } = await readFile(path);
    let mode = settings.defaultMode;
    const lines = countLines(text);
    if (mode === "wysiwyg" && lines > settings.largeFileLines) {
      mode = "source";
      ui.toast(t("file.largeOpened", { lines: lines.toLocaleString() }), "info", 5000);
    }
    const doc = docs.openFromText(path, text, mode, mtime);
    settings.addRecentFile(path);
    return doc;
  } catch (err) {
    console.error("[openPath]", path, err);
    ui.toast(t("file.openFailed", { path, error: err instanceof Error ? err.message : String(err) }), "error", 8000);
    settings.removeRecentFile(path);
    return null;
  }
}

/** 返回成功打开（或已在打开列表中激活）的文件数 */
export async function openPaths(paths: string[]): Promise<number> {
  const mdLike = paths.filter((p) => /\.(md|markdown|mdown|mkd|txt)$/i.test(p));
  const targets = mdLike.length ? mdLike : paths;
  let opened = 0;
  for (const p of targets) if (await openPath(p)) opened++;
  return opened;
}

export async function openFileDialog() {
  if (!isTauri()) {
    useUiStore().toast(t("file.browserNoFs"), "info");
    return;
  }
  const ui = useUiStore();
  let selected: string | string[] | null;
  try {
    const { open } = await import("@tauri-apps/plugin-dialog");
    selected = await open({ multiple: true, filters: mdFilters(), title: t("file.openDialogTitle") });
  } catch (err) {
    ui.toast(t("file.openDialogFailed", { error: String(err) }), "error", 6000);
    return;
  }
  if (!selected) return;
  const paths = Array.isArray(selected) ? selected : [selected];
  const opened = await openPaths(paths);
  if (opened === 0 && paths.length) {
    ui.toast(t("file.noneOpened", { n: paths.length }), "error", 6000);
  }
}

export async function saveDocument(doc: Document, forceDialog = false): Promise<boolean> {
  const docs = useDocumentsStore();
  const settings = useSettingsStore();
  const ui = useUiStore();

  if (!isTauri()) {
    ui.toast(t("file.browserNoSave"), "info");
    return false;
  }

  let path = doc.filePath;
  if (!path || forceDialog) {
    const { save } = await import("@tauri-apps/plugin-dialog");
    const picked = await save({
      defaultPath: path ?? `${doc.title}.md`,
      filters: mdFilters(),
      title: forceDialog ? t("file.saveAs") : t("common.save"),
    });
    if (!picked) return false;
    path = /\.[a-z0-9]+$/i.test(picked) ? picked : `${picked}.md`;
  }

  // 新文档中粘贴的图片此时才有落盘位置
  const flushed = await flushPendingImages(doc.markdown, path);
  if (flushed !== doc.markdown) docs.updateMarkdown(doc.id, flushed);

  const contents = serializeText(doc);
  try {
    const mtime = await writeFile(path, contents);
    docs.markSaved(doc.id, path, mtime);
    settings.addRecentFile(path);
    return true;
  } catch (err) {
    ui.toast(t("file.saveFailed", { error: String(err) }), "error", 5000);
    return false;
  }
}

export async function saveAll() {
  const docs = useDocumentsStore();
  for (const doc of docs.docs) {
    if (docs.isDirty(doc) || !doc.filePath) {
      const ok = await saveDocument(doc);
      if (!ok) return false;
    }
  }
  return true;
}

/**
 * 关闭文档前的确认流程。返回 true 表示文档已（或可以）关闭。
 */
export async function closeDocument(id: string): Promise<boolean> {
  const docs = useDocumentsStore();
  const ui = useUiStore();
  const doc = docs.get(id);
  if (!doc) return true;

  if (docs.isDirty(doc)) {
    docs.setActive(id);
    const choice = await ui.ask({
      title: t("file.unsavedTitle"),
      message: t("file.unsavedMessage", { title: doc.title }),
      buttons: [
        { id: "save", label: t("common.save"), kind: "primary" },
        { id: "discard", label: t("file.dontSave"), kind: "danger" },
        { id: "cancel", label: t("common.cancel") },
      ],
      cancelId: "cancel",
    });
    if (choice === "cancel") return false;
    if (choice === "save") {
      const ok = await saveDocument(doc);
      if (!ok) return false;
    }
  }
  docs.remove(id);
  return true;
}

/** 依次确认关闭所有文档；任一取消则中止并返回 false */
export async function closeAll(): Promise<boolean> {
  const docs = useDocumentsStore();
  for (const doc of [...docs.docs]) {
    const ok = await closeDocument(doc.id);
    if (!ok) return false;
  }
  return true;
}

/** 检查磁盘上的文件是否被外部修改，若是则提示重新加载 */
export async function checkExternalChange(doc: Document) {
  if (!isTauri() || !doc.filePath || doc.mtime === null) return;
  const fs = await import("@tauri-apps/plugin-fs");
  const info = await fs.stat(doc.filePath).catch(() => null);
  if (!info?.mtime) return;
  const mtime = new Date(info.mtime).getTime();
  if (mtime <= doc.mtime) return;

  const docs = useDocumentsStore();
  const ui = useUiStore();
  const dirty = docs.isDirty(doc);
  const choice = await ui.ask({
    title: t("file.externalTitle"),
    message: dirty
      ? t("file.externalDirty", { title: doc.title })
      : t("file.externalClean", { title: doc.title }),
    buttons: [
      { id: "reload", label: t("file.reload"), kind: dirty ? "danger" : "primary" },
      { id: "keep", label: t("file.keep") },
    ],
    cancelId: "keep",
  });
  if (choice === "reload") {
    const { text } = await readFile(doc.filePath);
    docs.reload(doc.id, text, mtime);
  } else {
    // 用户选择保留：更新 mtime，避免反复提示
    doc.mtime = mtime;
  }
}
