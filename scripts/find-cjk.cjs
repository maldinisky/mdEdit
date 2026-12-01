// 列出前端源码中仍含中文的代码行（注释除外），用于检查是否有遗漏未国际化的文案。
// 用法：node scripts/find-cjk.cjs
const fs = require("fs");
const path = require("path");

const CJK = /[一-鿿]/;
const SKIP = [/i18n[\\/]/, /features[\\/]emoji[\\/]data\.ts$/];
const out = [];

(function walk(dir) {
  for (const name of fs.readdirSync(dir)) {
    const p = path.join(dir, name);
    if (fs.statSync(p).isDirectory()) {
      walk(p);
      continue;
    }
    if (!/\.(ts|vue)$/.test(name) || SKIP.some((re) => re.test(p))) continue;
    let inBlock = false;
    fs.readFileSync(p, "utf8")
      .split("\n")
      .forEach((line, i) => {
        const t = line.trim();
        if (inBlock) {
          if (t.includes("*/") || t.includes("-->")) inBlock = false;
          return;
        }
        if (/^(\/\*|<!--)/.test(t) && !/(\*\/|-->)\s*$/.test(t)) {
          inBlock = true;
          return;
        }
        if (/^(\/\/|\*|\/\*|<!--)/.test(t)) return;
        const code = line.replace(/\/\/[^"'`]*$/, "").replace(/\/\*.*?\*\//g, "");
        if (CJK.test(code)) out.push(`${p.split(path.sep).join("/")}:${i + 1}: ${t.slice(0, 160)}`);
      });
  }
})("src");

console.log(out.join("\n"));
console.log(`\n${out.length} line(s)`);
