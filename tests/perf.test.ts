import { describe, expect, it } from "vitest";
import { createHeadlessEditor } from "@/editor/milkdown/headless";

/** 生成约 lines 行的混合内容文档 */
function bigDocument(lines: number) {
  const out: string[] = [];
  let i = 0;
  while (out.length < lines) {
    i++;
    out.push(`## 第 ${i} 节`, "");
    out.push(`这是第 ${i} 节的正文，包含 **加粗**、*斜体* 和 [链接](https://example.com/${i})。`, "");
    out.push(`- 要点一 ${i}`, `- 要点二 ${i}`, `  - 子要点 ${i}`, "");
    if (i % 5 === 0) out.push("```js", `console.log(${i});`, "```", "");
    if (i % 7 === 0) out.push("| 列 | 值 |", "| - | - |", `| a | ${i} |`, "");
    if (i % 11 === 0) out.push(`公式 $x_{${i}}^2$ 与`, "", "$$", `\\sum_{k=1}^{${i}} k`, "$$", "");
  }
  return out.join("\n") + "\n";
}

describe("large document performance (headless)", () => {
  it("parses and serializes a ~10k-line document within budget", async () => {
    const md = bigDocument(10_000);
    const t0 = performance.now();
    const editor = await createHeadlessEditor(md);
    const created = performance.now() - t0;
    try {
      const t1 = performance.now();
      const out = editor.getMarkdown();
      const serialized = performance.now() - t1;
      console.log(`[perf] lines=${md.split("\n").length} bytes=${md.length} create=${created.toFixed(0)}ms serialize=${serialized.toFixed(0)}ms`);
      expect(out.length).toBeGreaterThan(md.length * 0.9);
      // 无界面环境下的上限；真实 WebView 渲染会更慢，阈值见 settings.largeFileLines
      expect(created).toBeLessThan(15_000);
      expect(serialized).toBeLessThan(5_000);
    } finally {
      await editor.destroy();
    }
  }, 60_000);
});
