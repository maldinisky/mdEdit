import { remarkInlineLinkPlugin } from "@milkdown/kit/preset/commonmark";
import { $markSchema, $nodeSchema, $remark, $view } from "@milkdown/kit/utils";
import type { Node as ProseNode } from "@milkdown/kit/prose/model";
import type { NodeView } from "@milkdown/kit/prose/view";
import { visit } from "unist-util-visit";
import type { Root } from "mdast";
import type { EditorFeature } from "../types";
import { t } from "@/i18n";

/**
 * 引用式链接 / 图片与链接定义：
 *   [文本][ref]   [文本][]   [文本]      → link_reference 标记
 *   ![alt][ref]                         → image_reference 节点
 *   [ref]: https://example.com "标题"   → definition 块节点
 *
 * Milkdown 默认用 remark-inline-links 把引用链接展开成内联链接并丢弃定义，
 * 这里移除该插件并补上对应 schema，使引用形式在往返中原样保留。
 */

type ReferenceType = "full" | "collapsed" | "shortcut";

interface Definition {
  url: string;
  title: string | null;
}

interface MdastNode {
  type: string;
  identifier?: string;
  label?: string;
  referenceType?: ReferenceType;
  url?: string;
  title?: string | null;
  alt?: string | null;
  children?: MdastNode[];
  data?: Record<string, unknown>;
}

/** 解析阶段把定义中的 url / title 附到引用节点上，供渲染时使用 */
const remarkResolveReferences = $remark("mdeditResolveReferences", () => () => (tree: Root) => {
  const defs = new Map<string, Definition>();
  visit(tree, "definition", (node) => {
    defs.set(node.identifier, { url: node.url, title: node.title ?? null });
  });
  visit(tree, (node) => {
    if (node.type === "linkReference" || node.type === "imageReference") {
      const def = defs.get(node.identifier);
      (node as MdastNode).data = {
        ...(node.data as Record<string, unknown> | undefined),
        resolvedUrl: def?.url ?? null,
        resolvedTitle: def?.title ?? null,
      };
    }
  });
});

const linkReferenceSchema = $markSchema("link_reference", () => ({
  attrs: {
    identifier: { default: "" },
    label: { default: "" },
    referenceType: { default: "full" },
    href: { default: null },
    title: { default: null },
  },
  inclusive: false,
  parseDOM: [
    {
      tag: 'a[data-type="link-reference"]',
      getAttrs: (dom) => {
        const el = dom as HTMLElement;
        return {
          identifier: el.dataset.identifier ?? "",
          label: el.dataset.label ?? "",
          referenceType: el.dataset.referenceType ?? "full",
          href: el.getAttribute("href"),
          title: el.getAttribute("title"),
        };
      },
    },
  ],
  toDOM: (mark) => [
    "a",
    {
      "data-type": "link-reference",
      "data-identifier": mark.attrs.identifier,
      "data-label": mark.attrs.label,
      "data-reference-type": mark.attrs.referenceType,
      class: mark.attrs.href ? "link-reference" : "link-reference unresolved",
      href: mark.attrs.href ?? "#",
      title: mark.attrs.title ?? (mark.attrs.href ? undefined : t("linkRef.notFound", { label: mark.attrs.label })),
    },
  ],
  parseMarkdown: {
    match: (node) => node.type === "linkReference",
    runner: (state, node, markType) => {
      const n = node as unknown as MdastNode;
      state.openMark(markType, {
        identifier: n.identifier ?? "",
        label: n.label ?? n.identifier ?? "",
        referenceType: n.referenceType ?? "full",
        href: (n.data?.resolvedUrl as string | null) ?? null,
        title: (n.data?.resolvedTitle as string | null) ?? null,
      });
      state.next(node.children);
      state.closeMark(markType);
    },
  },
  toMarkdown: {
    match: (mark) => mark.type.name === "link_reference",
    runner: (state, mark) => {
      state.withMark(mark, "linkReference", undefined, {
        identifier: mark.attrs.identifier,
        label: mark.attrs.label,
        referenceType: mark.attrs.referenceType,
      });
    },
  },
}));

const imageReferenceSchema = $nodeSchema("image_reference", () => ({
  group: "inline",
  inline: true,
  atom: true,
  draggable: true,
  attrs: {
    alt: { default: "" },
    identifier: { default: "" },
    label: { default: "" },
    referenceType: { default: "full" },
    src: { default: null },
    title: { default: null },
  },
  parseDOM: [
    {
      tag: 'img[data-type="image-reference"]',
      getAttrs: (dom) => {
        const el = dom as HTMLElement;
        return {
          alt: el.getAttribute("alt") ?? "",
          identifier: el.dataset.identifier ?? "",
          label: el.dataset.label ?? "",
          referenceType: el.dataset.referenceType ?? "full",
          src: el.getAttribute("src"),
          title: el.getAttribute("title"),
        };
      },
    },
  ],
  toDOM: (node) => [
    "img",
    {
      "data-type": "image-reference",
      "data-identifier": node.attrs.identifier,
      "data-label": node.attrs.label,
      "data-reference-type": node.attrs.referenceType,
      src: node.attrs.src ?? "",
      alt: node.attrs.alt,
      title: node.attrs.title ?? undefined,
    },
  ],
  parseMarkdown: {
    match: (node) => node.type === "imageReference",
    runner: (state, node, type) => {
      const n = node as unknown as MdastNode;
      state.addNode(type, {
        alt: n.alt ?? "",
        identifier: n.identifier ?? "",
        label: n.label ?? n.identifier ?? "",
        referenceType: n.referenceType ?? "full",
        src: (n.data?.resolvedUrl as string | null) ?? null,
        title: (n.data?.resolvedTitle as string | null) ?? null,
      });
    },
  },
  toMarkdown: {
    match: (node) => node.type.name === "image_reference",
    runner: (state, node) => {
      state.addNode("imageReference", undefined, undefined, {
        alt: node.attrs.alt,
        identifier: node.attrs.identifier,
        label: node.attrs.label,
        referenceType: node.attrs.referenceType,
      });
    },
  },
}));

const definitionSchema = $nodeSchema("definition", () => ({
  group: "block",
  atom: true,
  selectable: true,
  attrs: {
    identifier: { default: "" },
    label: { default: "" },
    url: { default: "" },
    title: { default: null },
  },
  parseDOM: [
    {
      tag: 'div[data-type="definition"]',
      getAttrs: (dom) => {
        const el = dom as HTMLElement;
        return {
          identifier: el.dataset.identifier ?? "",
          label: el.dataset.label ?? "",
          url: el.dataset.url ?? "",
          title: el.dataset.title ?? null,
        };
      },
    },
  ],
  toDOM: (node) => [
    "div",
    {
      "data-type": "definition",
      "data-identifier": node.attrs.identifier,
      "data-label": node.attrs.label,
      "data-url": node.attrs.url,
      "data-title": node.attrs.title ?? undefined,
      class: "link-definition",
    },
  ],
  parseMarkdown: {
    match: (node) => node.type === "definition",
    runner: (state, node, type) => {
      const n = node as unknown as MdastNode;
      state.addNode(type, {
        identifier: n.identifier ?? "",
        label: n.label ?? n.identifier ?? "",
        url: n.url ?? "",
        title: n.title ?? null,
      });
    },
  },
  toMarkdown: {
    match: (node) => node.type.name === "definition",
    runner: (state, node) => {
      state.addNode("definition", undefined, undefined, {
        identifier: node.attrs.identifier,
        label: node.attrs.label,
        url: node.attrs.url,
        title: node.attrs.title,
      });
    },
  },
}));

/** 定义行的展示视图：`[label]: url "title"`，URL 可点击编辑 */
const definitionView = $view(definitionSchema.node, () => (node, view, getPos): NodeView => {
  const dom = document.createElement("div");
  dom.className = "link-definition";
  dom.dataset.type = "definition";
  dom.contentEditable = "false";

  const render = (n: ProseNode) => {
    dom.replaceChildren();
    const label = document.createElement("span");
    label.className = "link-definition-label";
    label.textContent = `[${n.attrs.label}]:`;

    const url = document.createElement("input");
    url.className = "link-definition-url";
    url.value = n.attrs.url;
    url.placeholder = t("linkRef.url");
    url.spellcheck = false;

    const title = document.createElement("input");
    title.className = "link-definition-title";
    title.value = n.attrs.title ?? "";
    title.placeholder = t("linkRef.title");

    const commit = () => {
      const pos = getPos();
      if (pos === undefined) return;
      const next = { ...n.attrs, url: url.value.trim(), title: title.value.trim() || null };
      if (next.url === n.attrs.url && next.title === n.attrs.title) return;
      view.dispatch(view.state.tr.setNodeMarkup(pos, undefined, next));
    };
    for (const input of [url, title]) {
      input.addEventListener("change", commit);
      input.addEventListener("blur", commit);
      input.addEventListener("keydown", (e) => {
        if (e.key === "Enter") {
          e.preventDefault();
          input.blur();
        }
        e.stopPropagation();
      });
      input.addEventListener("mousedown", (e) => e.stopPropagation());
    }
    dom.append(label, url, title);
  };
  render(node);

  return {
    dom,
    update(updated) {
      if (updated.type !== node.type) return false;
      node = updated;
      render(updated);
      return true;
    },
    stopEvent: (e) => e.target instanceof HTMLInputElement,
    ignoreMutation: () => true,
  };
});

export const linkReferenceFeature: EditorFeature = {
  id: "link-reference",
  enabledByDefault: true,
  setupMilkdown(editor) {
    void editor.remove(remarkInlineLinkPlugin);
    editor
      .use(remarkResolveReferences)
      .use(linkReferenceSchema)
      .use(imageReferenceSchema)
      .use(definitionSchema)
      .use(definitionView);
  },
};
