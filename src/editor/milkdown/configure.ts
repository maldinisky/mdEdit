import type { Editor } from "@milkdown/kit/core";
import { remarkStringifyOptionsCtx } from "@milkdown/kit/core";
import { remarkGFMPlugin } from "@milkdown/kit/preset/gfm";
import type { Options as StringifyOptions } from "remark-stringify";
import type { Handle, Unsafe } from "mdast-util-to-markdown";
import type { Options as GfmTableOptions } from "mdast-util-gfm-table";
import { enabledFeatures, type FeatureEnv } from "@/editor/features";

/** 序列化风格：贴近最常见的手写习惯，减少往返格式漂移（见设计文档 3.2） */
export const MARKDOWN_STYLE: StringifyOptions & GfmTableOptions = {
  bullet: "-",
  bulletOther: "*",
  emphasis: "*",
  strong: "*",
  rule: "-",
  ruleRepetition: 3,
  fence: "`",
  fences: true,
  listItemIndent: "one",
  tablePipeAlign: false,
  tableCellPadding: true,
  // 文本与地址相同的链接写成 <url> 自动链接形式
  resourceLink: false,
};

/**
 * 硬换行用行尾两个空格而不是默认的反斜杠（更常见的手写形式）。
 * 表格单元格内不能换行，退化为一个空格，与 mdast-util-to-markdown 默认逻辑一致。
 */
const hardBreakHandler: Handle = (_node, _parent, state, info) => {
  for (const pattern of state.unsafe) {
    if (pattern.character === "\n" && !pattern.before && !pattern.after && inScope(state.stack, pattern)) {
      return /[ \t]/.test(info.before) ? "" : " ";
    }
  }
  return "  \n";
};

function inScope(stack: string[], pattern: Unsafe) {
  const inConstruct = pattern.inConstruct ? [pattern.inConstruct].flat() : [];
  const notInConstruct = pattern.notInConstruct ? [pattern.notInConstruct].flat() : [];
  if (inConstruct.length && !inConstruct.some((c) => stack.includes(c))) return false;
  if (notInConstruct.some((c) => stack.includes(c))) return false;
  return true;
}

/**
 * 表格分隔行后处理：`tablePipeAlign: false` 时 markdown-table 只输出一个连字符（`| - |`），
 * 而绝大多数手写 / 工具生成的文档用三个（`| --- |`）。把最小形式扩成三个，其余保持原样。
 */
export function normalizeTableDelimiters(markdown: string) {
  return markdown.replace(/^\|(?:\s*:?-:?\s*\|)+\s*$/gm, (line) =>
    line.replace(/:?-:?/g, (cell) => {
      if (cell === "-") return "---";
      if (cell === ":-") return ":--";
      if (cell === "-:") return "--:";
      if (cell === ":-:") return ":-:";
      return cell;
    }),
  );
}

/**
 * 应用序列化风格并装配所有已启用的 Feature。
 * 交互式编辑器（Crepe）与测试用的无界面编辑器共用这一份配置。
 */
export function configureMarkdown(editor: Editor, env: FeatureEnv) {
  editor.config((ctx) => {
    ctx.update(remarkStringifyOptionsCtx, (prev) => ({
      ...prev,
      ...MARKDOWN_STYLE,
      handlers: { ...prev.handlers, break: hardBreakHandler },
    }));
    // 表格相关选项由 remark-gfm 自己的序列化扩展读取，需单独传给它
    ctx.set(remarkGFMPlugin.options.key, {
      tablePipeAlign: MARKDOWN_STYLE.tablePipeAlign,
      tableCellPadding: MARKDOWN_STYLE.tableCellPadding,
    });
  });
  for (const feature of enabledFeatures()) feature.setupMilkdown?.(editor, env);
  return editor;
}
