/**
 * 应用层向当前激活编辑器下发指令的轻量事件总线
 * （查找、跳转到行、聚焦等不适合走 store 的一次性命令）。
 */
export type EditorCommand =
  | { type: "focus" }
  | { type: "find" }
  | { type: "replace" }
  | { type: "gotoLine"; line: number; headingIndex?: number };

type Handler = (cmd: EditorCommand) => void;

const handlers = new Map<string, Handler>();

export function registerEditor(docId: string, handler: Handler) {
  handlers.set(docId, handler);
  return () => {
    if (handlers.get(docId) === handler) handlers.delete(docId);
  };
}

export function sendToEditor(docId: string | null, cmd: EditorCommand) {
  if (!docId) return;
  handlers.get(docId)?.(cmd);
}
