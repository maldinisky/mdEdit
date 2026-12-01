import { Crepe } from "@milkdown/crepe";
import { setCodeMirrorTheme } from "@milkdown/crepe/feature/code-mirror";
import { languages } from "@codemirror/language-data";
import { replaceAll } from "@milkdown/kit/utils";
import { editorViewCtx } from "@milkdown/kit/core";
import { TextSelection } from "@milkdown/kit/prose/state";
import { codeBlockTheme } from "@/editor/codemirror/theme";
import type { FeatureEnv } from "@/editor/features";
import { imageSlashIcon, insertEmptyImage } from "@/editor/features/image";
import { footnoteSlashIcon, insertFootnote } from "@/editor/features/footnote";
import { insertToc, tocSlashIcon } from "@/editor/features/toc";
import { searchActions } from "@/editor/features/search";
import { configureMarkdown, normalizeTableDelimiters } from "./configure";
import { scrollNodeToTop } from "./scroll";
import { t } from "@/i18n";

export interface WysiwygOptions {
  root: HTMLElement;
  markdown: string;
  env: FeatureEnv;
  onMarkdownChange: (markdown: string) => void;
  onFocusChange?: (focused: boolean) => void;
}

export interface WysiwygHandle {
  crepe: Crepe;
  /** 外部（重新加载、源码模式回切）更新全文 */
  setMarkdown(markdown: string): void;
  getMarkdown(): string;
  setDark(dark: boolean): void;
  focus(): void;
  /** 滚动到第 index 个标题（与大纲顺序一致） */
  gotoHeading(index: number): void;
  search: ReturnType<typeof searchActions>;
  destroy(): Promise<void>;
}

export async function createWysiwygEditor(opts: WysiwygOptions): Promise<WysiwygHandle> {
  const { env } = opts;

  const crepe = new Crepe({
    root: opts.root,
    defaultValue: opts.markdown,
    features: {
      [Crepe.Feature.TopBar]: false,
      [Crepe.Feature.AI]: false,
      // 图片由 features/image 接管（ImageBlock 会丢失 alt 文本）
      [Crepe.Feature.ImageBlock]: false,
    },
    featureConfigs: {
      [Crepe.Feature.Placeholder]: {
        text: t("editor.placeholder"),
        mode: "block",
      },
      [Crepe.Feature.CodeMirror]: {
        languages,
        theme: codeBlockTheme(env.isDark()),
        searchPlaceholder: t("code.searchLanguage"),
        noResultText: t("code.noLanguage"),
        copyText: t("code.copy"),
        previewLabel: t("code.preview"),
        previewToggleText: (previewOnly) => (previewOnly ? t("code.edit") : t("code.hide")),
      },
      [Crepe.Feature.LinkTooltip]: {
        inputPlaceholder: t("editor.linkPlaceholder"),
      },
      [Crepe.Feature.Latex]: {
        inlineEditConfirm: t("editor.confirm"),
        katexOptions: { throwOnError: false, output: "html" },
      },
      [Crepe.Feature.BlockEdit]: {
        textGroup: {
          label: t("slash.text"),
          text: { label: t("slash.paragraph") },
          h1: { label: t("slash.h1") },
          h2: { label: t("slash.h2") },
          h3: { label: t("slash.h3") },
          h4: { label: t("slash.h4") },
          h5: { label: t("slash.h5") },
          h6: { label: t("slash.h6") },
          quote: { label: t("slash.quote") },
          divider: { label: t("slash.divider") },
        },
        listGroup: {
          label: t("slash.list"),
          bulletList: { label: t("slash.bulletList") },
          orderedList: { label: t("slash.orderedList") },
          taskList: { label: t("slash.taskList") },
        },
        advancedGroup: {
          label: t("slash.insert"),
          codeBlock: { label: t("slash.codeBlock") },
          table: { label: t("slash.table") },
          math: { label: t("slash.math") },
        },
        buildMenu: (builder) => {
          const advanced = builder.getGroup("advanced");
          advanced.addItem("image", { label: t("slash.image"), icon: imageSlashIcon, onRun: insertEmptyImage });
          advanced.addItem("footnote", { label: t("slash.footnote"), icon: footnoteSlashIcon, onRun: insertFootnote });
          advanced.addItem("toc", { label: t("slash.toc"), icon: tocSlashIcon, onRun: insertToc });
        },
      },
      [Crepe.Feature.Toolbar]: {
        boldLabel: t("toolbar.bold"),
        italicLabel: t("toolbar.italic"),
        strikethroughLabel: t("toolbar.strikethrough"),
        codeLabel: t("toolbar.code"),
        linkLabel: t("toolbar.link"),
        latexLabel: t("toolbar.latex"),
      },
    },
  });

  configureMarkdown(crepe.editor, env);

  crepe.on((listener) => {
    listener.markdownUpdated((_ctx, markdown) => opts.onMarkdownChange(normalizeTableDelimiters(markdown)));
    if (opts.onFocusChange) {
      listener.focus(() => opts.onFocusChange?.(true));
      listener.blur(() => opts.onFocusChange?.(false));
    }
  });

  await crepe.create();

  return {
    crepe,
    setMarkdown(markdown) {
      crepe.editor.action(replaceAll(markdown, true));
    },
    getMarkdown: () => normalizeTableDelimiters(crepe.getMarkdown()),
    setDark(dark) {
      crepe.editor.action(setCodeMirrorTheme(codeBlockTheme(dark)));
    },
    focus() {
      crepe.editor.action((ctx) => ctx.get(editorViewCtx).focus());
    },
    gotoHeading(index) {
      crepe.editor.action((ctx) => {
        const view = ctx.get(editorViewCtx);
        let n = -1;
        let headingPos = -1;
        view.state.doc.descendants((node, pos) => {
          if (headingPos >= 0) return false;
          if (node.type.name === "heading") {
            n += 1;
            if (n === index) {
              headingPos = pos;
              return false;
            }
          }
          return true;
        });
        if (headingPos < 0) return;

        const scroller = opts.root.querySelector<HTMLElement>(".milkdown") ?? opts.root;
        view.dispatch(view.state.tr.setSelection(TextSelection.near(view.state.doc.resolve(headingPos + 1))));
        scrollNodeToTop(scroller, () => view.nodeDOM(headingPos) as HTMLElement | null);
      });
    },
    search: searchActions(crepe.editor.ctx),
    destroy: () => crepe.destroy().then(() => undefined),
  };
}
