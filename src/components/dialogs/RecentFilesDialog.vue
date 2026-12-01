<script setup lang="ts">
import { Icon } from "@iconify/vue";
import { computed, nextTick, ref, watch } from "vue";
import { fileNameOf } from "@/stores/documents";
import { useSettingsStore } from "@/stores/settings";
import { useUiStore } from "@/stores/ui";
import { openPath } from "@/services/file";
import { t } from "@/i18n";

const settings = useSettingsStore();
const ui = useUiStore();
const query = ref("");
const index = ref(0);
const input = ref<HTMLInputElement | null>(null);

const items = computed(() => {
  const q = query.value.trim().toLowerCase();
  return settings.recentFiles.filter((p) => !q || p.toLowerCase().includes(q));
});

watch(
  () => ui.recentOpen,
  async (open) => {
    if (!open) return;
    query.value = "";
    index.value = 0;
    await nextTick();
    input.value?.focus();
  },
);
watch(items, () => (index.value = 0));

function close() {
  ui.recentOpen = false;
}
async function pick(path: string) {
  close();
  await openPath(path);
}
function onKeydown(e: KeyboardEvent) {
  e.stopPropagation();
  if (e.key === "Escape") close();
  else if (e.key === "ArrowDown") index.value = Math.min(index.value + 1, items.value.length - 1);
  else if (e.key === "ArrowUp") index.value = Math.max(index.value - 1, 0);
  else if (e.key === "Enter" && items.value[index.value]) void pick(items.value[index.value]);
}
</script>

<template>
  <Teleport to="body">
    <Transition name="fade">
      <div v-if="ui.recentOpen" class="fixed inset-0 z-50 flex items-start justify-center bg-black/30 pt-[12vh]" @mousedown.self="close" @keydown="onKeydown">
        <div class="w-130 max-w-[92vw] overflow-hidden rounded-lg border border-border bg-bg-elevated shadow-(--shadow)">
          <div class="flex items-center gap-2 border-b border-border px-3">
            <Icon icon="lucide:history" class="h-4 w-4 text-fg-faint" />
            <input ref="input" v-model="query" class="h-10 flex-1 bg-transparent text-sm outline-none" :placeholder="t('recent.placeholder')" spellcheck="false" />
          </div>
          <ul class="max-h-80 overflow-y-auto py-1 text-xs">
            <li v-if="!items.length" class="px-4 py-6 text-center text-fg-faint">{{ settings.recentFiles.length ? t("recent.noMatch") : t("recent.empty") }}</li>
            <li v-for="(p, i) in items" :key="p">
              <button class="flex w-full items-center gap-2 px-3 py-1.5 text-left" :class="i === index ? 'bg-accent-soft' : 'hover:bg-bg-hover'" @mouseenter="index = i" @click="pick(p)">
                <Icon icon="lucide:file-text" class="h-3.5 w-3.5 shrink-0 text-fg-faint" />
                <span class="shrink-0 text-fg">{{ fileNameOf(p) }}</span>
                <span class="truncate text-fg-faint">{{ p }}</span>
              </button>
            </li>
          </ul>
          <div class="border-t border-border px-3 py-1.5 text-[11px] text-fg-faint">{{ t("recent.hint") }}</div>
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
</style>
