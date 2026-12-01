<script setup lang="ts">
import { Icon } from "@iconify/vue";
import { computed } from "vue";
import { extractOutline } from "@/editor/markdown/outline";
import { sendToEditor } from "@/services/editorBus";
import { useDocumentsStore } from "@/stores/documents";
import { useSettingsStore } from "@/stores/settings";
import { t } from "@/i18n";

const docs = useDocumentsStore();
const settings = useSettingsStore();

const outline = computed(() => (docs.active ? extractOutline(docs.active.markdown) : []));
const minLevel = computed(() => Math.min(6, ...outline.value.map((o) => o.level)));

function goto(line: number, headingIndex: number) {
  sendToEditor(docs.activeId, { type: "gotoLine", line, headingIndex });
}
</script>

<template>
  <aside class="sidebar flex w-(--sidebar-w) shrink-0 flex-col border-r border-border bg-bg-subtle">
    <div class="flex h-8 shrink-0 items-center justify-between px-3 text-[11px] font-semibold tracking-wide text-fg-muted uppercase">
      <span>{{ t("sidebar.outline") }}</span>
      <button class="icon-btn h-5 w-5" :title="t('sidebar.hide')" @click="settings.toggleSidebar()">
        <Icon icon="lucide:panel-left-close" class="h-3.5 w-3.5" />
      </button>
    </div>
    <div class="min-h-0 flex-1 overflow-y-auto px-2 pb-3">
      <div v-if="!docs.active" class="px-2 py-6 text-center text-xs text-fg-faint">{{ t("sidebar.noDoc") }}</div>
      <div v-else-if="outline.length === 0" class="px-2 py-6 text-center text-xs text-fg-faint">
        {{ t("sidebar.noHeadings") }}<br />{{ t("sidebar.hintBefore") }}<code class="font-mono"># </code>{{ t("sidebar.hintAfter") }}
      </div>
      <ul v-else class="space-y-px">
        <li v-for="(item, i) in outline" :key="i">
          <button
            class="outline-item block w-full truncate rounded px-2 py-1 text-left text-xs leading-5 text-fg-muted hover:bg-bg-hover hover:text-fg"
            :style="{ paddingLeft: 8 + (item.level - minLevel) * 12 + 'px' }"
            :title="item.text"
            @click="goto(item.line, i)"
          >
            {{ item.text || t("outline.emptyHeading") }}
          </button>
        </li>
      </ul>
    </div>
  </aside>
</template>
