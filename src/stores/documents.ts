import { defineStore } from "pinia";
import { computed, ref } from "vue";
import type { EditorMode } from "./settings";
import { t } from "@/i18n";

export type Eol = "\n" | "\r\n";

export interface Document {
  id: string;
  /** 磁盘路径；null 表示尚未保存过的新建文档 */
  filePath: string | null;
  title: string;
  /** 打开或上次保存时的文本（已归一化为 \n），用于脏检查和"未修改原样写回" */
  originalText: string;
  /** 当前 Markdown 文本，单一真相源（归一化为 \n） */
  markdown: string;
  mode: EditorMode;
  /** 原文件的换行风格与 BOM，保存时还原 */
  eol: Eol;
  bom: boolean;
  /** 外部修改检测用 */
  mtime: number | null;
  lastSavedAt: number | null;
  /** 切换模式 / Tab 时尽量保留的视图状态 */
  cursor: number;
  scrollTop: number;
}

let untitledCounter = 0;

function newId() {
  return `doc_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`;
}

export function fileNameOf(path: string) {
  return path.split(/[\\/]/).pop() ?? path;
}

export function detectEol(text: string): Eol {
  return text.includes("\r\n") ? "\r\n" : "\n";
}

export function normalizeText(raw: string): { text: string; eol: Eol; bom: boolean } {
  const bom = raw.charCodeAt(0) === 0xfeff;
  const body = bom ? raw.slice(1) : raw;
  const eol = detectEol(body);
  return { text: body.replace(/\r\n?/g, "\n"), eol, bom };
}

export function serializeText(doc: Pick<Document, "markdown" | "eol" | "bom">) {
  const body = doc.eol === "\r\n" ? doc.markdown.replace(/\n/g, "\r\n") : doc.markdown;
  return doc.bom ? String.fromCharCode(0xfeff) + body : body;
}

export const useDocumentsStore = defineStore("documents", () => {
  const docs = ref<Document[]>([]);
  const activeId = ref<string | null>(null);

  const active = computed(() => docs.value.find((d) => d.id === activeId.value) ?? null);
  const dirtyDocs = computed(() => docs.value.filter((d) => isDirty(d)));

  function isDirty(doc: Document) {
    return doc.markdown !== doc.originalText;
  }

  function get(id: string) {
    return docs.value.find((d) => d.id === id) ?? null;
  }

  function findByPath(path: string) {
    const norm = path.replace(/\\/g, "/").toLowerCase();
    return docs.value.find((d) => d.filePath?.replace(/\\/g, "/").toLowerCase() === norm) ?? null;
  }

  function add(doc: Document, activate = true) {
    docs.value.push(doc);
    if (activate) activeId.value = doc.id;
    return doc;
  }

  function createNew(mode: EditorMode, initial = "") {
    untitledCounter += 1;
    return add({
      id: newId(),
      filePath: null,
      title: t("doc.untitled", { n: untitledCounter }),
      originalText: "",
      markdown: initial,
      mode,
      eol: "\n",
      bom: false,
      mtime: null,
      lastSavedAt: null,
      cursor: 0,
      scrollTop: 0,
    });
  }

  function openFromText(path: string, raw: string, mode: EditorMode, mtime: number | null) {
    const existing = findByPath(path);
    if (existing) {
      activeId.value = existing.id;
      return existing;
    }
    const { text, eol, bom } = normalizeText(raw);
    return add({
      id: newId(),
      filePath: path,
      title: fileNameOf(path),
      originalText: text,
      markdown: text,
      mode,
      eol,
      bom,
      mtime,
      lastSavedAt: null,
      cursor: 0,
      scrollTop: 0,
    });
  }

  function setActive(id: string) {
    if (get(id)) activeId.value = id;
  }

  function updateMarkdown(id: string, markdown: string) {
    const doc = get(id);
    if (doc && doc.markdown !== markdown) doc.markdown = markdown;
  }

  function updateViewState(id: string, state: Partial<Pick<Document, "cursor" | "scrollTop">>) {
    const doc = get(id);
    if (doc) Object.assign(doc, state);
  }

  function markSaved(id: string, path: string, mtime: number | null) {
    const doc = get(id);
    if (!doc) return;
    doc.filePath = path;
    doc.title = fileNameOf(path);
    doc.originalText = doc.markdown;
    doc.mtime = mtime;
    doc.lastSavedAt = Date.now();
  }

  /** 外部修改后重新载入内容 */
  function reload(id: string, raw: string, mtime: number | null) {
    const doc = get(id);
    if (!doc) return;
    const { text, eol, bom } = normalizeText(raw);
    doc.originalText = text;
    doc.markdown = text;
    doc.eol = eol;
    doc.bom = bom;
    doc.mtime = mtime;
  }

  function setMode(id: string, mode: EditorMode) {
    const doc = get(id);
    if (doc) doc.mode = mode;
  }

  function toggleMode(id: string) {
    const doc = get(id);
    if (doc) doc.mode = doc.mode === "source" ? "wysiwyg" : "source";
  }

  /** 从列表移除；是否允许关闭（脏文档确认）由调用方负责 */
  function remove(id: string) {
    const idx = docs.value.findIndex((d) => d.id === id);
    if (idx === -1) return;
    docs.value.splice(idx, 1);
    if (activeId.value === id) {
      const next = docs.value[idx] ?? docs.value[idx - 1] ?? null;
      activeId.value = next?.id ?? null;
    }
  }

  function move(fromIndex: number, toIndex: number) {
    if (fromIndex === toIndex) return;
    const [item] = docs.value.splice(fromIndex, 1);
    docs.value.splice(toIndex, 0, item);
  }

  function activateOffset(offset: number) {
    if (docs.value.length < 2 || !activeId.value) return;
    const idx = docs.value.findIndex((d) => d.id === activeId.value);
    const next = (idx + offset + docs.value.length) % docs.value.length;
    activeId.value = docs.value[next].id;
  }

  return {
    docs,
    activeId,
    active,
    dirtyDocs,
    isDirty,
    get,
    findByPath,
    createNew,
    openFromText,
    setActive,
    updateMarkdown,
    updateViewState,
    markSaved,
    reload,
    setMode,
    toggleMode,
    remove,
    move,
    activateOffset,
  };
});
