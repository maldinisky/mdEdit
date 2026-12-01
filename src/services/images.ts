import { convertFileSrc, isTauri } from "@tauri-apps/api/core";

function dirOf(path: string) {
  const i = Math.max(path.lastIndexOf("/"), path.lastIndexOf("\\"));
  return i === -1 ? "" : path.slice(0, i);
}

function isAbsolute(p: string) {
  return /^[a-zA-Z]:[\\/]/.test(p) || p.startsWith("/") || p.startsWith("\\\\");
}

function joinPath(dir: string, rel: string) {
  const sep = dir.includes("\\") ? "\\" : "/";
  const parts = (dir + sep + rel).split(/[\\/]/);
  const out: string[] = [];
  for (const p of parts) {
    if (p === "" && out.length) continue;
    if (p === ".") continue;
    if (p === "..") {
      if (out.length > 1) out.pop();
      continue;
    }
    out.push(p);
  }
  return out.join(sep);
}

/**
 * 把 Markdown 中的图片地址解析为 WebView 可加载的 URL。
 * 网络地址与 data URL 原样返回；本地路径（相对 / 绝对 / file://）转换为 Tauri asset 协议地址。
 */
export function resolveImageSrc(src: string, docPath: string | null): string {
  if (!src) return src;
  if (/^(https?:|data:|blob:|asset:|https:\/\/asset\.localhost)/i.test(src)) return src;
  if (!isTauri()) return src;

  let local = src;
  if (/^file:\/\//i.test(local)) {
    local = decodeURIComponent(local.replace(/^file:\/\/\/?/i, ""));
  } else {
    try {
      local = decodeURIComponent(local);
    } catch {
      /* 保留原样 */
    }
  }
  if (!isAbsolute(local)) {
    if (!docPath) return src;
    local = joinPath(dirOf(docPath), local);
  }
  return convertFileSrc(local);
}

/** 尚未保存的新文档中粘贴的图片：blob URL → 文件，首次保存时统一落盘 */
const pendingImages = new Map<string, File>();

async function writeToAssets(file: File, docPath: string): Promise<string> {
  const fs = await import("@tauri-apps/plugin-fs");
  const dir = dirOf(docPath);
  const sep = dir.includes("\\") ? "\\" : "/";
  const assetsDir = `${dir}${sep}assets`;
  if (!(await fs.exists(assetsDir))) await fs.mkdir(assetsDir, { recursive: true });

  const ext = (file.name.split(".").pop() || file.type.split("/")[1] || "png").toLowerCase();
  const stamp = new Date().toISOString().replace(/[-:T]/g, "").slice(0, 14);
  const base = file.name && file.name !== "image.png" ? file.name.replace(/\.[^.]+$/, "") : "image";
  const rand = Math.random().toString(36).slice(2, 6);
  const name = `${base}-${stamp}-${rand}.${ext}`;
  await fs.writeFile(`${assetsDir}${sep}${name}`, new Uint8Array(await file.arrayBuffer()));
  return `assets/${name}`;
}

/**
 * 把粘贴 / 拖入的图片写到文档同级的 assets 目录，返回可写入 Markdown 的相对路径。
 * 文档尚未保存时先用 blob URL 占位并登记，等 {@link flushPendingImages} 在首次保存时落盘。
 */
export async function saveImageFile(file: File, docPath: string | null): Promise<string> {
  if (!isTauri()) return URL.createObjectURL(file);
  if (!docPath) {
    const url = URL.createObjectURL(file);
    pendingImages.set(url, file);
    return url;
  }
  return writeToAssets(file, docPath);
}

/**
 * 保存时调用：把 Markdown 中引用的 blob 图片写入 assets 并替换为相对路径。
 * 返回替换后的 Markdown；没有待落盘图片时原样返回。
 */
export async function flushPendingImages(markdown: string, docPath: string): Promise<string> {
  if (!pendingImages.size || !markdown.includes("blob:")) return markdown;
  let result = markdown;
  for (const [url, file] of pendingImages) {
    if (!result.includes(url)) continue;
    const rel = await writeToAssets(file, docPath);
    result = result.split(url).join(rel);
    URL.revokeObjectURL(url);
    pendingImages.delete(url);
  }
  return result;
}
