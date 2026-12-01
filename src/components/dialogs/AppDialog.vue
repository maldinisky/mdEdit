<script setup lang="ts">
import { nextTick, ref, watch } from "vue";
import { useUiStore } from "@/stores/ui";

const ui = useUiStore();
const primaryBtn = ref<HTMLButtonElement[] | null>(null);

watch(
  () => ui.dialog,
  async (d) => {
    if (!d) return;
    await nextTick();
    const primary = primaryBtn.value?.find((b) => b.dataset.kind === "primary") ?? primaryBtn.value?.[0];
    primary?.focus();
  },
);

function onKeydown(e: KeyboardEvent) {
  if (!ui.dialog) return;
  if (e.key === "Escape") {
    e.stopPropagation();
    ui.answer(ui.dialog.cancelId);
  }
}
</script>

<template>
  <Teleport to="body">
    <Transition name="fade">
      <div
        v-if="ui.dialog"
        class="fixed inset-0 z-50 flex items-center justify-center bg-black/30"
        @mousedown.self="ui.answer(ui.dialog.cancelId)"
        @keydown="onKeydown"
      >
        <div class="dialog w-100 max-w-[90vw] rounded-lg border border-border bg-bg-elevated p-5 shadow-(--shadow)" role="dialog" aria-modal="true">
          <div class="mb-2 text-sm font-semibold text-fg">{{ ui.dialog.title }}</div>
          <div class="mb-5 text-xs leading-5 whitespace-pre-line text-fg-muted">{{ ui.dialog.message }}</div>
          <div class="flex justify-end gap-2">
            <button
              v-for="b in ui.dialog.buttons"
              :key="b.id"
              ref="primaryBtn"
              class="btn"
              :class="{ 'btn-primary': b.kind === 'primary', 'btn-danger': b.kind === 'danger' }"
              :data-kind="b.kind"
              @click="ui.answer(b.id)"
            >
              {{ b.label }}
            </button>
          </div>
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
