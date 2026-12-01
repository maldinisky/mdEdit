import { describe, expect, it } from "vitest";
import { createHeadlessEditor } from "@/editor/milkdown/headless";
import { searchActions } from "@/editor/features/search";

describe("wysiwyg search & replace", () => {
  it("counts matches and replaces all", async () => {
    const editor = await createHeadlessEditor("# 标题\n\n苹果、香蕉、苹果派。\n\n还有苹果汁。\n");
    try {
      const actions = searchActions(editor.editor.ctx);
      expect(actions.setQuery({ search: "苹果" })).toBe(true);
      expect(actions.count()).toBe(3);

      actions.setQuery({ search: "苹果", replace: "橙子" });
      actions.replaceAll();
      expect(editor.getMarkdown()).toContain("橙子、香蕉、橙子派。");
      expect(editor.getMarkdown()).toContain("还有橙子汁。");
      expect(actions.count()).toBe(0);
    } finally {
      await editor.destroy();
    }
  });

  it("supports case sensitivity and regexp", async () => {
    const editor = await createHeadlessEditor("Foo foo FOO bar1 bar22\n");
    try {
      const actions = searchActions(editor.editor.ctx);
      actions.setQuery({ search: "foo" });
      expect(actions.count()).toBe(3);
      actions.setQuery({ search: "foo", caseSensitive: true });
      expect(actions.count()).toBe(1);
      actions.setQuery({ search: "bar\\d+", regexp: true });
      expect(actions.count()).toBe(2);
      expect(actions.setQuery({ search: "(", regexp: true })).toBe(false);
    } finally {
      await editor.destroy();
    }
  });
});
