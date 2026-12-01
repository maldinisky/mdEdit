<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref, watch } from "vue";
import { openSearchPanel } from "@codemirror/search";
import { createSourceEditor, type SourceEditorHandle } from "@/editor/codemirror/setup";
import { registerEditor } from "@/services/editorBus";
import { useDocumentsStore } from "@/stores/documents";
import { useSettingsStore } from "@/stores/settings";

const props = defineProps<{ docId: string; active: boolean }>();

const docs = useDocumentsStore();
const settings = useSettingsStore();
const host = ref<HTMLElement | null>(null);
let editor: SourceEditorHandle | null = null;
let unregister: (() => void) | null = null;

onMounted(() => {
  const doc = docs.get(props.docId);
  if (!doc || !host.value) return;

  editor = createSourceEditor(host.value, {
    doc: doc.markdown,
    dark: settings.resolvedTheme === "dark",
    wordWrap: settings.wordWrap,
    cursor: doc.cursor,
    onChange: (text) => docs.updateMarkdown(props.docId, text),
    onViewState: ({ cursor }) => docs.updateViewState(props.docId, { cursor }),
  });

  unregister = registerEditor(props.docId, (cmd) => {
    if (!editor) return;
    switch (cmd.type) {
      case "focus":
        editor.view.focus();
        break;
      case "find":
      case "replace":
        openSearchPanel(editor.view);
        break;
      case "gotoLine":
        editor.gotoLine(cmd.line);
        break;
    }
  });

  if (props.active) editor.view.focus();
});

watch(
  () => settings.resolvedTheme,
  (t) => editor?.setDark(t === "dark"),
);
watch(
  () => settings.wordWrap,
  (on) => editor?.setWordWrap(on),
);
// 文本被编辑器之外的来源修改（重新加载、模式切换等）时同步进来
watch(
  () => docs.get(props.docId)?.markdown,
  (text) => {
    if (text !== undefined) editor?.setText(text);
  },
);
watch(
  () => props.active,
  (active) => {
    if (active) requestAnimationFrame(() => editor?.view.focus());
  },
);

onBeforeUnmount(() => {
  unregister?.();
  editor?.destroy();
  editor = null;
});
</script>

<template>
  <div ref="host" class="source-editor h-full w-full" :style="{ '--editor-font-size': settings.editorFontSize + 'px' }" />
</template>

<style scoped>
.source-editor {
  user-select: text;
}
.source-editor :deep(.cm-editor) {
  height: 100%;
}
</style>
