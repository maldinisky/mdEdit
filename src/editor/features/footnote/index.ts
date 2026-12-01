import { commandsCtx, editorViewCtx } from "@milkdown/kit/core";
import type { Ctx } from "@milkdown/kit/ctx";
import { clearTextInCurrentBlockCommand } from "@milkdown/kit/preset/commonmark";
import { footnoteDefinitionSchema, footnoteReferenceSchema } from "@milkdown/kit/preset/gfm";
import type { Node as ProseNode } from "@milkdown/kit/prose/model";
import { Plugin, PluginKey, TextSelection } from "@milkdown/kit/prose/state";
import type { EditorView } from "@milkdown/kit/prose/view";
import { $prose } from "@milkdown/kit/utils";
import { computePosition, flip, offset, shift } from "@floating-ui/dom";
import type { EditorFeature } from "../types";
import { t } from "@/i18n";

/**
 * 脚注交互（schema 由 gfm 预设提供）：
 * - 点击脚注引用跳到对应定义；点击定义标签跳回首个引用
 * - 悬浮脚注引用预览定义内容
 * - 斜杠菜单"脚注"：插入下一个编号的引用并在文末追加定义
 */

function findDefinition(doc: ProseNode, label: string): { node: ProseNode; pos: number } | null {
  let found: { node: ProseNode; pos: number } | null = null;
  doc.descendants((node, pos) => {
    if (found) return false;
    if (node.type.name === "footnote_definition" && node.attrs.label === label) found = { node, pos };
    return !found;
  });
  return found;
}

function findReference(doc: ProseNode, label: string): number | null {
  let found: number | null = null;
  doc.descendants((node, pos) => {
    if (found !== null) return false;
    if (node.type.name === "footnote_reference" && node.attrs.label === label) found = pos;
    return found === null;
  });
  return found;
}

function scrollAndSelect(view: EditorView, pos: number) {
  const $pos = view.state.doc.resolve(pos);
  const selection = TextSelection.near($pos, 1);
  view.dispatch(view.state.tr.setSelection(selection).scrollIntoView());
  view.focus();
}

class FootnotePreview {
  private el: HTMLElement;
  private hideTimer: number | null = null;

  constructor(private view: EditorView) {
    this.el = document.createElement("div");
    this.el.className = "footnote-preview";
    this.el.style.display = "none";
    document.body.appendChild(this.el);

    view.dom.addEventListener("mouseover", this.onOver);
    view.dom.addEventListener("mouseout", this.onOut);
  }

  private onOver = (e: MouseEvent) => {
    const target = (e.target as HTMLElement).closest<HTMLElement>('sup[data-type="footnote_reference"]');
    if (!target) return;
    const label = target.dataset.label ?? "";
    const def = findDefinition(this.view.state.doc, label);
    if (this.hideTimer) window.clearTimeout(this.hideTimer);
    this.el.textContent = def ? def.node.textContent || t("footnote.empty") : t("footnote.notFound", { label });
    this.el.style.display = "block";
    void computePosition(target, this.el, {
      placement: "top",
      middleware: [offset(6), flip(), shift({ padding: 8 })],
    }).then(({ x, y }) => Object.assign(this.el.style, { left: `${x}px`, top: `${y}px` }));
  };

  private onOut = (e: MouseEvent) => {
    if (!(e.target as HTMLElement).closest('sup[data-type="footnote_reference"]')) return;
    this.hideTimer = window.setTimeout(() => (this.el.style.display = "none"), 120);
  };

  destroy() {
    this.view.dom.removeEventListener("mouseover", this.onOver);
    this.view.dom.removeEventListener("mouseout", this.onOut);
    this.el.remove();
  }
}

const footnotePlugin = $prose(
  () =>
    new Plugin({
      key: new PluginKey("MDEDIT_FOOTNOTE"),
      view: (view) => {
        const preview = new FootnotePreview(view);
        return { destroy: () => preview.destroy() };
      },
      props: {
        handleClickOn(view, _pos, node, _nodePos, event) {
          if (node.type.name === "footnote_reference") {
            const def = findDefinition(view.state.doc, node.attrs.label);
            if (def) scrollAndSelect(view, def.pos + 1);
            return true;
          }
          if (node.type.name === "footnote_definition" && (event.target as HTMLElement).tagName === "DT") {
            const ref = findReference(view.state.doc, node.attrs.label);
            if (ref !== null) scrollAndSelect(view, ref + 1);
            return true;
          }
          return false;
        },
      },
    }),
);

function nextFootnoteLabel(doc: ProseNode) {
  let max = 0;
  doc.descendants((node) => {
    if (node.type.name === "footnote_reference" || node.type.name === "footnote_definition") {
      const n = Number.parseInt(node.attrs.label, 10);
      if (!Number.isNaN(n)) max = Math.max(max, n);
    }
    return true;
  });
  return String(max + 1);
}

/** 供斜杠菜单调用 */
export function insertFootnote(ctx: Ctx) {
  const view = ctx.get(editorViewCtx);
  ctx.get(commandsCtx).call(clearTextInCurrentBlockCommand.key);
  const { state } = view;
  const label = nextFootnoteLabel(state.doc);
  const refType = footnoteReferenceSchema.type(ctx);
  const defType = footnoteDefinitionSchema.type(ctx);
  const paragraph = state.schema.nodes.paragraph;

  let tr = state.tr.replaceSelectionWith(refType.create({ label }));
  const definition = defType.create({ label }, paragraph.create());
  tr = tr.insert(tr.doc.content.size, definition);
  // 光标放进新定义里，方便立刻输入脚注内容
  const defPos = tr.doc.content.size - definition.nodeSize + 2;
  tr = tr.setSelection(TextSelection.create(tr.doc, defPos)).scrollIntoView();
  view.dispatch(tr);
  view.focus();
}

export const footnoteSlashIcon = `<svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M4 19h16"/><path d="M6 15V5h3.5a3 3 0 0 1 0 6H6"/><path d="M17 8h3"/><path d="M18.5 6.5v3"/></svg>`;

export const footnoteFeature: EditorFeature = {
  id: "footnote",
  enabledByDefault: true,
  setupMilkdown(editor) {
    editor.use(footnotePlugin);
  },
};
