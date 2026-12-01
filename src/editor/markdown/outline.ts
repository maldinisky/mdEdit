export interface OutlineItem {
  level: number;
  text: string;
  /** 1-based 行号 */
  line: number;
}

/**
 * 从 Markdown 文本提取标题大纲（ATX 与 Setext 两种写法），跳过围栏代码块。
 * 阶段二接入 ProseMirror 后，所见即所得模式可直接从文档模型取标题节点。
 */
export function extractOutline(markdown: string): OutlineItem[] {
  const lines = markdown.split("\n");
  const items: OutlineItem[] = [];
  let fence: string | null = null;

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    const fenceMatch = /^\s{0,3}(`{3,}|~{3,})/.exec(line);
    if (fenceMatch) {
      const marker = fenceMatch[1];
      if (!fence) fence = marker;
      else if (marker[0] === fence[0] && marker.length >= fence.length) fence = null;
      continue;
    }
    if (fence) continue;

    const atx = /^\s{0,3}(#{1,6})\s+(.*?)\s*(?:#+\s*)?$/.exec(line);
    if (atx) {
      items.push({ level: atx[1].length, text: stripInline(atx[2]), line: i + 1 });
      continue;
    }
    const next = lines[i + 1];
    if (next && line.trim() && /^\s{0,3}(=+|-+)\s*$/.test(next) && !/^\s{0,3}[-*+]\s/.test(line)) {
      items.push({ level: next.trim()[0] === "=" ? 1 : 2, text: stripInline(line.trim()), line: i + 1 });
      i++;
    }
  }
  return items;
}

const NAMED_ENTITIES: Record<string, string> = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", nbsp: " " };

function decodeEntities(text: string) {
  return text.replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (m, body: string) => {
    if (body[0] === "#") {
      const code = body[1].toLowerCase() === "x" ? parseInt(body.slice(2), 16) : parseInt(body.slice(1), 10);
      return Number.isFinite(code) ? String.fromCodePoint(code) : m;
    }
    return NAMED_ENTITIES[body.toLowerCase()] ?? m;
  });
}

function stripInline(text: string) {
  return decodeEntities(
    text
      .replace(/!\[([^\]]*)\]\([^)]*\)/g, "$1")
      .replace(/\[([^\]]*)\]\([^)]*\)/g, "$1")
      .replace(/<[^>]+>/g, "")
      .replace(/[`*_~]/g, ""),
  ).trim();
}

export function countWords(markdown: string) {
  const text = markdown.replace(/```[\s\S]*?```/g, " ");
  const cjk = (text.match(/[一-鿿㐀-䶿぀-ヿ가-힯]/g) ?? []).length;
  const latin = (text.replace(/[一-鿿㐀-䶿぀-ヿ가-힯]/g, " ").match(/[A-Za-z0-9_'’-]+/g) ?? [])
    .length;
  return { words: cjk + latin, chars: markdown.replace(/\s/g, "").length };
}
