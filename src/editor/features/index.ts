import type { EditorFeature } from "./types";
import { emojiFeature } from "./emoji";
import { imageFeature } from "./image";
import { linkReferenceFeature } from "./link-reference";
import { footnoteFeature } from "./footnote";
import { tocFeature } from "./toc";
import { searchFeature } from "./search";
import { tableLayoutFeature } from "./table-layout";

export type { EditorFeature, FeatureEnv } from "./types";

/**
 * Feature 注册表。commonmark / gfm / 代码块 / 公式 / 表格 / 工具栏 / 斜杠菜单
 * 由 Crepe 基座提供（见 editor/milkdown/createEditor.ts），这里登记的是在其之上叠加的扩展。
 *
 * 二期扩展点：wikilinkFeature、mermaidFeature、highlightFeature 直接追加到数组即可。
 */
export const features: EditorFeature[] = [
  linkReferenceFeature,
  footnoteFeature,
  tocFeature,
  imageFeature,
  emojiFeature,
  searchFeature,
  tableLayoutFeature,
];

export function enabledFeatures(overrides: Partial<Record<string, boolean>> = {}) {
  return features.filter((f) => overrides[f.id] ?? f.enabledByDefault);
}
