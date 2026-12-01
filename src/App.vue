<script setup lang="ts">
import { onMounted, ref } from "vue";
import TabBar from "@/components/layout/TabBar.vue";
import Sidebar from "@/components/layout/Sidebar.vue";
import StatusBar from "@/components/layout/StatusBar.vue";
import WelcomeScreen from "@/components/layout/WelcomeScreen.vue";
import DocumentView from "@/components/editor/DocumentView.vue";
import AppDialog from "@/components/dialogs/AppDialog.vue";
import ToastHost from "@/components/dialogs/ToastHost.vue";
import SettingsDialog from "@/components/dialogs/SettingsDialog.vue";
import RecentFilesDialog from "@/components/dialogs/RecentFilesDialog.vue";
import { useDocumentsStore } from "@/stores/documents";
import { useSettingsStore } from "@/stores/settings";
import { useUiStore } from "@/stores/ui";
import { bootstrap } from "@/services/app";
import { t } from "@/i18n";

const docs = useDocumentsStore();
const settings = useSettingsStore();
const ui = useUiStore();
const ready = ref(false);
const fatal = ref<string | null>(null);

onMounted(async () => {
  try {
    await bootstrap();
  } catch (err) {
    console.error("[bootstrap]", err);
    fatal.value = err instanceof Error ? `${err.message}\n${err.stack ?? ""}` : String(err);
    ui.toast(t("app.startupError", { error: String(err) }), "error", 10000);
  } finally {
    ready.value = true;
  }
});
</script>

<template>
  <div class="app flex h-full flex-col bg-bg text-fg">
    <template v-if="ready">
      <TabBar />
      <div class="flex min-h-0 flex-1">
        <Sidebar v-if="settings.sidebarVisible" />
        <main class="relative min-w-0 flex-1">
          <WelcomeScreen v-if="docs.docs.length === 0" />
          <!-- 所有文档实例常驻，仅切换显示，保证切换 Tab 时编辑状态（撤销栈、滚动位置）不丢失 -->
          <DocumentView
            v-for="doc in docs.docs"
            v-show="doc.id === docs.activeId"
            :key="doc.id"
            :doc-id="doc.id"
            :active="doc.id === docs.activeId"
            class="absolute inset-0"
          />
          <pre v-if="fatal" class="absolute inset-x-4 bottom-4 max-h-48 overflow-auto rounded border border-danger bg-bg-elevated p-3 text-xs text-danger select-text">{{ fatal }}</pre>
        </main>
      </div>
      <StatusBar />
    </template>
    <div v-else class="flex flex-1 items-center justify-center text-xs text-fg-faint">{{ t("app.starting") }}</div>
    <!-- 对话框与提示必须在启动流程之前就已挂载：恢复草稿等启动步骤会等待用户在对话框中作答 -->
    <AppDialog />
    <SettingsDialog />
    <RecentFilesDialog />
    <ToastHost />
  </div>
</template>
