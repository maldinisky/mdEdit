import { defineStore } from "pinia";
import { computed, ref, watch } from "vue";
import { persist } from "@/services/persist";
import { detectSystemLocale, setLocale, type Locale } from "@/i18n";

export type ThemeMode = "light" | "dark" | "system";
export type EditorMode = "wysiwyg" | "source";

interface SettingsState {
  theme: ThemeMode;
  sidebarVisible: boolean;
  defaultMode: EditorMode;
  editorFontSize: number;
  wordWrap: boolean;
  recentFiles: string[];
  restoreSession: boolean;
  /** 超过此行数的文件默认以源码模式打开（所见即所得渲染大文档较慢） */
  largeFileLines: number;
  /** 自动保存已有路径的脏文档，0 表示关闭，单位秒 */
  autoSaveSeconds: number;
  /** 界面语言；首次启动跟随系统 */
  language: Locale;
}

const DEFAULTS: SettingsState = {
  theme: "system",
  sidebarVisible: true,
  defaultMode: "wysiwyg",
  editorFontSize: 14,
  wordWrap: true,
  recentFiles: [],
  restoreSession: true,
  largeFileLines: 5000,
  autoSaveSeconds: 0,
  language: detectSystemLocale(),
};

const MAX_RECENT = 15;

export const useSettingsStore = defineStore("settings", () => {
  const theme = ref<ThemeMode>(DEFAULTS.theme);
  const sidebarVisible = ref(DEFAULTS.sidebarVisible);
  const defaultMode = ref<EditorMode>(DEFAULTS.defaultMode);
  const editorFontSize = ref(DEFAULTS.editorFontSize);
  const wordWrap = ref(DEFAULTS.wordWrap);
  const recentFiles = ref<string[]>([]);
  const restoreSession = ref(DEFAULTS.restoreSession);
  const largeFileLines = ref(DEFAULTS.largeFileLines);
  const autoSaveSeconds = ref(DEFAULTS.autoSaveSeconds);
  const language = ref<Locale>(DEFAULTS.language);
  const loaded = ref(false);

  const systemDark = ref(window.matchMedia("(prefers-color-scheme: dark)").matches);
  window
    .matchMedia("(prefers-color-scheme: dark)")
    .addEventListener("change", (e) => (systemDark.value = e.matches));

  const resolvedTheme = computed<"light" | "dark">(() =>
    theme.value === "system" ? (systemDark.value ? "dark" : "light") : theme.value,
  );

  watch(
    resolvedTheme,
    (t) => {
      document.documentElement.dataset.theme = t;
    },
    { immediate: true },
  );

  watch(language, (l) => setLocale(l), { immediate: true });

  async function load() {
    const p = await persist();
    const saved = await p.get<Partial<SettingsState>>("settings");
    if (saved) {
      theme.value = saved.theme ?? DEFAULTS.theme;
      sidebarVisible.value = saved.sidebarVisible ?? DEFAULTS.sidebarVisible;
      defaultMode.value = saved.defaultMode ?? DEFAULTS.defaultMode;
      editorFontSize.value = saved.editorFontSize ?? DEFAULTS.editorFontSize;
      wordWrap.value = saved.wordWrap ?? DEFAULTS.wordWrap;
      recentFiles.value = saved.recentFiles ?? [];
      restoreSession.value = saved.restoreSession ?? DEFAULTS.restoreSession;
      largeFileLines.value = saved.largeFileLines ?? DEFAULTS.largeFileLines;
      autoSaveSeconds.value = saved.autoSaveSeconds ?? DEFAULTS.autoSaveSeconds;
      language.value = saved.language === "zh" || saved.language === "en" ? saved.language : DEFAULTS.language;
    }
    loaded.value = true;

    watch(
      [theme, sidebarVisible, defaultMode, editorFontSize, wordWrap, recentFiles, restoreSession, largeFileLines, autoSaveSeconds, language],
      async () => {
        const p = await persist();
        await p.set<SettingsState>("settings", {
          theme: theme.value,
          sidebarVisible: sidebarVisible.value,
          defaultMode: defaultMode.value,
          editorFontSize: editorFontSize.value,
          wordWrap: wordWrap.value,
          recentFiles: recentFiles.value,
          restoreSession: restoreSession.value,
          largeFileLines: largeFileLines.value,
          autoSaveSeconds: autoSaveSeconds.value,
          language: language.value,
        });
      },
      { deep: true },
    );
  }

  function setTheme(mode: ThemeMode) {
    theme.value = mode;
  }

  function cycleTheme() {
    theme.value = resolvedTheme.value === "dark" ? "light" : "dark";
  }

  function toggleSidebar() {
    sidebarVisible.value = !sidebarVisible.value;
  }

  function addRecentFile(path: string) {
    recentFiles.value = [path, ...recentFiles.value.filter((p) => p !== path)].slice(0, MAX_RECENT);
  }

  function removeRecentFile(path: string) {
    recentFiles.value = recentFiles.value.filter((p) => p !== path);
  }

  return {
    theme,
    resolvedTheme,
    sidebarVisible,
    defaultMode,
    editorFontSize,
    wordWrap,
    recentFiles,
    restoreSession,
    largeFileLines,
    autoSaveSeconds,
    language,
    loaded,
    load,
    setTheme,
    cycleTheme,
    toggleSidebar,
    addRecentFile,
    removeRecentFile,
  };
});
