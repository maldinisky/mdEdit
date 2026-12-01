<script setup lang="ts">
import { Icon } from "@iconify/vue";
import { nextTick, ref, watch } from "vue";
import type { searchActions } from "@/editor/features/search";
import { t } from "@/i18n";

const props = defineProps<{
  actions: ReturnType<typeof searchActions>;
  showReplace: boolean;
}>();
const emit = defineEmits<{ close: [] }>();

const query = ref("");
const replacement = ref("");
const caseSensitive = ref(false);
const wholeWord = ref(false);
const regexp = ref(false);
const replaceVisible = ref(props.showReplace);
const count = ref(0);
const invalid = ref(false);
const searchInput = ref<HTMLInputElement | null>(null);

function apply() {
  invalid.value = !props.actions.setQuery({
    search: query.value,
    replace: replacement.value,
    caseSensitive: caseSensitive.value,
    wholeWord: wholeWord.value,
    regexp: regexp.value,
  });
  count.value = query.value ? props.actions.count() : 0;
}

// 输入 / 切换选项后立即定位到第一个匹配；替换文本变化不触发跳转
watch([query, caseSensitive, wholeWord, regexp], () => {
  apply();
  if (count.value) props.actions.next();
});
watch(replacement, apply);
watch(
  () => props.showReplace,
  (v) => {
    if (v) replaceVisible.value = true;
  },
);

function next() {
  apply();
  props.actions.next();
}
function prev() {
  apply();
  props.actions.prev();
}
function replaceOne() {
  apply();
  props.actions.replaceCurrent();
  count.value = props.actions.count();
}
function replaceAll() {
  apply();
  props.actions.replaceAll();
  count.value = props.actions.count();
}
function close() {
  props.actions.clear();
  emit("close");
  props.actions.focusEditor();
}

function onKeydown(e: KeyboardEvent) {
  if (e.key === "Escape") {
    e.preventDefault();
    close();
  } else if (e.key === "Enter") {
    e.preventDefault();
    if (e.shiftKey) prev();
    else next();
  }
  e.stopPropagation();
}

function focus() {
  void nextTick(() => {
    searchInput.value?.focus();
    searchInput.value?.select();
  });
}
focus();
defineExpose({ focus });
</script>

<template>
  <div class="search-panel absolute top-2 right-6 z-20 w-105 rounded-md border border-border bg-bg-elevated p-2 text-xs shadow-(--shadow)" @keydown="onKeydown">
    <div class="flex items-center gap-1">
      <button class="icon-btn h-6 w-6" :title="replaceVisible ? t('search.collapse') : t('search.expand')" @click="replaceVisible = !replaceVisible">
        <Icon :icon="replaceVisible ? 'lucide:chevron-down' : 'lucide:chevron-right'" class="h-3.5 w-3.5" />
      </button>
      <div class="relative flex-1">
        <input
          ref="searchInput"
          v-model="query"
          class="field w-full"
          :class="{ 'field-invalid': invalid }"
          :placeholder="t('search.find')"
          spellcheck="false"
        />
        <span class="pointer-events-none absolute top-1/2 right-2 -translate-y-1/2 text-[11px] text-fg-faint">
          {{ query ? (invalid ? t("search.invalid") : count ? t("search.count", { n: count }) : t("search.noResult")) : "" }}
        </span>
      </div>
      <button class="toggle" :class="{ on: caseSensitive }" :title="t('search.caseSensitive')" @click="caseSensitive = !caseSensitive">Aa</button>
      <button class="toggle" :class="{ on: wholeWord }" :title="t('search.wholeWord')" @click="wholeWord = !wholeWord">ab</button>
      <button class="toggle font-mono" :class="{ on: regexp }" :title="t('search.regexp')" @click="regexp = !regexp">.*</button>
      <button class="icon-btn h-6 w-6" :title="t('search.prev')" :disabled="!count" @click="prev"><Icon icon="lucide:arrow-up" class="h-3.5 w-3.5" /></button>
      <button class="icon-btn h-6 w-6" :title="t('search.next')" :disabled="!count" @click="next"><Icon icon="lucide:arrow-down" class="h-3.5 w-3.5" /></button>
      <button class="icon-btn h-6 w-6" :title="t('search.close')" @click="close"><Icon icon="lucide:x" class="h-3.5 w-3.5" /></button>
    </div>
    <div v-if="replaceVisible" class="mt-1 flex items-center gap-1 pl-7">
      <input v-model="replacement" class="field flex-1" :placeholder="t('search.replaceWith')" spellcheck="false" />
      <button class="btn h-6 px-2 text-[11px]" :disabled="!count" @click="replaceOne">{{ t("search.replace") }}</button>
      <button class="btn h-6 px-2 text-[11px]" :disabled="!count" @click="replaceAll">{{ t("search.replaceAll") }}</button>
    </div>
  </div>
</template>

<style scoped>
.search-panel {
  user-select: none;
}
.field {
  height: 24px;
  padding: 0 60px 0 8px;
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
.field-invalid {
  border-color: var(--danger);
}
.toggle {
  height: 24px;
  min-width: 24px;
  padding: 0 4px;
  border-radius: 4px;
  color: var(--fg-muted);
  font-size: 11px;
}
.toggle:hover {
  background: var(--bg-hover);
}
.toggle.on {
  background: var(--accent-soft);
  color: var(--fg);
}
button:disabled {
  opacity: 0.4;
  cursor: default;
}
</style>
