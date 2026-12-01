import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { roundTrip } from "@/editor/milkdown/headless";

/**
 * 往返保真回归测试：tests/fixtures/*.md 每个文件经 解析 → 序列化 后应与原文一致。
 * 新发现的保真问题先写成 fixture 再修。
 */
const dir = join(__dirname, "fixtures");
const fixtures = readdirSync(dir).filter((f) => f.endsWith(".md")).sort();

describe("markdown round-trip", () => {
  for (const name of fixtures) {
    it(name, async () => {
      const source = readFileSync(join(dir, name), "utf8").replace(/\r\n/g, "\n");
      const output = await roundTrip(source);
      expect(output).toBe(source.replace(/\n+$/, "") + "\n");
    });
  }
});
