import { isTauri } from "@tauri-apps/api/core";
import { watch } from "vue";
import { useDocumentsStore, fileNameOf, type Document } from "@/stores/documents";
import { useSettingsStore } from "@/stores/settings";
import { useUiStore } from "@/stores/ui";
import { openPath, saveDocument } from "./file";
import { t } from "@/i18n";

/**
 * 崩溃恢复与自动保存。
 * - 快照：脏文档的内容每隔 SNAPSHOT_MS 写入应用数据目录 drafts/<id>.json；保存或关闭后删除。
 *   启动时若发现残留快照，提示用户恢复。
 * - 自动保存：按设置间隔把有路径的脏文档直接写回磁盘。
 */

const SNAPSHOT_MS = 10_000;
const DRAFTS_DIR = "drafts";

interface Draft {
  id: string;
  filePath: string | null;
  title: string;
  markdown: string;
  savedAt: number;
}

async function fsApi() {
  const fs = await import("@tauri-apps/plugin-fs");
  const base = fs.BaseDirectory.AppData;
  if (!(await fs.exists(DRAFTS_DIR, { baseDir: base }))) await fs.mkdir(DRAFTS_DIR, { baseDir: base, recursive: true });
  return { fs, base };
}

function draftKey(doc: Document) {
  // 有路径的文档按路径去重，新文档按 id
  return doc.filePath ? "p_" + hash(doc.filePath) : doc.id;
}

function hash(s: string) {
  let h = 0;
  for (let i = 0; i < s.length; i++) h = (Math.imul(h, 31) + s.charCodeAt(i)) | 0;
  return (h >>> 0).toString(36);
}

async function writeDraft(doc: Document) {
  const { fs, base } = await fsApi();
  const draft: Draft = { id: doc.id, filePath: doc.filePath, title: doc.title, markdown: doc.markdown, savedAt: Date.now() };
  await fs.writeTextFile(`${DRAFTS_DIR}/${draftKey(doc)}.json`, JSON.stringify(draft), { baseDir: base });
}

async function removeDraft(doc: Document) {
  const { fs, base } = await fsApi();
  const path = `${DRAFTS_DIR}/${draftKey(doc)}.json`;
  if (await fs.exists(path, { baseDir: base })) await fs.remove(path, { baseDir: base });
}

async function listDrafts(): Promise<Draft[]> {
  const { fs, base } = await fsApi();
  const entries = await fs.readDir(DRAFTS_DIR, { baseDir: base });
  const drafts: Draft[] = [];
  for (const e of entries) {
    if (!e.name?.endsWith(".json")) continue;
    try {
      drafts.push(JSON.parse(await fs.readTextFile(`${DRAFTS_DIR}/${e.name}`, { baseDir: base })));
    } catch {
      await fs.remove(`${DRAFTS_DIR}/${e.name}`, { baseDir: base }).catch(() => {});
    }
  }
  return drafts;
}

async function clearDrafts() {
  const { fs, base } = await fsApi();
  for (const e of await fs.readDir(DRAFTS_DIR, { baseDir: base })) {
    if (e.name) await fs.remove(`${DRAFTS_DIR}/${e.name}`, { baseDir: base }).catch(() => {});
  }
}

/** 启动时调用：若有残留草稿则询问是否恢复。应在会话恢复之后执行。 */
export async function offerDraftRecovery() {
  if (!isTauri()) return;
  const drafts = await listDrafts().catch(() => []);
  if (!drafts.length) return;

  const docs = useDocumentsStore();
  const settings = useSettingsStore();
  const ui = useUiStore();
  const names = drafts.map((d) => (d.filePath ? fileNameOf(d.filePath) : d.title)).join(t("common.listSeparator"));
  const choice = await ui.ask({
    title: t("recovery.title"),
    message: t("recovery.message", { n: drafts.length, names }),
    buttons: [
      { id: "restore", label: t("recovery.restore"), kind: "primary" },
      { id: "discard", label: t("recovery.discard"), kind: "danger" },
    ],
    cancelId: "restore",
  });
  if (choice === "discard") {
    await clearDrafts();
    return;
  }

  for (const d of drafts) {
    if (d.filePath) {
      const doc = docs.findByPath(d.filePath) ?? (await openPath(d.filePath));
      if (doc) {
        docs.updateMarkdown(doc.id, d.markdown);
        docs.setActive(doc.id);
        continue;
      }
    }
    // 原文件不存在或本就是新文档：作为未命名文档恢复
    const fresh = docs.createNew(settings.defaultMode, d.markdown);
    fresh.title = d.filePath ? t("doc.recovered", { name: fileNameOf(d.filePath) }) : d.title;
  }
  await clearDrafts();
}

/** 安装周期性快照与自动保存，返回卸载函数 */
export function installRecovery() {
  if (!isTauri()) return () => {};
  const docs = useDocumentsStore();
  const settings = useSettingsStore();
  const snapshotted = new Map<string, string>();

  const snapshotTimer = window.setInterval(() => {
    for (const doc of docs.docs) {
      const dirty = docs.isDirty(doc);
      const last = snapshotted.get(doc.id);
      if (dirty && last !== doc.markdown) {
        snapshotted.set(doc.id, doc.markdown);
        void writeDraft(doc).catch(() => {});
      } else if (!dirty && last !== undefined) {
        snapshotted.delete(doc.id);
        void removeDraft(doc).catch(() => {});
      }
    }
  }, SNAPSHOT_MS);

  let autoSaveTimer: number | null = null;
  const stopAutoSave = watch(
    () => settings.autoSaveSeconds,
    (sec) => {
      if (autoSaveTimer) window.clearInterval(autoSaveTimer);
      autoSaveTimer = null;
      if (sec > 0) {
        autoSaveTimer = window.setInterval(() => {
          for (const doc of docs.docs) {
            if (doc.filePath && docs.isDirty(doc)) void saveDocument(doc);
          }
        }, sec * 1000);
      }
    },
    { immediate: true },
  );

  // 文档关闭时清掉它的草稿
  const stopWatchDocs = watch(
    () => docs.docs.map((d) => d.id),
    (ids, prev) => {
      for (const id of prev ?? []) {
        if (!ids.includes(id) && snapshotted.has(id)) {
          snapshotted.delete(id);
          void fsApi().then(({ fs, base }) => fs.remove(`${DRAFTS_DIR}/${id}.json`, { baseDir: base }).catch(() => {}));
        }
      }
    },
  );

  return () => {
    window.clearInterval(snapshotTimer);
    if (autoSaveTimer) window.clearInterval(autoSaveTimer);
    stopAutoSave();
    stopWatchDocs();
  };
}
