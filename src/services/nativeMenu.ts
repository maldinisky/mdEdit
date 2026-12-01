import { invoke, isTauri } from "@tauri-apps/api/core";
import type { Locale } from "@/i18n";

/** 让 Rust 侧按指定语言重建原生菜单（同时刷新语言子菜单的勾选状态） */
export function syncMenuLanguage(lang: Locale) {
  if (!isTauri()) return;
  void invoke("set_menu_language", { lang }).catch((err) => console.error("[menu-language]", err));
}
