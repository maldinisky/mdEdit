import { HighlightStyle, syntaxHighlighting } from "@codemirror/language";
import { EditorView } from "@codemirror/view";
import { tags as t } from "@lezer/highlight";
import type { Extension } from "@codemirror/state";

/**
 * 编辑器配色全部引用 tokens.css 的 CSS 变量，
 * 应用主题切换时只需切换 `dark` 标志（影响 CodeMirror 的一些默认行为）。
 */
function baseTheme(dark: boolean): Extension {
  return EditorView.theme(
    {
      "&": {
        height: "100%",
        color: "var(--code-fg)",
        backgroundColor: "var(--bg)",
        fontSize: "var(--editor-font-size, 14px)",
      },
      ".cm-scroller": {
        fontFamily: "var(--font-mono)",
        lineHeight: "1.7",
      },
      ".cm-content": {
        padding: "24px 0 50vh 0",
        caretColor: "var(--accent)",
      },
      ".cm-line": {
        padding: "0 32px",
      },
      "&.cm-focused": {
        outline: "none",
      },
      ".cm-cursor, .cm-dropCursor": {
        borderLeftColor: "var(--accent)",
        borderLeftWidth: "2px",
      },
      "&.cm-focused > .cm-scroller > .cm-selectionLayer .cm-selectionBackground, .cm-selectionBackground, ::selection":
        {
          backgroundColor: "var(--selection) !important",
        },
      ".cm-activeLine": {
        backgroundColor: "transparent",
      },
      ".cm-gutters": {
        backgroundColor: "var(--bg)",
        color: "var(--fg-faint)",
        border: "none",
        fontFamily: "var(--font-mono)",
      },
      ".cm-lineNumbers .cm-gutterElement": {
        padding: "0 8px 0 16px",
        minWidth: "40px",
      },
      ".cm-activeLineGutter": {
        backgroundColor: "transparent",
        color: "var(--fg-muted)",
      },
      ".cm-foldPlaceholder": {
        backgroundColor: "var(--bg-hover)",
        border: "none",
        color: "var(--fg-muted)",
      },
      ".cm-panels": {
        backgroundColor: "var(--bg-elevated)",
        color: "var(--fg)",
        borderBottom: "1px solid var(--border)",
      },
      ".cm-panels.cm-panels-bottom": {
        borderTop: "1px solid var(--border)",
        borderBottom: "none",
      },
      ".cm-panel.cm-search": {
        padding: "6px 10px",
        fontFamily: "var(--font-ui)",
        fontSize: "12px",
      },
      ".cm-panel.cm-search input, .cm-panel.cm-search button": {
        fontFamily: "var(--font-ui)",
        fontSize: "12px",
        borderRadius: "4px",
        border: "1px solid var(--border)",
        background: "var(--bg)",
        color: "var(--fg)",
        padding: "2px 6px",
        margin: "0 3px 0 0",
      },
      ".cm-panel.cm-search button:hover": {
        background: "var(--bg-hover)",
      },
      ".cm-panel.cm-search label": {
        marginLeft: "6px",
      },
      ".cm-searchMatch": {
        backgroundColor: "color-mix(in srgb, var(--warning) 35%, transparent)",
      },
      ".cm-searchMatch.cm-searchMatch-selected": {
        backgroundColor: "color-mix(in srgb, var(--warning) 65%, transparent)",
      },
      ".cm-tooltip": {
        backgroundColor: "var(--bg-elevated)",
        border: "1px solid var(--border)",
        color: "var(--fg)",
      },
      ".cm-tooltip-autocomplete ul li[aria-selected]": {
        backgroundColor: "var(--accent-soft)",
        color: "var(--fg)",
      },
    },
    { dark },
  );
}

const markdownHighlight = HighlightStyle.define([
  { tag: t.heading, color: "var(--code-heading)", fontWeight: "700" },
  { tag: t.heading1, fontSize: "1.5em" },
  { tag: t.heading2, fontSize: "1.3em" },
  { tag: t.heading3, fontSize: "1.15em" },
  { tag: t.strong, fontWeight: "700" },
  { tag: t.emphasis, fontStyle: "italic" },
  { tag: t.strikethrough, textDecoration: "line-through", color: "var(--fg-muted)" },
  { tag: t.link, color: "var(--code-link)" },
  { tag: t.url, color: "var(--code-link)", textDecoration: "underline" },
  { tag: t.quote, color: "var(--code-quote)", fontStyle: "italic" },
  { tag: t.monospace, color: "var(--code-emphasis)" },
  { tag: t.processingInstruction, color: "var(--code-punct)" },
  { tag: t.meta, color: "var(--code-punct)" },
  { tag: t.contentSeparator, color: "var(--code-punct)", fontWeight: "700" },
  { tag: t.list, color: "var(--code-keyword)" },
  { tag: t.labelName, color: "var(--code-heading)" },
  { tag: t.escape, color: "var(--code-emphasis)" },
  // 代码块内嵌语言的高亮
  { tag: t.keyword, color: "var(--code-keyword)" },
  { tag: [t.string, t.special(t.string)], color: "var(--code-string)" },
  { tag: t.comment, color: "var(--code-comment)", fontStyle: "italic" },
  { tag: [t.number, t.bool, t.null, t.atom], color: "var(--code-heading)" },
  { tag: [t.function(t.variableName), t.definition(t.variableName)], color: "var(--code-emphasis)" },
  { tag: [t.typeName, t.className], color: "var(--code-heading)" },
  { tag: t.propertyName, color: "var(--code-string)" },
  { tag: t.operator, color: "var(--code-keyword)" },
  { tag: [t.tagName, t.angleBracket], color: "var(--code-keyword)" },
  { tag: t.attributeName, color: "var(--code-emphasis)" },
  { tag: t.invalid, color: "var(--danger)" },
]);

export function editorTheme(dark: boolean): Extension {
  return [baseTheme(dark), syntaxHighlighting(markdownHighlight)];
}

/** 所见即所得模式下代码块内嵌 CodeMirror 使用的精简主题 */
export function codeBlockTheme(dark: boolean): Extension {
  return [
    EditorView.theme(
      {
        "&": { backgroundColor: "transparent", color: "var(--code-fg)", fontSize: "13px" },
        ".cm-scroller": { fontFamily: "var(--font-mono)", lineHeight: "1.6" },
        ".cm-content": { padding: "8px 0" },
        "&.cm-focused": { outline: "none" },
        ".cm-cursor": { borderLeftColor: "var(--accent)", borderLeftWidth: "2px" },
        ".cm-gutters": { backgroundColor: "transparent", color: "var(--fg-faint)", border: "none" },
        ".cm-activeLine, .cm-activeLineGutter": { backgroundColor: "transparent" },
        "&.cm-focused > .cm-scroller > .cm-selectionLayer .cm-selectionBackground, .cm-selectionBackground": {
          backgroundColor: "var(--selection) !important",
        },
        ".cm-foldPlaceholder": { backgroundColor: "var(--bg-hover)", border: "none", color: "var(--fg-muted)" },
        ".cm-matchingBracket": { backgroundColor: "var(--accent-soft)", outline: "none" },
      },
      { dark },
    ),
    syntaxHighlighting(markdownHighlight),
  ];
}
