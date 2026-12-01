<script setup lang="ts">
import { Icon } from "@iconify/vue";
import { nextTick, onBeforeUnmount, onMounted, ref, watch } from "vue";
import { useDocumentsStore, type Document } from "@/stores/documents";
import { closeDocument, newDocument } from "@/services/file";
import { t } from "@/i18n";

const docs = useDocumentsStore();
const strip = ref<HTMLElement | null>(null);

/* ---------- 左右滚动箭头 ---------- */
const canScrollLeft = ref(false);
const canScrollRight = ref(false);

function updateScrollState() {
  const el = strip.value;
  if (!el) return;
  canScrollLeft.value = el.scrollLeft > 1;
  canScrollRight.value = el.scrollLeft + el.clientWidth < el.scrollWidth - 1;
}

function scrollBy(delta: number) {
  strip.value?.scrollBy({ left: delta, behavior: "smooth" });
}

function onWheel(e: WheelEvent) {
  if (strip.value && e.deltaY !== 0) strip.value.scrollLeft += e.deltaY;
}

let resizeObserver: ResizeObserver | null = null;
onMounted(() => {
  updateScrollState();
  resizeObserver = new ResizeObserver(updateScrollState);
  if (strip.value) resizeObserver.observe(strip.value);
});
onBeforeUnmount(() => resizeObserver?.disconnect());
watch(() => docs.docs.length, () => void nextTick(updateScrollState));

// 激活 Tab 变化时滚动到可见
watch(
  () => docs.activeId,
  async () => {
    await nextTick();
    strip.value?.querySelector<HTMLElement>(".tab.active")?.scrollIntoView({ inline: "nearest", block: "nearest" });
    updateScrollState();
  },
);

/* ---------- 指针拖拽排序（Tauri 开启原生拖放后 HTML5 drag 事件在 WebView 中不可靠） ---------- */
const DRAG_THRESHOLD = 5;
const dragging = ref<{ index: number; startX: number; offsetX: number; width: number; active: boolean } | null>(null);
const dragX = ref(0);
const dropIndex = ref<number | null>(null);

function onPointerDown(e: PointerEvent, index: number, doc: Document) {
  if (e.button === 1) {
    e.preventDefault();
    void closeDocument(doc.id);
    return;
  }
  if (e.button !== 0) return;
  if ((e.target as HTMLElement).closest(".close-btn")) return;
  const el = e.currentTarget as HTMLElement;
  const rect = el.getBoundingClientRect();
  dragging.value = { index, startX: e.clientX, offsetX: e.clientX - rect.left, width: rect.width, active: false };
  el.setPointerCapture(e.pointerId);
}

function onPointerMove(e: PointerEvent) {
  const d = dragging.value;
  if (!d) return;
  if (!d.active) {
    if (Math.abs(e.clientX - d.startX) < DRAG_THRESHOLD) return;
    d.active = true;
    docs.setActive(docs.docs[d.index].id);
  }
  const el = strip.value;
  if (!el) return;
  const stripRect = el.getBoundingClientRect();
  dragX.value = e.clientX - stripRect.left - d.offsetX + el.scrollLeft;

  // 根据指针位置找落点：越过某个 Tab 的中线即插到它之后
  const tabs = Array.from(el.querySelectorAll<HTMLElement>(".tab"));
  let target = tabs.length;
  for (let i = 0; i < tabs.length; i++) {
    const r = tabs[i].getBoundingClientRect();
    if (e.clientX < r.left + r.width / 2) {
      target = i;
      break;
    }
  }
  dropIndex.value = target;

  // 靠近两端时自动滚动
  const edge = 32;
  if (e.clientX < stripRect.left + edge) el.scrollLeft -= 8;
  else if (e.clientX > stripRect.right - edge) el.scrollLeft += 8;
}

function onPointerUp(e: PointerEvent) {
  const d = dragging.value;
  if (!d) return;
  (e.currentTarget as HTMLElement).releasePointerCapture(e.pointerId);
  if (d.active && dropIndex.value !== null) {
    const to = dropIndex.value > d.index ? dropIndex.value - 1 : dropIndex.value;
    if (to !== d.index) docs.move(d.index, to);
  } else if (!d.active) {
    docs.setActive(docs.docs[d.index].id);
  }
  dragging.value = null;
  dropIndex.value = null;
  updateScrollState();
}

function tabStyle(i: number) {
  const d = dragging.value;
  if (!d?.active || d.index !== i) return undefined;
  return { transform: `translateX(${dragX.value - tabOffsetLeft(i)}px)`, zIndex: 10, opacity: 0.9 };
}

function tabOffsetLeft(i: number) {
  const el = strip.value?.querySelectorAll<HTMLElement>(".tab")[i];
  return el ? el.offsetLeft : 0;
}

function dropMarkerClass(i: number) {
  const d = dragging.value;
  if (!d?.active || dropIndex.value === null) return {};
  // 落在自身原位置两侧时不显示指示线
  if (dropIndex.value === d.index || dropIndex.value === d.index + 1) return {};
  return {
    "drop-before": dropIndex.value === i,
    "drop-after": dropIndex.value === i + 1 && i === docs.docs.length - 1,
  };
}
</script>

<template>
  <div class="tabbar flex h-(--tabbar-h) shrink-0 items-stretch border-b border-border bg-bg-subtle select-none">
    <button
      v-if="canScrollLeft || canScrollRight"
      class="scroll-btn shrink-0"
      :disabled="!canScrollLeft"
      :title="t('tab.scrollLeft')"
      @click="scrollBy(-200)"
    >
      <Icon icon="lucide:chevron-left" class="h-4 w-4" />
    </button>

    <div ref="strip" class="tab-strip flex min-w-0 flex-1 items-stretch overflow-x-auto" @wheel.passive="onWheel" @scroll.passive="updateScrollState">
      <div
        v-for="(doc, i) in docs.docs"
        :key="doc.id"
        class="tab group relative flex max-w-56 min-w-28 shrink-0 cursor-default items-center gap-2 border-r border-border px-3 text-xs"
        :class="{ active: doc.id === docs.activeId, dragging: dragging?.active && dragging.index === i, ...dropMarkerClass(i) }"
        :style="tabStyle(i)"
        :title="doc.filePath ?? doc.title"
        @pointerdown="onPointerDown($event, i, doc)"
        @pointermove="onPointerMove"
        @pointerup="onPointerUp"
        @pointercancel="dragging = null; dropIndex = null"
      >
        <Icon icon="lucide:file-text" class="h-3.5 w-3.5 shrink-0 text-fg-faint" />
        <span class="truncate" :class="docs.isDirty(doc) ? 'italic' : ''">{{ doc.title }}</span>
        <button
          class="close-btn ml-auto flex h-4 w-4 shrink-0 items-center justify-center rounded hover:bg-bg-active"
          :class="docs.isDirty(doc) ? 'dirty' : 'opacity-0 group-hover:opacity-100'"
          :title="t('tab.close')"
          @pointerdown.stop
          @click.stop="closeDocument(doc.id)"
        >
          <Icon icon="lucide:x" class="x-icon h-3 w-3" />
          <span class="dot h-2 w-2 rounded-full bg-fg-muted" />
        </button>
      </div>
    </div>

    <button
      v-if="canScrollLeft || canScrollRight"
      class="scroll-btn shrink-0"
      :disabled="!canScrollRight"
      :title="t('tab.scrollRight')"
      @click="scrollBy(200)"
    >
      <Icon icon="lucide:chevron-right" class="h-4 w-4" />
    </button>
    <button class="icon-btn my-auto mx-1 shrink-0" :title="t('tab.new')" @click="newDocument()">
      <Icon icon="lucide:plus" class="h-4 w-4" />
    </button>
  </div>
</template>

<style scoped>
.tab-strip {
  scrollbar-width: none;
}
.tab-strip::-webkit-scrollbar {
  display: none;
}
.scroll-btn {
  display: flex;
  align-items: center;
  justify-content: center;
  width: 24px;
  color: var(--fg-muted);
  border-right: 1px solid var(--border);
}
.scroll-btn:last-of-type {
  border-right: 0;
  border-left: 1px solid var(--border);
}
.scroll-btn:hover:not(:disabled) {
  background: var(--bg-hover);
  color: var(--fg);
}
.scroll-btn:disabled {
  opacity: 0.3;
  cursor: default;
}
.tab {
  color: var(--fg-muted);
  background: var(--bg-subtle);
  transition: background 0.1s;
  touch-action: none;
}
.tab:hover {
  background: var(--bg-hover);
}
.tab.active {
  color: var(--fg);
  background: var(--bg);
}
.tab.dragging {
  background: var(--bg-elevated);
  box-shadow: var(--shadow);
  transition: none;
}
.tab.active::after {
  content: "";
  position: absolute;
  left: 0;
  right: 0;
  top: 0;
  height: 2px;
  background: var(--accent);
}
.tab.active::before {
  content: "";
  position: absolute;
  left: 0;
  right: 0;
  bottom: -1px;
  height: 1px;
  background: var(--bg);
}
.drop-before {
  box-shadow: inset 2px 0 0 var(--accent);
}
.drop-after {
  box-shadow: inset -2px 0 0 var(--accent);
}
.close-btn .dot {
  display: none;
}
.close-btn.dirty .dot {
  display: block;
}
.close-btn.dirty .x-icon {
  display: none;
}
.tab:hover .close-btn.dirty .dot {
  display: none;
}
.tab:hover .close-btn.dirty .x-icon {
  display: block;
}
</style>
