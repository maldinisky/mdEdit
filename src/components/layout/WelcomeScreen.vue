<script setup lang="ts">
import { Icon } from "@iconify/vue";
import { fileNameOf } from "@/stores/documents";
import { useSettingsStore } from "@/stores/settings";
import { newDocument, openFileDialog, openPath } from "@/services/file";
import { t } from "@/i18n";

const settings = useSettingsStore();
</script>

<template>
  <div class="flex h-full items-center justify-center">
    <div class="w-105 max-w-[90%]">
      <div class="mb-8 flex items-center gap-3">
        <div class="flex h-12 w-12 items-center justify-center rounded-xl bg-accent-soft text-accent">
          <Icon icon="lucide:file-pen-line" class="h-7 w-7" />
        </div>
        <div>
          <div class="text-xl font-semibold text-fg">mdEdit</div>
          <div class="text-xs text-fg-muted">{{ t("app.tagline") }}</div>
        </div>
      </div>

      <div class="mb-8 flex gap-2">
        <button class="btn btn-primary" @click="newDocument()">
          <Icon icon="lucide:plus" class="h-4 w-4" /> {{ t("welcome.newDoc") }}
          <span class="ml-1 text-[11px] opacity-70">Ctrl+N</span>
        </button>
        <button class="btn" @click="openFileDialog()">
          <Icon icon="lucide:folder-open" class="h-4 w-4" /> {{ t("welcome.openFile") }}
          <span class="ml-1 text-[11px] opacity-70">Ctrl+O</span>
        </button>
      </div>

      <div v-if="settings.recentFiles.length" class="text-xs">
        <div class="mb-2 font-semibold tracking-wide text-fg-muted uppercase">{{ t("welcome.recent") }}</div>
        <ul class="space-y-px">
          <li v-for="path in settings.recentFiles" :key="path" class="group flex items-center">
            <button
              class="flex min-w-0 flex-1 items-center gap-2 rounded px-2 py-1.5 text-left hover:bg-bg-hover"
              :title="path"
              @click="openPath(path)"
            >
              <Icon icon="lucide:file-text" class="h-3.5 w-3.5 shrink-0 text-fg-faint" />
              <span class="shrink-0 text-fg">{{ fileNameOf(path) }}</span>
              <span class="truncate text-fg-faint">{{ path }}</span>
            </button>
            <button
              class="icon-btn h-6 w-6 opacity-0 group-hover:opacity-100"
              :title="t('welcome.removeRecent')"
              @click="settings.removeRecentFile(path)"
            >
              <Icon icon="lucide:x" class="h-3 w-3" />
            </button>
          </li>
        </ul>
      </div>
      <div v-else class="text-xs text-fg-faint">{{ t("welcome.dropHint") }}</div>
    </div>
  </div>
</template>
