import type { Node as ProseNode } from "@milkdown/kit/prose/model";
import { Plugin, PluginKey } from "@milkdown/kit/prose/state";
import type { EditorView } from "@milkdown/kit/prose/view";
import { $prose } from "@milkdown/kit/utils";
import type { EditorFeature } from "../types";

/**
 * 表格列宽：按各列内容量给出百分比宽度，配合 table-layout: fixed 让长内容在列内换行。
 *
 * 浏览器的自动布局会以"最长不可断串"决定列的最小宽度，一列长 API 路径就能挤垮其他列；
 * 而纯固定布局又只会平均分配。这里取折中：
 *   - 每列权重 = 该列单元格文本的"典型长度"（取中位数附近，避免单个超长串主导）
 *   - 权重限制在 [min, max] 区间内再归一化成百分比
 *   - 用户手动拖过列宽（colwidth 属性非空）的表格不干预
 */

/** 权重区间（以半角字符数计）：下限保证短列可读，上限避免一列独占 */
const MIN_WEIGHT = 8;
const MAX_WEIGHT = 32;

function cellTextLength(cell: ProseNode) {
  // 中文字符按 2 计，与等宽显示宽度大致一致
  let n = 0;
  for (const ch of cell.textContent) n += /[　-鿿＀-￯]/.test(ch) ? 2 : 1;
  return n;
}

function columnWeights(table: ProseNode): number[] | null {
  const rows: ProseNode[] = [];
  table.forEach((row) => rows.push(row));
  if (!rows.length) return null;

  const colCount = rows[0].childCount;
  if (!colCount) return null;

  const perColumn: number[][] = Array.from({ length: colCount }, () => []);
  const headerLen: number[] = Array.from({ length: colCount }, () => 0);
  let userResized = false;
  rows.forEach((row, rowIndex) => {
    let col = 0;
    row.forEach((cell) => {
      if (cell.attrs.colwidth) userResized = true;
      if (col < colCount) {
        // 表头只作为该列宽度的下限，不参与内容量统计（表头往往比数据短或长得多）
        if (rowIndex === 0 && rows.length > 1) headerLen[col] = cellTextLength(cell);
        else perColumn[col].push(cellTextLength(cell));
      }
      col += cell.attrs.colspan ?? 1;
    });
  });
  if (userResized) return null;

  return perColumn.map((lengths, i) => {
    const sorted = [...lengths].sort((a, b) => a - b);
    // 取 75 分位：既反映长内容列，又不被单个极端值主导
    const q = sorted.length ? sorted[Math.min(sorted.length - 1, Math.floor(sorted.length * 0.75))] : 0;
    const base = Math.max(q, Math.min(headerLen[i], 12));
    return Math.min(MAX_WEIGHT, Math.max(MIN_WEIGHT, base));
  });
}

function applyWidths(view: EditorView) {
  const seen = new Set<HTMLTableElement>();
  view.state.doc.descendants((node, pos) => {
    if (node.type.name !== "table") return true;
    const dom = view.nodeDOM(pos) as HTMLElement | null;
    // Crepe 的表格组件里还有一个拖拽预览用的 table，要找承载实际内容（contentDOM）的那个
    const table =
      dom instanceof HTMLTableElement
        ? dom
        : (dom?.querySelector("tbody.content-dom, tbody[data-content-dom]")?.closest("table") ??
          dom?.querySelector(".table-wrapper table") ??
          dom?.querySelector("table") ??
          null);
    if (!table) return false;
    seen.add(table);

    const weights = columnWeights(node);
    if (!weights) {
      table.removeAttribute("data-auto-cols");
      table.querySelector("colgroup[data-auto]")?.remove();
      return false;
    }
    // Crepe 的表格组件不渲染 colgroup（prosemirror-tables 的 TableView 才有），缺失时自建
    let colgroup = table.querySelector<HTMLElement>(":scope > colgroup");
    if (!colgroup) {
      colgroup = document.createElement("colgroup");
      colgroup.dataset.auto = "";
      colgroup.contentEditable = "false";
      table.insertBefore(colgroup, table.firstChild);
    }
    while (colgroup.children.length < weights.length) colgroup.appendChild(document.createElement("col"));
    while (colgroup.children.length > weights.length) colgroup.lastElementChild?.remove();

    const total = weights.reduce((a, b) => a + b, 0);
    (Array.from(colgroup.children) as HTMLElement[]).forEach((col, i) => {
      const pct = ((weights[i] / total) * 100).toFixed(2) + "%";
      if (col.style.width !== pct) col.style.width = pct;
    });
    // prosemirror-tables 会按"列数 × 默认最小宽"写 min-width，把表格撑出正文，这里清掉
    table.style.minWidth = "";
    table.setAttribute("data-auto-cols", "");
    return false;
  });
}

const tableLayoutPlugin = $prose(
  () =>
    new Plugin({
      key: new PluginKey("MDEDIT_TABLE_LAYOUT"),
      view: (view) => {
        let frame = 0;
        const schedule = () => {
          cancelAnimationFrame(frame);
          frame = requestAnimationFrame(() => applyWidths(view));
        };
        schedule();
        return {
          update: (v, prev) => {
            if (!v.state.doc.eq(prev.doc)) schedule();
          },
          destroy: () => cancelAnimationFrame(frame),
        };
      },
    }),
);

export const tableLayoutFeature: EditorFeature = {
  id: "table-layout",
  enabledByDefault: true,
  setupMilkdown(editor) {
    editor.use(tableLayoutPlugin);
  },
};
