import type { Editor } from "@milkdown/kit/core";
import type { Extension } from "@codemirror/state";

/** 运行时环境，供 Feature 读取文档上下文（路径、主题等） */
export interface FeatureEnv {
  /** 当前文档磁盘路径（未保存为 null）；以 getter 形式提供，另存为后自动生效 */
  getDocPath: () => string | null;
  isDark: () => boolean;
}

/**
 * 一种 Markdown 语法能力 = 一个 Feature。
 * 所见即所得（Milkdown）与源码模式（CodeMirror）两侧的扩展都在这里声明，
 * 新增语法只需新增一个目录并注册到 features/index.ts，不改动编辑器核心。
 */
export interface EditorFeature {
  id: string;
  enabledByDefault: boolean;
  /** 向 Milkdown 编辑器注册插件 / 配置；在 editor.create() 之前调用 */
  setupMilkdown?: (editor: Editor, env: FeatureEnv) => void;
  /** 源码模式 CodeMirror 扩展（语法高亮、补全等） */
  codemirror?: (env: FeatureEnv) => Extension[];
  /** 打印样式片段，阶段四汇总注入 */
  printCss?: string;
}
