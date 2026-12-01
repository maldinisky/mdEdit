import { ref } from "vue";
import zh from "./zh";
import en from "./en";

export type Locale = "zh" | "en";
export type MessageKey = keyof typeof zh;

export const LOCALES: Array<{ value: Locale; label: string }> = [
  { value: "zh", label: "简体中文" },
  { value: "en", label: "English" },
];

const messages: Record<Locale, Record<MessageKey, string>> = { zh, en };

export function detectSystemLocale(): Locale {
  const lang = typeof navigator === "undefined" ? "" : navigator.language;
  return lang.toLowerCase().startsWith("zh") ? "zh" : "en";
}

/** 当前界面语言。组件模板里调用 t() 会读取它，因此切换后自动重渲染。 */
export const locale = ref<Locale>(detectSystemLocale());

export function setLocale(next: Locale) {
  locale.value = next;
  if (typeof document !== "undefined") document.documentElement.lang = next === "zh" ? "zh-CN" : "en";
}

/** 取当前语言的文案，`{name}` 形式的占位符用 params 替换 */
export function t(key: MessageKey, params?: Record<string, string | number>): string {
  const template = messages[locale.value][key] ?? messages.zh[key] ?? key;
  if (!params) return template;
  return template.replace(/\{(\w+)\}/g, (match, name: string) => (name in params ? String(params[name]) : match));
}

export { messages };
