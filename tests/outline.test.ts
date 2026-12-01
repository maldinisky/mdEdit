import { describe, expect, it } from "vitest";
import { extractOutline } from "@/editor/markdown/outline";

describe("extractOutline", () => {
  it("decodes entities and strips inline markup", () => {
    const md = "# &#x20;项目 **计划** `文档` <span>草案</span> &amp; 说明\n\n## 二级\n";
    const items = extractOutline(md);
    expect(items[0].text).toBe("项目 计划 文档 草案 & 说明");
    expect(items[1]).toMatchObject({ level: 2, text: "二级", line: 3 });
  });

  it("skips headings inside fenced code", () => {
    const md = "# A\n\n```md\n# not a heading\n```\n\n## B\n";
    expect(extractOutline(md).map((h) => h.text)).toEqual(["A", "B"]);
  });
});
