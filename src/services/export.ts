import { isTauri } from "@tauri-apps/api/core";
import { renderMarkdownToHtml } from "@/editor/markdown/render";
import type { Document } from "@/stores/documents";
import { useUiStore } from "@/stores/ui";
import { resolveImageSrc } from "./images";
import { locale, t } from "@/i18n";
import printCss from "@/styles/print.css?inline";
import katexCss from "katex/dist/katex.min.css?inline";

const PRINT_ROOT_ID = "print-root";

function titleOf(doc: Document) {
  return doc.title.replace(/\.(md|markdown|mdown|mkd|txt)$/i, "");
}

async function renderDocument(doc: Document) {
  return renderMarkdownToHtml(doc.markdown, {
    resolveImage: (src) => resolveImageSrc(src, doc.filePath),
    codeTheme: "github-light",
  });
}

/**
 * 打印：把文档渲染成静态 HTML 放进 #print-root，调用系统打印对话框。
 * Windows（WebView2）与 macOS 的对话框都提供"另存为 PDF"，PDF 导出一期复用此流程。
 */
export async function printDocument(doc: Document) {
  const ui = useUiStore();
  let root = document.getElementById(PRINT_ROOT_ID);
  if (!root) {
    root = document.createElement("div");
    root.id = PRINT_ROOT_ID;
    document.body.appendChild(root);
  }
  try {
    const html = await renderDocument(doc);
    root.innerHTML = `<article class="print-doc">${html}</article>`;
    await waitForImages(root);
    const previousTitle = document.title;
    document.title = titleOf(doc);
    const cleanup = () => {
      document.title = previousTitle;
      root!.innerHTML = "";
      window.removeEventListener("afterprint", cleanup);
    };
    window.addEventListener("afterprint", cleanup);
    window.print();
  } catch (err) {
    root.innerHTML = "";
    ui.toast(t("export.printFailed", { error: String(err) }), "error", 5000);
  }
}

export async function exportPdf(doc: Document) {
  const ui = useUiStore();
  ui.toast(t("export.pdfHint"), "info", 4000);
  await printDocument(doc);
}

/** 导出独立 HTML 文件：内嵌样式，图片保持原引用（相对路径按文档位置写成相对链接） */
export async function exportHtml(doc: Document) {
  const ui = useUiStore();
  if (!isTauri()) {
    ui.toast(t("export.browserUnsupported"), "info");
    return;
  }
  const { save } = await import("@tauri-apps/plugin-dialog");
  const fs = await import("@tauri-apps/plugin-fs");
  const target = await save({
    defaultPath: doc.filePath ? doc.filePath.replace(/\.[^.\\/]+$/, "") + ".html" : `${titleOf(doc)}.html`,
    filters: [{ name: "HTML", extensions: ["html", "htm"] }],
    title: t("export.htmlTitle"),
  });
  if (!target) return;

  try {
    const body = await renderMarkdownToHtml(doc.markdown, { codeTheme: "github-light" });
    const page = `<!doctype html>
<html lang="${locale.value === "zh" ? "zh-CN" : "en"}">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${escapeHtml(titleOf(doc))}</title>
<style>${katexCss}</style>
<style>${printCss}</style>
<style>
body { margin: 0; background: #fff; color: #1f2328; font-family: -apple-system, "Segoe UI", "Microsoft YaHei", "PingFang SC", sans-serif; }
.print-doc { max-width: 820px; margin: 0 auto; padding: 40px 32px; font-size: 16px; line-height: 1.75; }
</style>
</head>
<body><article class="print-doc">${body}</article></body>
</html>
`;
    await fs.writeTextFile(target, page);
    ui.toast(t("export.done", { path: target }), "success");
  } catch (err) {
    ui.toast(t("export.failed", { error: String(err) }), "error", 5000);
  }
}

function waitForImages(root: HTMLElement, timeoutMs = 3000) {
  const imgs = [...root.querySelectorAll("img")].filter((i) => !i.complete);
  if (!imgs.length) return Promise.resolve();
  return new Promise<void>((resolve) => {
    let pending = imgs.length;
    const done = () => {
      pending -= 1;
      if (pending <= 0) resolve();
    };
    for (const img of imgs) {
      img.addEventListener("load", done, { once: true });
      img.addEventListener("error", done, { once: true });
    }
    window.setTimeout(resolve, timeoutMs);
  });
}

function escapeHtml(s: string) {
  return s.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]!);
}
