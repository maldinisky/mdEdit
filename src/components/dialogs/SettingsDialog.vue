<script setup lang="ts">
import { Icon } from "@iconify/vue";
import { computed } from "vue";
import { useSettingsStore, type ThemeMode, type EditorMode } from "@/stores/settings";
import { useUiStore } from "@/stores/ui";
import { LOCALES, t, type MessageKey } from "@/i18n";

const settings = useSettingsStore();
const ui = useUiStore();

const themes: Array<{ value: ThemeMode; label: MessageKey; icon: string }> = [
  { value: "light", label: "settings.themeLight", icon: "lucide:sun" },
  { value: "dark", label: "settings.themeDark", icon: "lucide:moon" },
  { value: "system", label: "settings.themeSystem", icon: "lucide:monitor" },
];
const modes: Array<{ value: EditorMode; label: MessageKey }> = [
  { value: "wysiwyg", label: "status.modeWysiwyg" },
  { value: "source", label: "status.modeSource" },
];
const autoSaveOptions = computed(() => [
  { value: 0, label: t("settings.autoSaveOff") },
  { value: 5, label: t("settings.seconds", { n: 5 }) },
  { value: 30, label: t("settings.seconds", { n: 30 }) },
  { value: 120, label: t("settings.minutes", { n: 2 }) },
]);

function close() {
  ui.settingsOpen = false;
}
function onKeydown(e: KeyboardEvent) {
  if (e.key === "Escape") {
    e.stopPropagation();
    close();
  }
}
</script>

<template>
  <Teleport to="body">
    <Transition name="fade">
      <div v-if="ui.settingsOpen" class="fixed inset-0 z-50 flex items-center justify-center bg-black/30" @mousedown.self="close" @keydown="onKeydown">
        <div class="w-130 max-w-[92vw] rounded-lg border border-border bg-bg-elevated shadow-(--shadow)" role="dialog" aria-modal="true">
          <div class="flex items-center justify-between border-b border-border px-5 py-3">
            <div class="text-sm font-semibold">{{ t("settings.title") }}</div>
            <button class="icon-btn" :title="t('settings.close')" @click="close"><Icon icon="lucide:x" class="h-4 w-4" /></button>
          </div>

          <div class="max-h-[70vh] space-y-5 overflow-y-auto px-5 py-4 text-xs">
            <section>
              <div class="section-title">{{ t("settings.appearance") }}</div>
              <div class="row">
                <span class="row-label">{{ t("settings.theme") }}</span>
                <div class="segment">
                  <button v-for="th in themes" :key="th.value" class="segment-item" :class="{ on: settings.theme === th.value }" @click="settings.setTheme(th.value)">
                    <Icon :icon="th.icon" class="h-3.5 w-3.5" /> {{ t(th.label) }}
                  </button>
                </div>
              </div>
              <div class="row">
                <span class="row-label">{{ t("settings.language") }}</span>
                <div class="segment">
                  <button v-for="l in LOCALES" :key="l.value" class="segment-item" :class="{ on: settings.language === l.value }" @click="settings.language = l.value">{{ l.label }}</button>
                </div>
              </div>
              <div class="row">
                <span class="row-label">{{ t("settings.fontSize") }}</span>
                <div class="flex items-center gap-2">
                  <input v-model.number="settings.editorFontSize" type="range" min="11" max="22" step="1" class="w-40" />
                  <span class="w-10 font-mono text-fg-muted">{{ settings.editorFontSize }}px</span>
                </div>
              </div>
              <div class="row">
                <span class="row-label">{{ t("settings.showSidebar") }}</span>
                <label class="switch"><input v-model="settings.sidebarVisible" type="checkbox" /><span /></label>
              </div>
            </section>

            <section>
              <div class="section-title">{{ t("settings.editing") }}</div>
              <div class="row">
                <span class="row-label">{{ t("settings.defaultMode") }}</span>
                <div class="segment">
                  <button v-for="m in modes" :key="m.value" class="segment-item" :class="{ on: settings.defaultMode === m.value }" @click="settings.defaultMode = m.value">{{ t(m.label) }}</button>
                </div>
              </div>
              <div class="row">
                <span class="row-label">{{ t("settings.wordWrap") }}</span>
                <label class="switch"><input v-model="settings.wordWrap" type="checkbox" /><span /></label>
              </div>
              <div class="row">
                <span class="row-label">
                  {{ t("settings.largeFile") }}
                  <span class="block text-fg-faint">{{ t("settings.largeFileHint") }}</span>
                </span>
                <div class="flex items-center gap-2">
                  <input v-model.number="settings.largeFileLines" type="number" min="500" step="500" class="field w-24" />
                  <span class="text-fg-muted">{{ t("settings.lines") }}</span>
                </div>
              </div>
            </section>

            <section>
              <div class="section-title">{{ t("settings.files") }}</div>
              <div class="row">
                <span class="row-label">
                  {{ t("settings.autoSave") }}
                  <span class="block text-fg-faint">{{ t("settings.autoSaveHint") }}</span>
                </span>
                <div class="segment">
                  <button v-for="o in autoSaveOptions" :key="o.value" class="segment-item" :class="{ on: settings.autoSaveSeconds === o.value }" @click="settings.autoSaveSeconds = o.value">{{ o.label }}</button>
                </div>
              </div>
              <div class="row">
                <span class="row-label">{{ t("settings.restoreSession") }}</span>
                <label class="switch"><input v-model="settings.restoreSession" type="checkbox" /><span /></label>
              </div>
              <div class="row">
                <span class="row-label">{{ t("settings.recentFiles") }}</span>
                <button class="btn h-6 px-2 text-[11px]" :disabled="!settings.recentFiles.length" @click="settings.recentFiles = []">{{ t("settings.clearRecent") }}</button>
              </div>
            </section>
          </div>

          <div class="border-t border-border px-5 py-2 text-[11px] text-fg-faint">{{ t("settings.autoSaved") }}</div>
        </div>
      </div>
    </Transition>
  </Teleport>
</template>

<style scoped>
.fade-enter-active,
.fade-leave-active {
  transition: opacity 0.12s ease;
}
.fade-enter-from,
.fade-leave-to {
  opacity: 0;
}
.section-title {
  font-size: 11px;
  font-weight: 600;
  letter-spacing: 0.04em;
  text-transform: uppercase;
  color: var(--fg-muted);
  margin-bottom: 6px;
}
.row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 16px;
  padding: 7px 0;
  border-bottom: 1px solid var(--border);
}
section .row:last-child {
  border-bottom: 0;
}
.row-label {
  min-width: 0;
  color: var(--fg);
  line-height: 1.5;
}
.segment {
  display: inline-flex;
  flex: none;
  padding: 2px;
  border-radius: 6px;
  background: var(--bg-subtle);
  border: 1px solid var(--border);
}
.segment-item {
  display: inline-flex;
  white-space: nowrap;
  align-items: center;
  gap: 4px;
  padding: 3px 9px;
  border-radius: 4px;
  color: var(--fg-muted);
}
.segment-item:hover {
  color: var(--fg);
}
.segment-item.on {
  background: var(--bg-elevated);
  color: var(--fg);
  box-shadow: 0 1px 2px rgba(0, 0, 0, 0.12);
}
.field {
  height: 24px;
  padding: 0 8px;
  border-radius: 4px;
  border: 1px solid var(--border);
  background: var(--bg);
  color: var(--fg);
  font: inherit;
  outline: none;
}
.field:focus {
  border-color: var(--accent);
}
.switch {
  position: relative;
  display: inline-block;
  width: 34px;
  height: 18px;
}
.switch input {
  opacity: 0;
  width: 0;
  height: 0;
}
.switch span {
  position: absolute;
  inset: 0;
  border-radius: 9px;
  background: var(--border-strong);
  transition: background 0.15s;
  cursor: pointer;
}
.switch span::before {
  content: "";
  position: absolute;
  top: 2px;
  left: 2px;
  width: 14px;
  height: 14px;
  border-radius: 50%;
  background: #fff;
  transition: transform 0.15s;
}
.switch input:checked + span {
  background: var(--accent);
}
.switch input:checked + span::before {
  transform: translateX(16px);
}
button:disabled {
  opacity: 0.4;
  cursor: default;
}
</style>
