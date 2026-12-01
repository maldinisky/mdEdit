<script setup lang="ts">
import { Icon } from "@iconify/vue";
import { computed } from "vue";
import { countWords } from "@/editor/markdown/outline";
import { useDocumentsStore } from "@/stores/documents";
import { useSettingsStore } from "@/stores/settings";
import { runAction } from "@/services/actions";
import { t } from "@/i18n";

const docs = useDocumentsStore();
const settings = useSettingsStore();

const doc = computed(() => docs.active);
const stats = computed(() => (doc.value ? countWords(doc.value.markdown) : null));
const position = computed(() => {
  if (!doc.value) return null;
  const before = doc.value.markdown.slice(0, doc.value.cursor);
  const line = (before.match(/\n/g)?.length ?? 0) + 1;
  const col = before.length - before.lastIndexOf("\n");
  return { line, col };
});

const themeIcon = computed(() =>
  settings.theme === "system" ? "lucide:monitor" : settings.resolvedTheme === "dark" ? "lucide:moon" : "lucide:sun",
);
const themeTitle = computed(() =>
  settings.theme === "system" ? t("status.themeSystem") : settings.resolvedTheme === "dark" ? t("status.themeDark") : t("status.themeLight"),
);
</script>

<template>
  <footer class="statusbar flex h-(--statusbar-h) shrink-0 items-center gap-1 border-t border-border bg-bg-subtle px-2 text-[11px] text-fg-muted">
    <template v-if="doc">
      <button
        class="status-item"
        :title="doc.mode === 'source' ? t('status.modeSourceTip') : t('status.modeWysiwygTip')"
        @click="runAction('view.toggleMode')"
      >
        <Icon :icon="doc.mode === 'source' ? 'lucide:code-2' : 'lucide:eye'" class="h-3 w-3" />
        {{ doc.mode === "source" ? t("status.modeSource") : t("status.modeWysiwyg") }}
      </button>
      <span class="status-item" v-if="position">{{ t("status.position", { line: position.line, col: position.col }) }}</span>
      <span class="status-item" v-if="stats">{{ t("status.stats", { words: stats.words, chars: stats.chars }) }}</span>
      <span class="status-item" :title="doc.eol === '\r\n' ? t('status.eolCrlf') : t('status.eolLf')">
        {{ doc.eol === "\r\n" ? "CRLF" : "LF" }}
      </span>
      <span class="status-item truncate" :title="doc.filePath ?? t('status.unsavedTip')">
        {{ doc.filePath ?? t("status.unsaved") }}
      </span>
    </template>
    <span class="flex-1" />
    <button v-if="!settings.sidebarVisible" class="status-item" :title="t('sidebar.show')" @click="settings.toggleSidebar()">
      <Icon icon="lucide:panel-left-open" class="h-3 w-3" />
    </button>
    <button class="status-item" :title="themeTitle" @click="settings.cycleTheme()">
      <Icon :icon="themeIcon" class="h-3 w-3" />
    </button>
  </footer>
</template>

<style scoped>
.status-item {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  padding: 0 6px;
  height: 18px;
  border-radius: 3px;
  white-space: nowrap;
}
button.status-item:hover {
  background: var(--bg-hover);
  color: var(--fg);
}
</style>
