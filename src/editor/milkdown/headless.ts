import { CrepeBuilder } from "@milkdown/crepe/builder";
import { codeMirror } from "@milkdown/crepe/feature/code-mirror";
import { latex } from "@milkdown/crepe/feature/latex";
import { getMarkdown, replaceAll } from "@milkdown/kit/utils";
import type { FeatureEnv } from "@/editor/features";
import { configureMarkdown, normalizeTableDelimiters } from "./configure";

const noopEnv: FeatureEnv = { getDocPath: () => null, isDark: () => false };

/**
 * 无界面编辑器：与交互式编辑器共用同一套 schema、remark 插件与序列化风格，
 * 用于往返保真测试和批量转换，不加载工具栏 / 代码块 CodeMirror 等 UI 功能。
 */
export async function createHeadlessEditor(markdown = "", env: FeatureEnv = noopEnv) {
  const root = document.createElement("div");
  const builder = new CrepeBuilder({ root, defaultValue: markdown });
  // 块级公式复用代码块节点（language=LaTeX），latex 功能依赖 code-mirror 功能
  builder.addFeature(codeMirror, { languages: [] });
  builder.addFeature(latex, { katexOptions: { throwOnError: false } });
  configureMarkdown(builder.editor, env);
  await builder.create();

  return {
    editor: builder.editor,
    getMarkdown: () => normalizeTableDelimiters(builder.editor.action(getMarkdown())),
    setMarkdown: (md: string) => builder.editor.action(replaceAll(md, true)),
    destroy: () => builder.destroy(),
  };
}

/** Markdown → 文档模型 → Markdown，返回序列化结果（末尾换行归一化） */
export async function roundTrip(markdown: string) {
  const editor = await createHeadlessEditor(markdown);
  try {
    return editor.getMarkdown().replace(/\n+$/, "") + "\n";
  } finally {
    await editor.destroy();
  }
}
