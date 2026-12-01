import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { createHeadlessEditor } from "@/editor/milkdown/headless";

/**
 * 真实文档冒烟测试：tests/samples/*.md 只要求能被编辑器加载并产出非空 Markdown，
 * 不要求逐字节往返（这些文档包含表格列数不齐等宽松写法）。
 */
const dir = join(__dirname, "samples");
const samples = readdirSync(dir).filter((f) => f.endsWith(".md")).sort();

describe("real-world documents load", () => {
  for (const name of samples) {
    it(name, async () => {
      // Git 在 Windows 上可能以 CRLF 检出；编辑器内部一律按 LF 处理
      const md = readFileSync(join(dir, name), "utf8").replace(/\r\n/g, "\n");
      const editor = await createHeadlessEditor(md);
      try {
        const out = editor.getMarkdown();
        expect(out.length).toBeGreaterThan(md.length * 0.9);
      } finally {
        await editor.destroy();
      }
    }, 30000);
  }
});
