# mdEdit

所见即所得 Markdown 桌面编辑器，基于 Tauri 2 + Vue 3 + TypeScript。

技术方案与开发计划见 [docs/TECHNICAL_DESIGN.md](docs/TECHNICAL_DESIGN.md)。

## 环境要求

- Node.js 20+
- Rust stable（通过 [rustup](https://rustup.rs) 安装）
- Windows：Visual Studio Build Tools（"使用 C++ 的桌面开发"工作负载）+ WebView2 运行时
- macOS：Xcode Command Line Tools

## 开发

```bash
npm install
npm run tauri dev       # 启动桌面应用（含热更新）
npm run dev             # 仅启动前端，在浏览器中预览（文件系统功能不可用）
```

## 测试

```bash
npm test                # vitest：往返保真夹具、查找替换、静态渲染、性能
```

## 构建

```bash
npm run tauri build     # Windows 产出 src-tauri/target/release/bundle/nsis/mdEdit_<版本>_x64-setup.exe
```

安装包按机器安装（需要管理员权限，可选任意目录），自动注册 `.md` / `.markdown` 文件关联。macOS 需在 macOS 上执行同一命令。

## 界面语言

支持简体中文和 English，首次启动跟随系统语言。切换入口：视图 → 语言，或设置（Ctrl+,）→ 外观 → 语言。切换即时生效，包括原生菜单。

文案集中在 `src/i18n/zh.ts` 与 `src/i18n/en.ts`；新增文案先在 `zh.ts` 加键，`en.ts` 会因类型约束报错直到补齐。原生菜单的文字在 `src-tauri/src/menu.rs`。`node scripts/find-cjk.cjs` 可检查是否有遗漏未翻译的硬编码中文。

## 快捷键

| 操作 | 快捷键 |
|---|---|
| 新建 / 打开 / 最近打开 | Ctrl+N / Ctrl+O / Ctrl+Shift+O |
| 保存 / 另存为 / 全部保存 | Ctrl+S / Ctrl+Shift+S / Ctrl+Alt+S |
| 关闭标签页 / 切换标签页 | Ctrl+W / Ctrl+Tab |
| 切换 所见即所得 ↔ 源码 | Ctrl+/ |
| 查找 / 替换 | Ctrl+F / Ctrl+H |
| 打印（含另存为 PDF） | Ctrl+P |
| 侧边栏 / 设置 | Ctrl+B / Ctrl+, |
| 插入块（所见即所得） | 输入 `/` |
| Emoji | 输入 `:smile:` 或 `:` 后选择 |

## 目录结构

```
src/                 前端（Vue 3）
  components/        布局、编辑器、对话框组件
  editor/            编辑器内核：codemirror/（源码模式）、markdown/（解析工具）、features/（语法扩展，阶段二）
  services/          文件、菜单动作、应用启动、持久化
  stores/            Pinia：documents、settings、ui
  styles/            设计变量与全局样式
src-tauri/           Rust 侧（Tauri）
  src/menu.rs        原生菜单
docs/                设计文档与示例
```

## 推荐 IDE

[VS Code](https://code.visualstudio.com/) + [Vue - Official](https://marketplace.visualstudio.com/items?itemName=Vue.volar) + [Tauri](https://marketplace.visualstudio.com/items?itemName=tauri-apps.tauri-vscode) + [rust-analyzer](https://marketplace.visualstudio.com/items?itemName=rust-lang.rust-analyzer)
