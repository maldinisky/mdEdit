import { imageInlineComponent, inlineImageConfig } from "@milkdown/kit/component/image-inline";
import { commandsCtx } from "@milkdown/kit/core";
import { clearTextInCurrentBlockCommand, insertImageCommand } from "@milkdown/kit/preset/commonmark";
import type { Ctx } from "@milkdown/kit/ctx";
import type { EditorFeature } from "../types";
import { t } from "@/i18n";
import { resolveImageSrc, saveImageFile } from "@/services/images";

const IMAGE_ICON = `<svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="3" width="18" height="18" rx="2"/><circle cx="9" cy="9" r="2"/><path d="m21 15-3.1-3.1a2 2 0 0 0-2.8 0L6 21"/></svg>`;

/**
 * 图片：使用标准 `image` 节点 + 内联图片组件。
 * 不用 Crepe 的 ImageBlock，因为它会把 alt 文本序列化为缩放比例，破坏原文。
 * 本地相对路径通过 Tauri asset 协议解析；粘贴 / 拖入的图片写入文档同级 assets 目录。
 */
export const imageFeature: EditorFeature = {
  id: "image",
  enabledByDefault: true,
  setupMilkdown(editor, env) {
    editor
      .config((ctx) => {
        ctx.update(inlineImageConfig.key, (prev) => ({
          ...prev,
          imageIcon: IMAGE_ICON,
          uploadButton: t("image.upload"),
          confirmButton: t("editor.confirm"),
          uploadPlaceholderText: t("image.pasteLink"),
          proxyDomURL: (url: string) => resolveImageSrc(url, env.getDocPath()),
          onUpload: (file: File) => saveImageFile(file, env.getDocPath()),
        }));
      })
      .use(imageInlineComponent);
  },
};

/** 供 Crepe 斜杠菜单调用：在当前块插入一个待填充的图片节点 */
export function insertEmptyImage(ctx: Ctx) {
  const commands = ctx.get(commandsCtx);
  commands.call(clearTextInCurrentBlockCommand.key);
  commands.call(insertImageCommand.key, { src: "", alt: "", title: "" });
}

export const imageSlashIcon = IMAGE_ICON;
