import { editorViewCtx } from "@milkdown/kit/core";
import type { Ctx } from "@milkdown/kit/ctx";
import type { EditorView } from "@milkdown/kit/prose/view";
import { $prose } from "@milkdown/kit/utils";
import {
  SearchQuery,
  findNext,
  findPrev,
  getMatchHighlights,
  getSearchState,
  replaceAll,
  replaceCurrent,
  search,
  setSearchState,
} from "prosemirror-search";
import type { EditorFeature } from "../types";

export interface SearchOptions {
  search: string;
  replace?: string;
  caseSensitive?: boolean;
  regexp?: boolean;
  wholeWord?: boolean;
}

/** 所见即所得模式的查找 / 替换，基于 prosemirror-search 的高亮装饰与命令 */
export const searchFeature: EditorFeature = {
  id: "search",
  enabledByDefault: true,
  setupMilkdown(editor) {
    editor.use($prose(() => search()));
  },
};

/**
 * 焦点在查找输入框时，ProseMirror 自己的 scrollIntoView 不会生效（它只在编辑器持有焦点时滚动），
 * 这里按选区坐标手动把当前匹配滚到可视区中部。
 */
function revealSelection(view: EditorView) {
  const scroller = view.dom.closest<HTMLElement>(".milkdown");
  if (!scroller) return;
  const { from } = view.state.selection;
  let coords: { top: number; bottom: number };
  try {
    coords = view.coordsAtPos(from);
  } catch {
    return;
  }
  const box = scroller.getBoundingClientRect();
  if (coords.top >= box.top + 40 && coords.bottom <= box.bottom - 40) return;
  const target = scroller.scrollTop + (coords.top - box.top) - box.height / 2;
  scroller.scrollTo({ top: Math.max(0, target), behavior: "auto" });
}

/** 面板层调用的一组操作；每次都从 ctx 取当前 view */
export function searchActions(ctx: Ctx) {
  const view = () => ctx.get(editorViewCtx);
  return {
    setQuery(opts: SearchOptions) {
      const v = view();
      const query = new SearchQuery({
        search: opts.search,
        replace: opts.replace ?? "",
        caseSensitive: opts.caseSensitive ?? false,
        regexp: opts.regexp ?? false,
        wholeWord: opts.wholeWord ?? false,
      });
      v.dispatch(setSearchState(v.state.tr, query));
      return query.valid;
    },
    clear() {
      const v = view();
      v.dispatch(setSearchState(v.state.tr, new SearchQuery({ search: "" })));
    },
    next() {
      const v = view();
      const ok = findNext(v.state, v.dispatch, v);
      revealSelection(v);
      return ok;
    },
    prev() {
      const v = view();
      const ok = findPrev(v.state, v.dispatch, v);
      revealSelection(v);
      return ok;
    },
    replaceCurrent() {
      const v = view();
      const ok = replaceCurrent(v.state, v.dispatch, v);
      revealSelection(v);
      return ok;
    },
    replaceAll() {
      const v = view();
      return replaceAll(v.state, v.dispatch, v);
    },
    count() {
      const state = view().state;
      if (!getSearchState(state)?.query.valid) return 0;
      return getMatchHighlights(state).find().length;
    },
    focusEditor() {
      view().focus();
    },
  };
}
