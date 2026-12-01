import { closeBrackets, closeBracketsKeymap } from "@codemirror/autocomplete";
import { defaultKeymap, history, historyKeymap, indentWithTab } from "@codemirror/commands";
import { markdown, markdownLanguage } from "@codemirror/lang-markdown";
import { languages } from "@codemirror/language-data";
import { bracketMatching, indentOnInput } from "@codemirror/language";
import { highlightSelectionMatches, searchKeymap } from "@codemirror/search";
import { Compartment, EditorState, type Extension } from "@codemirror/state";
import {
  EditorView,
  crosshairCursor,
  drawSelection,
  dropCursor,
  highlightActiveLine,
  highlightActiveLineGutter,
  keymap,
  lineNumbers,
  rectangularSelection,
} from "@codemirror/view";
import { editorTheme } from "./theme";
import { locale } from "@/i18n";
import { ZH_PHRASES } from "@/i18n/codemirror";

export interface SourceEditorOptions {
  doc: string;
  dark: boolean;
  wordWrap: boolean;
  cursor?: number;
  onChange: (text: string) => void;
  onViewState: (state: { cursor: number; line: number; col: number }) => void;
}

export interface SourceEditorHandle {
  view: EditorView;
  setDark(dark: boolean): void;
  setWordWrap(on: boolean): void;
  /** 外部（如模式切换）更新了文本时同步进编辑器，保持光标尽量不动 */
  setText(text: string): void;
  gotoLine(line: number): void;
  destroy(): void;
}

export function createSourceEditor(parent: HTMLElement, opts: SourceEditorOptions): SourceEditorHandle {
  const themeCompartment = new Compartment();
  const wrapCompartment = new Compartment();

  const extensions: Extension[] = [
    lineNumbers(),
    highlightActiveLineGutter(),
    history(),
    drawSelection(),
    dropCursor(),
    EditorState.allowMultipleSelections.of(true),
    indentOnInput(),
    bracketMatching(),
    closeBrackets(),
    rectangularSelection(),
    crosshairCursor(),
    highlightActiveLine(),
    highlightSelectionMatches(),
    EditorState.phrases.of(locale.value === "zh" ? ZH_PHRASES : {}),
    keymap.of([...closeBracketsKeymap, ...defaultKeymap, ...searchKeymap, ...historyKeymap, indentWithTab]),
    markdown({ base: markdownLanguage, codeLanguages: languages, addKeymap: true }),
    themeCompartment.of(editorTheme(opts.dark)),
    wrapCompartment.of(opts.wordWrap ? EditorView.lineWrapping : []),
    EditorView.updateListener.of((update) => {
      if (update.docChanged) opts.onChange(update.state.doc.toString());
      if (update.selectionSet || update.docChanged) {
        const head = update.state.selection.main.head;
        const line = update.state.doc.lineAt(head);
        opts.onViewState({ cursor: head, line: line.number, col: head - line.from + 1 });
      }
    }),
  ];

  const cursor = Math.min(opts.cursor ?? 0, opts.doc.length);
  const view = new EditorView({
    state: EditorState.create({ doc: opts.doc, selection: { anchor: cursor }, extensions }),
    parent,
  });

  return {
    view,
    setDark(dark) {
      view.dispatch({ effects: themeCompartment.reconfigure(editorTheme(dark)) });
    },
    setWordWrap(on) {
      view.dispatch({ effects: wrapCompartment.reconfigure(on ? EditorView.lineWrapping : []) });
    },
    setText(text) {
      const current = view.state.doc.toString();
      if (current === text) return;
      const head = Math.min(view.state.selection.main.head, text.length);
      view.dispatch({
        changes: { from: 0, to: current.length, insert: text },
        selection: { anchor: head },
      });
    },
    gotoLine(line) {
      const n = Math.max(1, Math.min(line, view.state.doc.lines));
      const pos = view.state.doc.line(n).from;
      view.dispatch({ selection: { anchor: pos }, effects: EditorView.scrollIntoView(pos, { y: "start", yMargin: 24 }) });
      view.focus();
    },
    destroy() {
      view.destroy();
    },
  };
}
