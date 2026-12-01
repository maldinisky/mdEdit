import { InputRule } from "@milkdown/kit/prose/inputrules";
import { Plugin, PluginKey } from "@milkdown/kit/prose/state";
import type { EditorView } from "@milkdown/kit/prose/view";
import { $inputRule, $prose } from "@milkdown/kit/utils";
import { computePosition, flip, offset, shift } from "@floating-ui/dom";
import type { EditorFeature } from "../types";
import { lookupEmoji, searchEmoji } from "./data";

const SHORTCODE_RE = /:([a-z0-9_+-]+):$/;
const PARTIAL_RE = /(?:^|\s):([a-z0-9_+-]{1,30})$/;

/** 输入 `:smile:` 后自动替换为对应 Emoji */
const emojiInputRule = $inputRule(
  () =>
    new InputRule(SHORTCODE_RE, (state, match, start, end) => {
      const emoji = lookupEmoji(match[1]);
      if (!emoji) return null;
      return state.tr.insertText(emoji, start, end);
    }),
);

interface Suggestion {
  emoji: string;
  name: string;
}

/** 输入 `:ro` 时弹出候选列表，方向键选择、Enter / Tab 确认、Esc 关闭 */
class EmojiSuggest {
  private el: HTMLElement;
  private items: Suggestion[] = [];
  private index = 0;
  private range: { from: number; to: number } | null = null;

  constructor(private view: EditorView) {
    this.el = document.createElement("div");
    this.el.className = "emoji-suggest";
    this.el.style.display = "none";
    this.el.addEventListener("mousedown", (e) => e.preventDefault());
    document.body.appendChild(this.el);
  }

  get active() {
    return this.items.length > 0;
  }

  update(view: EditorView) {
    this.view = view;
    const { selection } = view.state;
    if (!selection.empty || !view.hasFocus()) return this.hide();
    const $from = selection.$from;
    if (!$from.parent.isTextblock || $from.parent.type.spec.code) return this.hide();

    const textBefore = $from.parent.textBetween(0, $from.parentOffset, undefined, "￼");
    const match = PARTIAL_RE.exec(textBefore);
    if (!match) return this.hide();

    const items = searchEmoji(match[1]);
    if (!items.length) return this.hide();

    const from = selection.from - match[1].length - 1;
    this.range = { from, to: selection.from };
    this.items = items;
    this.index = Math.min(this.index, items.length - 1);
    this.render();
    this.position();
  }

  handleKeyDown(e: KeyboardEvent) {
    if (!this.active) return false;
    switch (e.key) {
      case "ArrowDown":
        this.index = (this.index + 1) % this.items.length;
        this.render();
        return true;
      case "ArrowUp":
        this.index = (this.index - 1 + this.items.length) % this.items.length;
        this.render();
        return true;
      case "Enter":
      case "Tab":
        this.commit(this.items[this.index]);
        return true;
      case "Escape":
        this.hide();
        return true;
    }
    return false;
  }

  private commit(item: Suggestion) {
    if (!this.range) return;
    const { from, to } = this.range;
    this.view.dispatch(this.view.state.tr.insertText(item.emoji, from, to));
    this.hide();
    this.view.focus();
  }

  private render() {
    this.el.replaceChildren(
      ...this.items.map((item, i) => {
        const row = document.createElement("div");
        row.className = "emoji-suggest-item" + (i === this.index ? " selected" : "");
        row.innerHTML = `<span class="emoji-suggest-glyph"></span><span class="emoji-suggest-name"></span>`;
        (row.firstElementChild as HTMLElement).textContent = item.emoji;
        (row.lastElementChild as HTMLElement).textContent = `:${item.name}:`;
        row.addEventListener("click", () => this.commit(item));
        return row;
      }),
    );
    this.el.style.display = "block";
  }

  private position() {
    if (!this.range) return;
    const coords = this.view.coordsAtPos(this.range.from);
    const reference = {
      getBoundingClientRect: () =>
        new DOMRect(coords.left, coords.top, 0, coords.bottom - coords.top),
    };
    void computePosition(reference, this.el, {
      placement: "bottom-start",
      middleware: [offset(4), flip(), shift({ padding: 8 })],
    }).then(({ x, y }) => {
      Object.assign(this.el.style, { left: `${x}px`, top: `${y}px` });
    });
  }

  hide() {
    this.items = [];
    this.index = 0;
    this.range = null;
    this.el.style.display = "none";
  }

  destroy() {
    this.el.remove();
  }
}

const emojiSuggestKey = new PluginKey("MDEDIT_EMOJI_SUGGEST");

const emojiSuggestPlugin = $prose(() => {
  let suggest: EmojiSuggest | null = null;
  return new Plugin({
    key: emojiSuggestKey,
    view(view) {
      suggest = new EmojiSuggest(view);
      return {
        update: (v) => suggest?.update(v),
        destroy: () => {
          suggest?.destroy();
          suggest = null;
        },
      };
    },
    props: {
      handleKeyDown: (_view, event) => suggest?.handleKeyDown(event) ?? false,
    },
  });
});

export const emojiFeature: EditorFeature = {
  id: "emoji",
  enabledByDefault: true,
  setupMilkdown(editor) {
    editor.use(emojiInputRule).use(emojiSuggestPlugin);
  },
};
