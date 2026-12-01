<script setup lang="ts">
import { Icon } from "@iconify/vue";
import { useUiStore } from "@/stores/ui";

const ui = useUiStore();
const icons = { info: "lucide:info", error: "lucide:circle-alert", success: "lucide:circle-check" };
</script>

<template>
  <Teleport to="body">
    <div class="pointer-events-none fixed right-4 bottom-10 z-50 flex flex-col gap-2">
      <TransitionGroup name="toast">
        <div
          v-for="t in ui.toasts"
          :key="t.id"
          class="pointer-events-auto flex max-w-sm items-start gap-2 rounded-md border border-border bg-bg-elevated px-3 py-2 text-xs whitespace-pre-line shadow-(--shadow)"
          :class="{ 'text-danger': t.kind === 'error', 'text-success': t.kind === 'success' }"
        >
          <Icon :icon="icons[t.kind]" class="mt-px h-3.5 w-3.5 shrink-0" />
          <span class="text-fg">{{ t.message }}</span>
        </div>
      </TransitionGroup>
    </div>
  </Teleport>
</template>

<style scoped>
.toast-enter-active,
.toast-leave-active {
  transition: all 0.15s ease;
}
.toast-enter-from,
.toast-leave-to {
  opacity: 0;
  transform: translateY(6px);
}
</style>
