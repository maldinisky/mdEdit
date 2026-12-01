import { defineStore } from "pinia";
import { ref } from "vue";

export interface DialogButton<T extends string = string> {
  id: T;
  label: string;
  kind?: "primary" | "danger" | "default";
}

export interface DialogRequest<T extends string = string> {
  title: string;
  message: string;
  buttons: DialogButton<T>[];
  /** 按 Esc 或点击遮罩时返回的按钮 id */
  cancelId: T;
}

interface PendingDialog extends DialogRequest {
  resolve: (id: string) => void;
}

export interface Toast {
  id: number;
  message: string;
  kind: "info" | "error" | "success";
}

let toastSeq = 0;

export const useUiStore = defineStore("ui", () => {
  const dialog = ref<PendingDialog | null>(null);
  const toasts = ref<Toast[]>([]);
  const settingsOpen = ref(false);
  const recentOpen = ref(false);

  function ask<T extends string>(req: DialogRequest<T>): Promise<T> {
    return new Promise((resolve) => {
      dialog.value = { ...req, resolve: (id) => resolve(id as T) } as PendingDialog;
    });
  }

  function answer(id: string) {
    const d = dialog.value;
    dialog.value = null;
    d?.resolve(id);
  }

  function toast(message: string, kind: Toast["kind"] = "info", duration = 3000) {
    const id = ++toastSeq;
    toasts.value.push({ id, message, kind });
    window.setTimeout(() => {
      toasts.value = toasts.value.filter((t) => t.id !== id);
    }, duration);
  }

  return { dialog, toasts, settingsOpen, recentOpen, ask, answer, toast };
});
