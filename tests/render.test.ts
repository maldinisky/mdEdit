import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { renderMarkdownToHtml } from "@/editor/markdown/render";

describe("renderMarkdownToHtml", () => {
  it("renders the full sample document", async () => {
    const md = readFileSync(join(__dirname, "..", "docs", "sample.md"), "utf8");
    const html = await renderMarkdownToHtml(md, { resolveImage: (s) => `resolved:${s}` });

    expect(html).toContain('<h1 id="mdedit-功能示例">mdEdit 功能示例</h1>');
    expect(html).toContain("<strong>加粗</strong>");
    expect(html).toContain("<del>删除线</del>");
    expect(html).toContain('<input type="checkbox" checked disabled>');
    expect(html).toContain("<table>");
    expect(html).toContain('class="katex"');
    expect(html).toContain('class="shiki');
    expect(html).toContain('src="resolved:assets/logo.png"');
    expect(html).toContain('href="https://vuejs.org"');
    expect(html).toContain("footnote");
  });

  it("expands [TOC] into a heading list with anchors", async () => {
    const html = await renderMarkdownToHtml("# A\n\n[TOC]\n\n## B\n\n### C\n\n## B\n");
    expect(html).toContain('<nav class="toc"');
    expect(html).toContain('<a href="#a">A</a>');
    expect(html).toContain('<a href="#b">B</a>');
    expect(html).toContain('<a href="#b-1">B</a>');
    expect(html).toContain('<h2 id="b-1">B</h2>');
  });

  it("highlights code and falls back for unknown languages", async () => {
    const html = await renderMarkdownToHtml("```rust\nfn main() {}\n```\n\n```nosuchlang\nx\n```\n");
    expect((html.match(/class="shiki/g) ?? []).length).toBe(2);
    expect(html).toContain("main");
  });
});
