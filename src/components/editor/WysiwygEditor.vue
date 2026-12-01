<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref, shallowRef, watch } from "vue";
import SearchPanel from "./SearchPanel.vue";
import "@milkdown/crepe/theme/common/style.css";
import "katex/dist/katex.min.css";
import "@/editor/milkdown/theme.css";
import { createWysiwygEditor, type WysiwygHandle } from "@/editor/milkdown/createEditor";
import { registerEditor } from "@/services/editorBus";
import { useDocumentsStore } from "@/stores/documents";
import { useSettingsStore } from "@/stores/settings";
import { useUiStore } from "@/stores/ui";
import { t } from "@/i18n";

const props = defineProps<{ docId: string; active: boolean }>();

const docs = useDocumentsStore();
const settings = useSettingsStore();
const ui = useUiStore();
const host = ref<HTMLElement | null>(null);
const loading = ref(true);
const searchOpen = ref(false);
const searchReplace = ref(false);
const searchActions = shallowRef<WysiwygHandle["search"] | null>(null);
const searchPanel = ref<InstanceType<typeof SearchPanel> | null>(null);

let editor: WysiwygHandle | null = null;
let unregister: (() => void) | null = null;
/** 编辑器最近一次产出的 Markdown，用于区分"自己的更新"与"外部更新" */
let lastEmitted = "";
/**
 * 载入文本经编辑器序列化后的基线。Milkdown 的序列化风格（列表符号、强调符号等）
 * 可能与原文不同，若用户撤销回到基线，应视为"未修改"并写回原文，避免无谓的格式漂移。
 */
let baseline = "";
let baselineSource = "";
let ready = false;
let syncTimer: number | null = null;

function emit(markdown: string) {
  lastEmitted = markdown;
  if (syncTimer) window.clearTimeout(syncTimer);
  syncTimer = window.setTimeout(() => {
    const next = markdown === baseline ? baselineSource : markdown;
    docs.updateMarkdown(props.docId, next);
  }, 250);
}

onMounted(async () => {
  const doc = docs.get(props.docId);
  if (!doc || !host.value) return;

  try {
    editor = await createWysiwygEditor({
      root: host.value,
      markdown: doc.markdown,
      env: {
        getDocPath: () => docs.get(props.docId)?.filePath ?? null,
        isDark: () => settings.resolvedTheme === "dark",
      },
      onMarkdownChange: (md) => {
        // 创建期间 trailing 等插件会触发与原文等价的更新，不计为用户修改
        if (!ready || md === lastEmitted) return;
        emit(md);
      },
    });
    baseline = lastEmitted = editor.getMarkdown();
    baselineSource = doc.markdown;
    ready = true;
  } catch (err) {
    console.error("[wysiwyg-init]", err);
    ui.toast(t("editor.initFailed", { error: String(err) }), "error", 6000);
    docs.setMode(props.docId, "source");
    return;
  } finally {
    loading.value = false;
  }

  unregister = registerEditor(props.docId, (cmd) => {
    if (!editor) return;
    switch (cmd.type) {
      case "focus":
        editor.focus();
        break;
      case "gotoLine":
        if (cmd.headingIndex !== undefined) editor.gotoHeading(cmd.headingIndex);
        break;
      case "find":
      case "replace":
        searchActions.value = editor.search;
        searchReplace.value = cmd.type === "replace";
        searchOpen.value = true;
        searchPanel.value?.focus();
        break;
    }
  });

  if (props.active) editor.focus();
});

watch(
  () => settings.resolvedTheme,
  (t) => editor?.setDark(t === "dark"),
);

// 文本被编辑器之外的来源修改（重新加载等）时同步进来
watch(
  () => docs.get(props.docId)?.markdown,
  (text) => {
    if (text === undefined || !editor) return;
    if (text === lastEmitted || (text === baselineSource && lastEmitted === baseline)) return;
    editor.setMarkdown(text);
    baseline = lastEmitted = editor.getMarkdown();
    baselineSource = text;
  },
);

watch(
  () => props.active,
  (active) => {
    if (active) requestAnimationFrame(() => editor?.focus());
  },
);

onBeforeUnmount(() => {
  if (syncTimer) {
    window.clearTimeout(syncTimer);
    // 卸载前把尚未落库的改动立刻写回
    docs.updateMarkdown(props.docId, lastEmitted === baseline ? baselineSource : lastEmitted);
  }
  unregister?.();
  void editor?.destroy();
  editor = null;
});
</script>

<template>
  <div class="wysiwyg-editor relative h-full w-full" :style="{ '--content-font-size': settings.editorFontSize + 2 + 'px' }">
    <div ref="host" class="h-full w-full" />
    <div v-if="loading" class="absolute inset-0 flex items-center justify-center text-xs text-fg-faint">{{ t("editor.loading") }}</div>
    <SearchPanel
      v-if="searchOpen && searchActions"
      ref="searchPanel"
      :actions="searchActions"
      :show-replace="searchReplace"
      @close="searchOpen = false"
    />
  </div>
</template>
