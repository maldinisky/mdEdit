import emojilib from "emojilib";

export interface EmojiEntry {
  emoji: string;
  name: string;
  keywords: string[];
}

const GITHUB_ALIASES: Record<string, string> = {
  smile: "😄",
  smiley: "😃",
  grinning: "😀",
  laughing: "😆",
  joy: "😂",
  wink: "😉",
  blush: "😊",
  heart_eyes: "😍",
  sunglasses: "😎",
  thinking: "🤔",
  thumbsup: "👍",
  "+1": "👍",
  thumbsdown: "👎",
  "-1": "👎",
  clap: "👏",
  pray: "🙏",
  muscle: "💪",
  heart: "❤️",
  broken_heart: "💔",
  star: "⭐",
  sparkles: "✨",
  fire: "🔥",
  rocket: "🚀",
  tada: "🎉",
  warning: "⚠️",
  white_check_mark: "✅",
  x: "❌",
  question: "❓",
  exclamation: "❗",
  bulb: "💡",
  memo: "📝",
  book: "📖",
  bug: "🐛",
  construction: "🚧",
  hourglass: "⌛",
  zap: "⚡",
  eyes: "👀",
  wave: "👋",
  ok_hand: "👌",
  point_right: "👉",
  100: "💯",
  coffee: "☕",
  computer: "💻",
  link: "🔗",
  lock: "🔒",
  key: "🔑",
  pushpin: "📌",
  calendar: "📅",
  chart_with_upwards_trend: "📈",
  package: "📦",
  gear: "⚙️",
  wrench: "🔧",
  hammer: "🔨",
  art: "🎨",
};

const entries: EmojiEntry[] = Object.entries(emojilib as Record<string, string[]>).map(([emoji, keywords]) => ({
  emoji,
  name: keywords[0] ?? "",
  keywords,
}));

const byShortcode = new Map<string, string>();
for (const [code, emoji] of Object.entries(GITHUB_ALIASES)) byShortcode.set(code, emoji);
for (const e of entries) if (!byShortcode.has(e.name)) byShortcode.set(e.name, e.emoji);
for (const e of entries) for (const k of e.keywords) if (!byShortcode.has(k)) byShortcode.set(k, e.emoji);

export function lookupEmoji(shortcode: string): string | undefined {
  return byShortcode.get(shortcode.toLowerCase());
}

export function searchEmoji(query: string, limit = 8): Array<{ emoji: string; name: string }> {
  const q = query.toLowerCase();
  if (!q) return [];
  const seen = new Set<string>();
  const prefix: Array<{ emoji: string; name: string }> = [];
  const partial: Array<{ emoji: string; name: string }> = [];

  for (const [code, emoji] of byShortcode) {
    if (seen.has(emoji)) continue;
    if (code.startsWith(q)) {
      prefix.push({ emoji, name: code });
      seen.add(emoji);
    }
  }
  if (prefix.length < limit) {
    for (const [code, emoji] of byShortcode) {
      if (seen.has(emoji)) continue;
      if (code.includes(q)) {
        partial.push({ emoji, name: code });
        seen.add(emoji);
      }
      if (prefix.length + partial.length >= limit) break;
    }
  }
  return [...prefix, ...partial].slice(0, limit);
}
