# mdEdit 技术实现方案

> 版本：v1.0（2026-11-03）
> 状态：一期五个阶段全部完成（见第 9 节进度记录），已产出 Windows 安装包

## 1. 已确认的决策

| 决策点 | 结论 |
|---|---|
| 目标平台 | 一期：Windows（主）、macOS；二期：Android |
| 桌面框架 | Tauri 2 |
| 前端框架 | Vue 3 + TypeScript + Vite |
| 编辑器内核 | Milkdown v7（ProseMirror + remark） |
| 编辑模式 | 所见即所得为主，源码模式（CodeMirror 6）作为兜底和切换 |
| Markdown 方言 | 一期：CommonMark + GFM + 脚注 + 数学公式；预留扩展点支持 wikilink / Mermaid / 高亮等 |

## 2. 技术栈清单

### 2.1 桌面层（Tauri 2 / Rust）

| 能力 | 方案 |
|---|---|
| 文件对话框 | `@tauri-apps/plugin-dialog` |
| 文件读写 | `@tauri-apps/plugin-fs` |
| 窗口与菜单 | Tauri 核心 API（原生菜单栏、快捷键） |
| 本地图片加载 | `convertFileSrc()` + `asset:` 协议白名单 |
| 外部文件变更监听 | `@tauri-apps/plugin-fs` 的 `watch` |
| 设置持久化 | `@tauri-apps/plugin-store` |
| 最近打开文件 | plugin-store + 系统 JumpList（二期） |
| 自动更新 | `@tauri-apps/plugin-updater`（发布阶段） |
| 打印 | WebView `window.print()` + 专用打印样式表 |
| PDF 导出 | 一期：打印对话框选择"另存为 PDF"；二期：Rust 侧调用 WebView2 `PrintToPdf`（Windows）/ WKWebView `createPDF`（macOS）实现无对话框导出 |

### 2.2 前端层

| 能力 | 方案 |
|---|---|
| 框架 | Vue 3（`<script setup>`）+ TypeScript |
| 构建 | Vite |
| 状态管理 | Pinia |
| 样式 | Tailwind CSS + CSS 变量（主题） |
| 图标 | `@iconify/vue`（Lucide 图标集） |
| 所见即所得编辑器 | `@milkdown/kit` + `@milkdown/vue` |
| 源码模式编辑器 | CodeMirror 6 + `@codemirror/lang-markdown` |
| Markdown 解析/序列化 | remark（unified）：`remark-parse`、`remark-gfm`、`remark-math`、`remark-stringify` |
| 代码高亮 | Shiki（WYSIWYG 代码块内）/ CodeMirror 自带（源码模式） |
| 数学公式 | KaTeX |
| Emoji | 短码输入规则（`:smile:`）+ `emoji-mart` 选择器 + 系统 Emoji 字体 |
| 目录 | 从 ProseMirror 文档模型提取标题节点，侧边栏实时更新 |

## 3. 架构设计

```
┌─────────────────────────────────────────────────────────┐
│                     Vue 3 应用层                         │
│  ┌──────────┐ ┌──────────┐ ┌──────────┐ ┌───────────┐   │
│  │ TabBar   │ │ Sidebar  │ │ Toolbar  │ │ StatusBar │   │
│  │ (多文档) │ │ (目录)   │ │ (格式)   │ │ (字数等)  │   │
│  └──────────┘ └──────────┘ └──────────┘ └───────────┘   │
│  ┌──────────────────────────────────────────────────┐   │
│  │ DocumentView（每个 Tab 一个实例）                  │   │
│  │   ├─ WysiwygEditor (Milkdown)   ←→ 切换            │   │
│  │   └─ SourceEditor  (CodeMirror 6)                  │   │
│  └──────────────────────────────────────────────────┘   │
├─────────────────────────────────────────────────────────┤
│                   Pinia Stores                           │
│   documents │ settings │ theme │ recentFiles             │
├─────────────────────────────────────────────────────────┤
│                   Services 层                            │
│   FileService │ ExportService │ MarkdownService │ ThemeService │
├─────────────────────────────────────────────────────────┤
│                 Tauri IPC (invoke / plugins)             │
├─────────────────────────────────────────────────────────┤
│                   Rust 侧 (src-tauri)                    │
│   文件系统 │ 对话框 │ 菜单 │ 打印/PDF │ 设置存储          │
└─────────────────────────────────────────────────────────┘
```

### 3.1 文档模型与"单一真相源"

每个打开的文档在 Pinia `documents` store 中保存：

```ts
interface Document {
  id: string
  filePath: string | null        // null 表示未保存的新建文档
  title: string
  originalText: string           // 打开时的原始 Markdown（用于保真与脏检查）
  markdown: string               // 当前 Markdown 文本（单一真相源）
  mode: 'wysiwyg' | 'source'
  isDirty: boolean
  cursor?: SerializedCursor      // 切换模式时尽量保留光标位置
  lastSavedAt?: number
}
```

**核心原则：Markdown 文本是唯一的真相源。** WYSIWYG 编辑器和源码编辑器都是它的视图：

- WYSIWYG 模式下，Milkdown 内部维护 ProseMirror 文档，通过 `listener` 插件在每次变更后（防抖 300ms）序列化回 `markdown`。
- 源码模式下，CodeMirror 直接编辑 `markdown`。
- 切换模式时，用当前 `markdown` 重新初始化目标编辑器。

### 3.2 Markdown 往返保真策略

这是 WYSIWYG Markdown 编辑器最大的质量风险，采取三层策略：

1. **未修改不重写**：保存时若 `isDirty === false`，直接写回 `originalText`，不经过序列化。
2. **统一序列化配置**：`remark-stringify` 固定配置（`bullet: '-'`、`emphasis: '*'`、`strong: '*'`、`fence: '```'`、`listItemIndent: 'one'`、`rule: '-'`），在设置页允许用户调整以匹配个人习惯。
3. **源码模式兜底**：用户可随时切到源码模式精确控制格式。

### 3.3 编辑器扩展架构（面向"后续方便扩展"）

**基座：Milkdown Crepe。** 实施时发现 Milkdown 官方的 Crepe 封装已经提供了设计中计划自研的大部分能力：
代码块（内嵌 CodeMirror + 语言选择 + 复制）、KaTeX 公式（行内 / 块级，点击编辑）、表格操作、
浮动格式工具栏、斜杠命令菜单、链接气泡、拖拽块手柄、占位提示。因此阶段二以 Crepe 为基座
（`src/editor/milkdown/createEditor.ts`），中文化其全部 UI 文案，并把配色变量映射到应用的设计变量上。

在 Crepe 之上，每种附加语法能力封装为一个 **Feature 模块**，统一放在 `src/editor/features/` 下：

```ts
// src/editor/features/types.ts
export interface EditorFeature {
  id: string                                           // 'emoji' | 'image' | 'wikilink' ...
  enabledByDefault: boolean
  setupMilkdown?: (editor: Editor, env: FeatureEnv) => void  // 注册节点/输入规则/插件/配置
  codemirror?: (env: FeatureEnv) => Extension[]        // 源码模式的语法高亮 / 补全
  printCss?: string                                    // 打印样式片段
}
```

```ts
// src/editor/features/index.ts
export const features: EditorFeature[] = [
  linkReferenceFeature, // [text][ref] / ![alt][ref] / [ref]: url 的 schema 与定义行视图
  footnoteFeature,      // 脚注跳转、悬浮预览、斜杠插入
  tocFeature,           // [TOC] 目录块
  imageFeature,         // 内联图片组件、本地路径解析、粘贴落盘（替代 Crepe ImageBlock，后者会丢失 alt）
  emojiFeature,         // :short_code: 自动替换 + 输入时候选面板
  searchFeature,        // 所见即所得模式查找 / 替换
  // 二期扩展点：wikilinkFeature、mermaidFeature、highlightFeature
]
```

编辑器初始化时遍历已启用的 feature 调用 `setupMilkdown`。新增一种语法 = 新增一个目录并追加到数组，不改动核心代码。

**为什么不用 Crepe 的 ImageBlock：** 它把 Markdown 图片的 alt 文本当作缩放比例存储并序列化（`![1.00](src)`），
会破坏用户原有的 alt 文本。本项目改用 `@milkdown/kit/component/image-inline` 的内联图片组件，alt / title 原样保留。

### 3.4 多 Tab 管理

- `documents` store 维护 `Document[]` 与 `activeId`。
- 每个 Tab 对应一个 `DocumentView` 组件实例，使用 `<KeepAlive>` 保持非激活 Tab 的编辑器状态，避免切换时重建（大文档重建成本高）。
- Tab 上限可配置（默认不限制），超过阈值时对最久未访问的 Tab 卸载编辑器实例、仅保留 `markdown` 文本。
- 关闭未保存 Tab 弹出"保存 / 不保存 / 取消"确认。
- 支持：拖拽排序、中键关闭、关闭其他、关闭右侧、`Ctrl+Tab` 切换、`Ctrl+W` 关闭。

### 3.5 主题系统

- `:root` 定义语义化 CSS 变量：`--bg`、`--fg`、`--bg-elevated`、`--border`、`--accent`、`--code-bg` 等。
- `[data-theme="dark"]` 覆盖一套深色值。
- Shiki 同时加载 `github-light` 与 `github-dark` 两套主题，用 CSS 变量切换（Shiki 的 dual-theme 模式）。
- KaTeX 使用 `currentColor`，自动跟随。
- 设置项：浅色 / 深色 / 跟随系统（通过 `matchMedia('(prefers-color-scheme: dark)')` 监听）。
- 打印时强制使用浅色主题。

### 3.6 图片处理

| 场景 | 处理 |
|---|---|
| 文档中的相对路径图片 | 相对于文档所在目录解析为绝对路径，再用 `convertFileSrc()` 生成可加载 URL；Markdown 文本中仍保留相对路径 |
| 绝对路径 / `file://` | 同上转换 |
| 网络图片 | 直接加载 |
| 粘贴剪贴板图片 | 写入 `<文档目录>/assets/<文档名>/<时间戳>.png`，插入相对路径；未保存的新文档先暂存内存，首次保存时落盘 |
| 拖入图片文件 | 可选"复制到 assets"或"引用原路径" |

### 3.7 打印与 PDF 导出

**一期（打印对话框方案）**
1. 文档区域切换到 `print` 渲染模式：隐藏 UI、强制浅色、应用 `@media print` 样式表。
2. 调用 `window.print()`。Windows 的 WebView2 弹出 Chromium 打印对话框，用户可选打印机或"另存为 PDF"。
3. 打印样式要点：`pre { page-break-inside: avoid }`、标题 `page-break-after: avoid`、表格 `thead { display: table-header-group }`、页边距 `@page { margin: 2cm }`、图片 `max-width: 100%`。

**二期（无对话框导出）**
- Windows：Rust 侧通过 `webview2-com` 调用 `ICoreWebView2_7::PrintToPdf`。
- macOS：通过 `objc2` 调用 `WKWebView.createPDF`。
- 封装为 Tauri 命令 `export_pdf(path, options)`，前端"导出 PDF"菜单直接调用，弹出保存对话框即可。

## 4. 项目结构

```
mdEdit/
├─ src/                          # 前端
│  ├─ main.ts
│  ├─ App.vue
│  ├─ components/
│  │  ├─ layout/                 # AppShell, TitleBar, TabBar, Sidebar, StatusBar
│  │  ├─ editor/                 # DocumentView, WysiwygEditor, SourceEditor, Toolbar, SlashMenu
│  │  ├─ dialogs/                # 未保存确认、设置、关于
│  │  └─ common/
│  ├─ editor/
│  │  ├─ features/               # 见 3.3，每个语法一个目录
│  │  │  ├─ types.ts
│  │  │  ├─ index.ts
│  │  │  ├─ gfm/
│  │  │  ├─ math/
│  │  │  ├─ footnote/
│  │  │  ├─ link-reference/
│  │  │  ├─ emoji/
│  │  │  ├─ code-block/
│  │  │  ├─ image/
│  │  │  └─ toc/
│  │  ├─ milkdown/               # Milkdown 编辑器工厂、主题、通用插件
│  │  ├─ codemirror/             # 源码编辑器工厂
│  │  └─ markdown/               # unified 处理器（parse / stringify）配置
│  ├─ stores/                    # Pinia: documents, settings, theme, recentFiles
│  ├─ services/                  # file, export, print, theme, shortcuts
│  ├─ styles/                    # tokens.css(变量), themes/, print.css, editor.css
│  └─ utils/
├─ src-tauri/                    # Rust
│  ├─ src/
│  │  ├─ main.rs
│  │  ├─ lib.rs
│  │  ├─ menu.rs                 # 原生菜单
│  │  └─ commands/               # 自定义命令（二期 PDF 等）
│  ├─ capabilities/              # 权限配置
│  ├─ tauri.conf.json
│  └─ Cargo.toml
├─ docs/
├─ package.json
└─ vite.config.ts
```

## 5. 功能明细与实现要点

### 5.1 所见即所得编辑元素

| 元素 | Milkdown 支持 | 额外工作 |
|---|---|---|
| 段落、标题 | commonmark 预设 | 标题级别快捷键 `Ctrl+1~6`、标题左侧级别标记 |
| 加粗、斜体、行内代码、删除线 | commonmark / gfm 预设 | 浮动工具栏 |
| 链接 | commonmark 预设 | 链接编辑气泡（URL、标题、打开外链） |
| 图片 | commonmark 预设 | 自定义节点视图：路径解析、粘贴落盘、尺寸调整、加载失败占位 |
| 引用 | commonmark 预设 | 嵌套引用 |
| 有序 / 无序列表 | commonmark 预设 | Tab / Shift+Tab 缩进 |
| 任务列表 | gfm 预设 | 点击复选框切换 |
| 代码块 | commonmark 预设 | 自定义节点视图：Shiki 高亮、语言选择下拉、复制按钮 |
| 表格 | gfm 预设 | 表格操作工具栏：增删行列、对齐、删除表格；Tab 键跳格 |
| 水平分割线 | commonmark 预设 | `---` 输入规则 |
| 公式（行内 / 块） | `@milkdown/plugin-math` | 块公式点击进入源码编辑，失焦渲染；错误提示 |
| 脚注 | **无** | 自定义 `footnoteReference` 与 `footnoteDefinition` 节点；remark-gfm 已能解析；定义区固定在文档底部渲染；悬浮预览 |
| 链接引用 `[text][ref]` | **部分** | remark 解析为 `linkReference` + `definition`；需自定义节点保留引用形式，否则序列化时退化为内联链接 |
| Emoji | 需自定义输入规则 | `:短码:` 自动替换；`:` 触发选择器；工具栏 Emoji 面板 |
| 目录 | **无** | `[TOC]` 占位节点（渲染为可折叠目录，不可编辑内部）+ 侧边栏大纲，点击跳转 |

### 5.2 基础功能

| 功能 | 快捷键 | 说明 |
|---|---|---|
| 新建 | `Ctrl+N` | 新 Tab，标题 "未命名-N" |
| 打开 | `Ctrl+O` | 支持多选；已打开的文件直接激活对应 Tab |
| 保存 | `Ctrl+S` | 新文档触发另存为 |
| 另存为 | `Ctrl+Shift+S` | |
| 关闭 Tab | `Ctrl+W` | 脏文档提示 |
| 打印 | `Ctrl+P` | |
| 导出 PDF | 菜单 | |
| 切换模式 | `Ctrl+/` | WYSIWYG ↔ 源码 |
| 切换主题 | 菜单 / 设置 | |
| 查找替换 | `Ctrl+F` / `Ctrl+H` | 两种模式都需支持 |
| 自动保存 | 设置项 | 可选，默认关闭 |
| 外部修改检测 | 自动 | 文件被外部修改时提示重新加载 |
| 拖拽打开 | 自动 | 拖 .md 文件到窗口 |
| 文件关联 | 安装时 | 双击 .md 用本程序打开（`tauri.conf.json` 的 `fileAssociations`） |
| 启动恢复 | 自动 | 记住上次打开的 Tab 列表 |

## 6. 开发阶段计划

### 阶段一：项目骨架（约 1 周）
- [ ] 初始化 Tauri 2 + Vue 3 + TS + Vite + Tailwind + Pinia
- [ ] 应用布局：标题栏、Tab 栏、侧边栏、编辑区、状态栏
- [ ] `documents` store 与多 Tab 逻辑（新建 / 切换 / 关闭 / 脏检查）
- [ ] 文件服务：打开 / 保存 / 另存为 / 拖拽打开 / 文件关联
- [ ] 原生菜单与快捷键
- [ ] 主题系统（浅色 / 深色 / 跟随系统）
- [ ] 源码模式（CodeMirror 6）先行接入，作为可用的基线编辑器

**阶段一完成标准**：可以作为一个多 Tab 的纯文本 Markdown 编辑器日常使用。

### 阶段二：所见即所得核心（约 3 周）
- [ ] Feature 扩展架构搭建
- [ ] 接入 Milkdown：commonmark + gfm
- [ ] 模式切换（保留光标位置）
- [ ] 代码块节点视图（Shiki、语言选择、复制）
- [ ] 公式（KaTeX）
- [ ] 图片节点视图与路径解析
- [ ] 浮动格式工具栏、斜杠命令菜单
- [ ] Emoji 输入与选择器
- [ ] 目录侧边栏

### 阶段三：所见即所得进阶（约 2 周）
- [ ] 脚注节点
- [ ] 链接引用节点
- [ ] 表格操作工具栏
- [ ] `[TOC]` 文内目录节点
- [ ] 图片粘贴落盘
- [ ] 往返保真测试集（收集真实 .md 文件做 round-trip 对比）
- [ ] 大文件（1 万行以上）性能测试与优化
- [ ] 查找替换

### 阶段四：打印与导出（约 1 周）
- [ ] 打印样式表
- [ ] 打印功能
- [ ] PDF 导出（打印对话框方案）
- [ ] Windows / macOS 双平台验证

### 阶段五：打磨与发布（约 1–2 周）
- [ ] 设置页（主题、字体、字号、序列化风格、自动保存）
- [ ] 最近文件、启动恢复、外部修改检测
- [ ] 错误边界与崩溃恢复（定期快照到本地）
- [ ] Windows 安装包（NSIS / MSI）、macOS DMG 与签名公证
- [ ] 自动更新

### 二期（待定）
- 无对话框 PDF 导出（原生 PrintToPdf）
- Android 适配（触摸交互、移动端工具栏）
- 扩展语法：wikilink、Mermaid、`==高亮==`
- 导出 HTML / DOCX

## 7. 风险与应对

| 风险 | 影响 | 应对 |
|---|---|---|
| Markdown 往返格式漂移 | 用户信任度 | 未修改不重写；可配置序列化风格；源码模式兜底；建立 round-trip 回归测试集 |
| 脚注 / 链接引用需自定义节点 | 阶段三工期 | 优先保证解析不丢失（即使只以只读方式渲染），编辑交互逐步完善 |
| Milkdown 版本迭代较快，API 变动 | 维护成本 | 锁定版本；Feature 层隔离 Milkdown API，便于升级 |
| WebView2 与 WKWebView 打印差异 | PDF 质量 | 打印样式用保守的 CSS；双平台各自验证；二期切原生 PDF API |
| 超大文档性能 | 卡顿 | 超过阈值（如 2 MB）默认以源码模式打开并提示 |
| 系统 Emoji 字体差异 | 显示不一致 | 一期接受系统字体；若需一致可打包 Noto Color Emoji |

## 8. 关键依赖版本（初始化时锁定）

实际安装版本：`@tauri-apps/cli 2.x`、`vue 3.5`、`vite 8`、`typescript 6`、`pinia 4`、`tailwindcss 4`、
`@milkdown/kit 7.23`、`@milkdown/crepe 7.23`、`@codemirror/* 6.x`、`katex 0.19`、`shiki 4`（已安装，暂未使用，代码块高亮由 Crepe 内嵌 CodeMirror 承担）。

```
tauri                 ^2.x
@tauri-apps/api       ^2.x
vue                   ^3.5
vite                  ^6 / ^7
typescript            ^5.x
pinia                 ^3.x
tailwindcss           ^4.x
@milkdown/kit         ^7.x
@milkdown/vue         ^7.x
@codemirror/*         ^6.x
shiki                 ^3.x
katex                 ^0.16
unified / remark-*    与 Milkdown 内置版本对齐
```

## 9. 进度记录

### 阶段一（2026-11-02 完成）

骨架、多 Tab、文件操作、原生中文菜单、快捷键、主题、源码模式编辑器、大纲侧边栏、状态栏、会话恢复、外部修改检测、CRLF / BOM 保留。

**实施时的调整**
- Windows 上原生菜单加速键与 WebView 的 keydown 会对同一按键各触发一次，因此非 macOS 平台的菜单只把快捷键文字追加到标签上显示，实际按键由前端统一处理（`src-tauri/src/menu.rs`）。
- `Ctrl+/` 切换模式时同时把该模式记为之后打开文档的默认模式。

### 阶段二（2026-11-02 完成）

所见即所得编辑器基于 Crepe 接入，验证通过的元素：标题、段落、加粗 / 斜体 / 删除线 / 行内代码、链接（气泡编辑）、有序 / 无序 / 任务列表、引用、代码块（语言选择、复制、CodeMirror 高亮）、表格（工具栏增删行列）、分割线、行内 / 块级公式（KaTeX，块公式源码 + 预览）、脚注（只读渲染）、本地相对路径图片、Emoji 短码与候选面板、斜杠菜单、浮动工具栏、大纲点击跳转、深色 / 浅色主题跟随。

**往返保真现状**（用 `docs/sample.md` 在所见即所得模式下做一处修改后保存，与原文 diff）
- 已通过 `remarkStringifyOptionsCtx` 与 `remarkGFMPlugin.options` 固定序列化风格：`-` 列表、`---` 分割线、`*` 强调、不对齐表格分隔符。列表、分割线、强调、代码块、公式、脚注、图片均与原文一致。
- 表格分隔行 `|:-----|` 会规范化为 `| :- |`（语义相同）。
- **待阶段三解决**：引用式链接 `[text][ref]` 被转义为纯文本 `\[text]\[ref]`；紧跟在脚注定义后、没有空行分隔的 `[ref]: url` 定义行会被并入脚注定义。
- 编辑器引入"序列化基线"：打开文档后若用户撤销回到初始状态，保存时写回原文而非重新序列化的文本。

**已知限制**
- 所见即所得模式下的查找 / 替换尚未实现（提示切换到源码模式）。
- 未保存的新文档中粘贴图片暂以 blob URL 内存保存，首次保存时落盘的逻辑在阶段三补齐。
- Tab 切换时所见即所得编辑器实例常驻内存（`v-show`），大量 Tab 时的内存回收策略留待阶段三性能测试后决定。

### 阶段三（2026-11-02 完成）

新增 Feature 模块（`src/editor/features/`）：
- **link-reference**：移除 Milkdown 默认的 `remark-inline-links`，补上 `link_reference` 标记、`image_reference` 节点和 `definition` 块节点。`[文本][ref]`、`[文本][]`、`[文本]`、`![alt][ref]`、`[ref]: url "title"` 全部原样往返；定义行渲染为可直接编辑 URL / 标题的一行；找不到定义的引用以警告色虚线标出。
- **footnote**：点击脚注引用跳到定义、点击定义标签跳回引用、悬浮预览定义内容；斜杠菜单"脚注"自动编号并在文末追加定义。
- **toc**：单独成段的 `[TOC]` / `[[toc]]` 渲染为随文档实时更新的目录块，点击条目跳转，序列化写回 `[TOC]`；斜杠菜单"目录"可插入。
- **search**：所见即所得模式的查找 / 替换（`prosemirror-search`），支持大小写、全字、正则，Ctrl+F / Ctrl+H 打开面板，Enter / Shift+Enter 跳转，Esc 关闭。

其他：
- 序列化配置抽到 `src/editor/milkdown/configure.ts`，交互式编辑器与无界面编辑器（`headless.ts`，基于 `CrepeBuilder`）共用。新增 `resourceLink: false`（文本与地址相同的链接写回 `<url>` 自动链接形式）和自定义硬换行 handler（行尾两空格而非反斜杠）。
- 未保存的新文档中粘贴的图片先以 blob URL 占位并登记，首次保存（有了路径）时写入 `assets/` 并替换引用（`services/images.ts` 的 `flushPendingImages`）。
- 大文件：打开时超过 `settings.largeFileLines`（默认 5000 行）的文件自动用源码模式并提示，可手动切换。
- 列表项行高与正文对齐，代码块容器样式收紧。

**测试**（`npm test`，vitest + happy-dom）
- `tests/roundtrip.test.ts`：`tests/fixtures/*.md` 六个夹具（基础语法、代码 / 表格 / 公式、脚注与各类引用、图片与 Emoji、边界情况、TOC）经 解析 → 序列化 后与原文逐字节一致。
- `tests/search.test.ts`：匹配计数、全部替换、大小写 / 正则。
- `tests/perf.test.ts`：约 1 万行混合内容文档，无界面环境下解析 1.4 s、序列化 0.2 s。

**往返保真结论**：已知且接受的规范化只剩两类——表格分隔行 `|:-----|` 写回为 `| :- |`，以及行中无需转义的 `\#`、`1\.` 去掉反斜杠；两者语义均不变。

**已知限制**
- 定义行（`[ref]: url`）的 label 不能在所见即所得模式下改名，需到源码模式。
- 开发期间 Vite 热更新在连续改动多个编辑器模块时会出现"xxx is not defined"的瞬时初始化错误并自动回退到源码模式，重启 `tauri dev` 即恢复；生产构建不受影响。

### 阶段四（2026-11-02 完成，待真机核对）

**静态渲染服务** `src/editor/markdown/render.ts`：独立于 ProseMirror 的 Markdown → HTML 管线
（remark-parse + gfm + math → rehype + katex + raw → stringify），与编辑器共享同一套语法范围：
脚注、任务列表、表格、公式、`[TOC]`（展开为带锚点的标题列表）、标题自动生成 id、图片相对路径解析。
代码高亮用 Shiki 的纯 JS 正则引擎（不依赖 WASM，WebView 与测试环境行为一致），语言按需加载，未知语言回退为纯文本。

**打印** `src/services/export.ts`：渲染结果放入隐藏的 `#print-root`，`@media print` 下隐藏 `#app` 只打印它，
强制浅色；`print.css` 处理页边距（20mm × 18mm）、标题后不分页、代码块 / 图片 / 表格行内不分页、表头重复、孤行寡行控制。
等待图片加载完成后再调用 `window.print()`，打印结束（`afterprint`）后清理并恢复窗口标题。

**导出**：
- 导出 PDF：一期复用打印流程，提示用户在打印对话框选择"另存为 PDF"（Windows WebView2 / macOS 均内置）。二期切换到 Rust 侧原生 `PrintToPdf` 实现无对话框导出。
- 导出 HTML（新增菜单项）：生成内嵌 KaTeX 与排版样式的独立 HTML 文件，可直接用浏览器打开或分享。

**列表对齐修正**（用户反馈）：Crepe 的列表项组件给标记容器固定了 32px 高度并垂直居中，而正文行高是 `1.75 × 字号 ≈ 28px`，
导致数字 / 圆点 / 复选框比首行文字偏高。现改为标记容器高度 = 一行正文高度（`calc(var(--crepe-base-font-size) * 1.75)`），
内容居中，并去掉嵌套列表的额外左内边距，使子列表标记对齐到父级文字起点。

**测试**：`tests/render.test.ts` 覆盖完整示例文档渲染、`[TOC]` 展开与重名标题锚点、代码高亮与未知语言回退。全部 12 个测试通过。

**待真机核对**（编码期间用户屏幕锁定，未能截图）：
1. 列表标记与文字是否已对齐（无序 / 有序 / 任务列表 / 嵌套）。
2. Ctrl+P 打印预览的分页与排版效果，"另存为 PDF" 输出。
3. "导出为 HTML" 生成的文件在浏览器中的显示。

**阶段四真机核对结果（2026-11-03）**：列表对齐已修正。排查发现 Crepe 列表项内部还有一层
`div.content-dom` 包裹段落，之前的选择器 `.children > p` 没命中，段落仍带 Crepe 默认的 `padding: 4px` 与应用的 `margin: 0.6em`；
修正选择器后标记容器与首行段落的 top / height 完全一致（通过临时注入的布局探针验证，探针已移除）。

### 阶段五（2026-11-03 完成）

- **设置对话框**（`Ctrl+,` / 文件 → 设置）：主题、编辑器字号、侧边栏、新文档默认模式、源码模式自动换行、大文件阈值、自动保存间隔、启动恢复会话、清空最近文件。所有设置即时生效并持久化。
- **最近文件面板**（`Ctrl+Shift+O` / 文件 → 最近打开）：可搜索、键盘上下选择、Enter 打开。原计划用原生子菜单，Tauri 2 动态更新菜单项需要在 Rust 侧维护状态且各平台行为不一，改用前端面板更简单一致。
- **自动保存**：可选 5 秒 / 30 秒 / 2 分钟，只对已有路径的脏文档生效。
- **崩溃恢复**（`services/recovery.ts`）：脏文档每 10 秒快照到应用数据目录 `drafts/`，保存或关闭后清除；下次启动若发现残留快照，提示"恢复 / 丢弃"。有路径的文档恢复到原文件 Tab，原文件已不存在或本就是新文档的恢复为"（已恢复）"未命名文档。
- **Windows 安装包**：`npm run tauri build` 产出 `src-tauri/target/release/bundle/nsis/mdEdit_0.1.0_x64-setup.exe`（4.99 MB，按机器安装、安装时请求管理员权限、简体中文界面，可选择任意安装目录），安装脚本包含 `.md` / `.markdown` 文件关联与"用 mdEdit 打开"右键项；release 可执行文件已验证可独立启动并通过命令行参数打开文件。macOS 打包需在 macOS 上执行 `npm run tauri build`，配置已就绪（`icon.icns` 存在），签名与公证待有开发者账号后补充。
- 自动更新（`tauri-plugin-updater`）需要发布服务器与签名密钥，留待有发布渠道时接入。

### 一期总结

| 需求 | 状态 |
|---|---|
| 1. 解析并还原 Markdown 格式 | 完成；六组往返保真夹具逐字节一致 |
| 2. 所见即所得编辑（全部列举元素） | 完成；加粗 / 斜体 / 代码块 / 链接 / 引用 / 有序无序列表 / 任务列表 / 段落 / 标题 / 图片 / 脚注 / 链接引用 / 分割线 / 表格 / 公式块 / 目录 |
| 3. 导出 PDF | 完成（打印对话框方案）；另提供导出 HTML |
| 4. 新建 / 另存为 / 打开 / 打印 | 完成 |
| 5. 多文件多 Tab | 完成 |
| 6. 深色 / 浅色主题 | 完成（含跟随系统） |
| 7. Emoji | 完成（短码替换 + 候选面板） |
| Windows 桌面客户端 | 完成，NSIS 安装包 |
| 后续可打包 macOS / Android | Tauri 2 配置就绪，需在对应平台执行构建 |

**二期候选**：无对话框 PDF 导出（原生 PrintToPdf）、Android 适配、wikilink / Mermaid / 高亮语法、自动更新、macOS 签名公证、设置页中的序列化风格选项。

### 发布后修复（2026-11-03）

- **安装包无法写入 Program Files**：安装模式原为 `currentUser`（不请求管理员权限），改为 `perMachine`，安装时弹 UAC，可选任意目录。
- **打开文件后界面空白（生产构建）**：根因是启动流程 `bootstrap()` 中的草稿恢复会弹出确认对话框并等待用户作答，而 `App.vue` 把包括对话框在内的整个界面都放在 `v-if="ready"` 之后、`ready` 又要等 `bootstrap()` 结束——对话框永远渲染不出来，启动流程永远等不到答案，页面一直空白。开发环境下因为没有残留草稿所以没触发。修复：对话框 / 提示组件移到 `ready` 门控之外始终挂载；`bootstrap()` 加 try/catch，任何启动错误都显示在界面上而不是静默卡死；窗口在启动期间显示"正在启动…"。
- **多次双击 .md 文件会开多个窗口**：接入 `tauri-plugin-single-instance`，第二个实例把文件路径通过 `open-files` 事件转发给已运行实例后退出，已运行实例在新 Tab 中打开并把窗口置前。
- **表格分隔行**：`tablePipeAlign: false` 时 markdown-table 只输出单个连字符 `| - |`，与绝大多数文档的 `| --- |` 写法不一致，造成保存后 diff 噪音。序列化后统一把最小形式扩成三连字符（`normalizeTableDelimiters`），对齐符位置保持不变。
- **真实文档冒烟测试**：新增 `tests/smoke.test.ts`，`tests/samples/*.md` 中的真实文档只要求能加载并产出完整 Markdown，不要求逐字节往返（真实文档常有表格列数不齐等宽松写法，往返后会被规范化）。
- 生产构建保留 `devtools` 特性（右键 → 检查 / F12），便于用户反馈问题时排查。
- **表格单元格自动换行**（用户反馈）：原先 prosemirror-tables 的 `table-layout: fixed` + 每列 100px 最小宽度，长文本会把表格撑出正文并出现横向滚动。改为 `table-layout: auto`（列宽随内容分配，短列窄、长列宽）、整体 `max-width: 100%`、单元格 `overflow-wrap: break-word`（只有单个词 / 无标点连续中文超过列宽时才断开，短词不拆）、链接和行内代码 `overflow-wrap: anywhere`（长 URL 可在任意位置断开）。用户手动拖动过列宽的表格（存在 `colgroup` 宽度）切回固定布局以尊重用户设定。打印 / 导出 HTML 同步调整。
- **表格"路径"列跨列显示**（用户反馈，接口一览类表格）：纯 CSS 方案不够——浏览器自动布局以"最长不可断串"决定列的最小宽度，一列 API 路径会挤垮其他列或溢出到邻列；而 Crepe 的表格组件又不渲染 `colgroup`。新增 `features/table-layout`：按各列内容量（取 75 分位、表头作下限、裁剪到 [8, 32] 半角字符区间）计算百分比列宽，自建 `<colgroup>` 写入，表格固定布局 + 单元格 `overflow-wrap: anywhere`，长路径在列内断行，短列保持一行。用户手动拖过列宽（`colwidth`）的表格不干预。排查时注意 Crepe 表格 DOM 里还有一个 `drag-preview` 用的 table，要通过 `tbody.content-dom` 找到承载内容的那个。
- **大纲点击定位不准**（用户反馈）：两个原因。其一，文末的标题下方内容不足一屏，滚动条已到底仍无法把标题推到顶部——正文底部内边距由 `50vh` 改为 `calc(100vh - 160px)`。其二，代码块（CodeMirror）、表格列宽、KaTeX、图片在首帧之后才完成测量，一次性 `scrollIntoView` 后目标会漂移——新增 `editor/milkdown/scroll.ts` 的 `scrollNodeToTop`：逐帧校正直到目标位置连续 6 帧稳定（最长 800ms），用户一旦滚轮 / 点击 / 按键立即停止。大纲侧边栏与 `[TOC]` 块共用。
- **代码块上方空白过大**：之前以为 Crepe 的工具条是绝对定位，给容器留了 36px 上内边距，实际工具条在正常文档流中，造成双倍空白。容器上内边距改为 4px，工具条高度 24px，CodeMirror 内容区上下 2px / 6px。
- **大纲中的 HTML 实体**：标题文本里的 `&#x20;`、`&amp;` 等在侧边栏原样显示，`extractOutline` 增加实体解码与内联 HTML 标签剥离。
- `file_args` 支持相对路径（按进程 / 转发方的 cwd 解析），命令行 `mdedit docs\sample.md` 也能打开。

### 0.1.2（2026-12-01）

- **应用图标**：换成用户提供的"H — Red Bridge"（黑色圆角底、红色 H、白色斜桥）。源文件保存在 `src-tauri/app-icon.svg`，全套尺寸由 `npx tauri icon src-tauri/app-icon.svg` 生成；`icons/icon.ico` 直接使用用户提供的 7 尺寸 ICO。安装程序自身的图标需单独配置 `bundle.windows.nsis.installerIcon`，否则是 NSIS 默认图标。

### 0.1.3（2026-12-01）界面多语言

- **语言**：简体中文 / English，首次启动跟随系统语言（前端 `navigator.language`，Rust 侧 `sys-locale`），之后记在设置里。入口：视图 → 语言，设置 → 外观 → 语言。
- **前端**：`src/i18n` 自带一个轻量实现（响应式 `locale` + `t(key, params)`），没有引入 vue-i18n——服务层、编辑器 feature 等非组件代码也要取文案，一个普通函数最省事。`en.ts` 的类型是 `Record<keyof typeof zh, string>`，缺键直接编译不过；`tests/i18n.test.ts` 再检查两边占位符一致、英文里没有残留中文。约 170 条文案。
- **原生菜单**：`menu.rs` 的 `build(app, lang)` 按语言生成；前端在语言变化时调用 `set_menu_language` 命令重建。启动时 Rust 直接读 plugin-store 的 `settings.json` 取已保存的语言，菜单在页面加载前就是对的，不会先中文再跳成英文。语言子菜单用勾选项标出当前语言，名称始终用各自的语言书写。
- **编辑器内的文字**：斜杠菜单、浮动工具栏、占位提示、代码块按钮等是 Crepe 在创建编辑器时固化的，无法事后改。`DocumentView` 给两个编辑器组件加了 `:key="locale"`，切换语言时重建；未保存的修改经由 store 保留（已验证两种模式下都不丢，也不会把未修改的文档误标为已修改）。源码模式 CodeMirror 的查找面板通过 `EditorState.phrases` 提供中文。
- **不翻译的部分**：文档内容本身；Emoji 短码；新建文档的默认标题在创建时按当时的语言取一次（"未命名-1" / "Untitled-1"），之后不随语言切换改名。
- **验证方式**：`scripts/verify/`——用独立应用标识启动开发版实例、窗口放屏幕外，通过 WebView2 远程调试端口执行脚本和截图，原生菜单文字用 Win32 `GetMenuString` 读取。全程不抢焦点、不模拟键鼠，用户在用电脑时也能做。

### 0.1.4（2026-12-01）升级后图标不刷新

**现象**：0.1.2 换了图标，用户覆盖安装后桌面快捷方式和任务栏仍显示旧图标。

**排查结论**：安装本身没有问题——已安装的 exe 内嵌的是新图标，运行中的窗口报告的小图标也是新的。问题在显示层：
- 桌面 / 开始菜单快捷方式的图标由资源管理器从图标缓存取，缓存按路径索引；覆盖安装路径不变，缓存不失效。
- 任务栏按钮要的是窗口大图标（`ICON_BIG`）。Tauri 只设置小图标，Windows 拿不到大图标就退回去查同一份缓存。

**修复**
- `src-tauri/src/taskbar_icon.rs`：启动时从本程序资源（`WINDOWS_APP_ICON_RESOURCE_ID`）按系统大图标尺寸加载图标，`WM_SETICON(ICON_BIG)` 设给主窗口。任务栏不再经过缓存。
- `src-tauri/windows/hooks.nsh`（通过 `bundle.windows.nsis.installerHooks` 接入）：安装 / 卸载结束时调用 `SHChangeNotify(SHCNE_ASSOCCHANGED, SHCNF_IDLIST | SHCNF_FLUSH)` 让资源管理器重建图标缓存。Tauri 的安装模板里定义了做这件事的宏，但从未调用。

**哪种通知有效（实测，Windows 11）**：在桌面放一个临时快捷方式指向测试 exe，原地覆盖 exe 后分别发通知并截取桌面图层比对——
覆盖后不通知：不变；对 exe 和 .lnk 发 `SHCNE_UPDATEITEM`：**不变**；发 `SHCNE_ASSOCCHANGED`：立即刷新。所以钩子用的是后者。

**验证**：开发版实例的窗口 `ICON_BIG` 为 64×64 的新图标，同时运行的已安装 0.1.3 该项为空；安装脚本中钩子位于创建快捷方式之后。未执行安装程序本身。
