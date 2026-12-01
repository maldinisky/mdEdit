<script setup lang="ts">
import { computed } from "vue";
import { useDocumentsStore } from "@/stores/documents";
import { locale } from "@/i18n";
import SourceEditor from "./SourceEditor.vue";
import WysiwygEditor from "./WysiwygEditor.vue";

const props = defineProps<{ docId: string; active: boolean }>();
const docs = useDocumentsStore();
const doc = computed(() => docs.get(props.docId));
</script>

<template>
  <div v-if="doc" class="document-view h-full w-full">
    <!-- 编辑器内的文案（斜杠菜单、工具栏、占位提示、查找面板）在创建时固化，切换语言时按 key 重建 -->
    <SourceEditor v-if="doc.mode === 'source'" :key="'s-' + locale" :doc-id="docId" :active="active" />
    <WysiwygEditor v-else :key="'w-' + locale" :doc-id="docId" :active="active" />
  </div>
</template>
