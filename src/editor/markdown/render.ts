import { unified } from "unified";
import remarkParse from "remark-parse";
import remarkGfm from "remark-gfm";
import remarkMath from "remark-math";
import remarkRehype from "remark-rehype";
import rehypeKatex from "rehype-katex";
import rehypeRaw from "rehype-raw";
import rehypeStringify from "rehype-stringify";
import { visit } from "unist-util-visit";
import type { Root as MdastRoot } from "mdast";
import type { Root as HastRoot, Element, ElementContent } from "hast";
import {
  bundledLanguages,
  createHighlighter,
  createJavaScriptRegexEngine,
  type BundledLanguage,
  type Highlighter,
} from "shiki";
import { extractOutline } from "./outline";
import { t } from "@/i18n";

export interface RenderOptions {
  /** 把相对图片地址解析为可加载 URL；不传则原样保留 */
  resolveImage?: (src: string) => string;
  /** 代码高亮主题 */
  codeTheme?: "github-light" | "github-dark";
  /** [TOC] 展开后的标题，默认取当前界面语言 */
  tocTitle?: string;
}

/**
 * Markdown → 静态 HTML（打印 / 导出共用）。
 * 与编辑器共用同一套 remark 语法扩展（gfm、math、脚注、[TOC]），
 * 但输出是纯 HTML，不依赖 ProseMirror。
 */
export async function renderMarkdownToHtml(markdown: string, opts: RenderOptions = {}): Promise<string> {
  const outline = extractOutline(markdown);
  const slugs = headingSlugs(outline.map((h) => h.text));

  const processor = unified()
    .use(remarkParse)
    .use(remarkGfm)
    .use(remarkMath)
    .use(remarkTocPlaceholder)
    .use(remarkRehype, { allowDangerousHtml: true })
    .use(rehypeRaw)
    .use(rehypeKatex, { strict: false })
    .use(rehypeHeadingIds, { slugs })
    .use(rehypeExpandToc, { outline, slugs, title: opts.tocTitle ?? t("toc.title") })
    .use(rehypeImages, { resolve: opts.resolveImage })
    .use(rehypeStringify);

  const file = await processor.process(markdown);
  const html = String(file);
  return highlightCodeBlocks(html, opts.codeTheme ?? "github-light");
}

/* ---------- 插件 ---------- */

/** 单独成段的 [TOC] → 占位 html 节点 */
function remarkTocPlaceholder() {
  return (tree: MdastRoot) => {
    visit(tree, "paragraph", (node, index, parent) => {
      if (!parent || index === undefined || node.children.length !== 1) return;
      const c = node.children[0];
      if (c.type === "text" && /^\s*\[\[?toc\]\]?\s*$/i.test(c.value)) {
        parent.children[index] = { type: "html", value: '<nav class="toc" data-toc></nav>' };
      }
    });
  };
}

function headingSlugs(texts: string[]) {
  const seen = new Map<string, number>();
  return texts.map((t) => {
    const base =
      t
        .toLowerCase()
        .trim()
        .replace(/[^\p{L}\p{N}\s-]/gu, "")
        .replace(/\s+/g, "-") || "section";
    const n = seen.get(base) ?? 0;
    seen.set(base, n + 1);
    return n ? `${base}-${n}` : base;
  });
}

function rehypeHeadingIds({ slugs }: { slugs: string[] }) {
  return (tree: HastRoot) => {
    let i = 0;
    visit(tree, "element", (node: Element) => {
      if (/^h[1-6]$/.test(node.tagName) && i < slugs.length) {
        node.properties = { ...node.properties, id: slugs[i++] };
      }
    });
  };
}

function rehypeExpandToc({ outline, slugs, title }: { outline: ReturnType<typeof extractOutline>; slugs: string[]; title: string }) {
  return (tree: HastRoot) => {
    visit(tree, "element", (node: Element) => {
      if (node.tagName !== "nav" || !("dataToc" in (node.properties ?? {}))) return;
      const minLevel = Math.min(6, ...outline.map((h) => h.level));
      const items: ElementContent[] = outline.map((h, i) => ({
        type: "element",
        tagName: "li",
        properties: { style: `padding-left:${(h.level - minLevel) * 16}px` },
        children: [
          {
            type: "element",
            tagName: "a",
            properties: { href: `#${slugs[i]}` },
            children: [{ type: "text", value: h.text }],
          },
        ],
      }));
      node.children = [
        { type: "element", tagName: "div", properties: { className: ["toc-title"] }, children: [{ type: "text", value: title }] },
        { type: "element", tagName: "ul", properties: {}, children: items },
      ];
    });
  };
}

function rehypeImages({ resolve }: { resolve?: (src: string) => string }) {
  return (tree: HastRoot) => {
    if (!resolve) return;
    visit(tree, "element", (node: Element) => {
      if (node.tagName === "img" && typeof node.properties?.src === "string") {
        node.properties.src = resolve(node.properties.src);
      }
    });
  };
}

/* ---------- 代码高亮（后处理，避免把 shiki 塞进 unified 管线） ---------- */

const CODE_RE = /<pre><code(?: class="language-([^"]+)")?>([\s\S]*?)<\/code><\/pre>/g;

/** 使用纯 JS 正则引擎（无需 WASM），语言按需加载 */
let highlighterPromise: Promise<Highlighter> | null = null;
function getHighlighter() {
  highlighterPromise ??= createHighlighter({
    themes: ["github-light", "github-dark"],
    langs: [],
    engine: createJavaScriptRegexEngine({ forgiving: true }),
  });
  return highlighterPromise;
}

async function highlightCodeBlocks(html: string, theme: "github-light" | "github-dark") {
  const matches = [...html.matchAll(CODE_RE)];
  if (!matches.length) return html;
  const hl = await getHighlighter();

  const rendered = await Promise.all(
    matches.map(async (m) => {
      const requested = (m[1] ?? "text").toLowerCase();
      const code = decodeEntities(m[2]);
      let lang = "text";
      if (requested in bundledLanguages) {
        try {
          if (!hl.getLoadedLanguages().includes(requested)) await hl.loadLanguage(requested as BundledLanguage);
          lang = requested;
        } catch {
          lang = "text";
        }
      }
      return hl.codeToHtml(code, { lang, theme });
    }),
  );
  let i = 0;
  return html.replace(CODE_RE, () => rendered[i++]);
}

function decodeEntities(s: string) {
  return s
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#x27;|&#39;/g, "'")
    .replace(/&amp;/g, "&");
}
