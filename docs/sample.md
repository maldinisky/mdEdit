# mdEdit 功能示例

这是一个用于测试 **mdEdit** 的示例文档，覆盖了常见的 Markdown 语法。

## 文本格式

支持 **加粗**、*斜体*、~~删除线~~、`行内代码` 以及 [链接](https://tauri.app "Tauri 官网")。

Emoji 短码 :smile: :rocket: 与直接输入的 🎉 都可以显示。

## 列表

### 无序列表

- 第一项
- 第二项
  - 嵌套项
  - 另一个嵌套项
- 第三项

### 有序列表

1. 安装依赖
2. 启动开发服务器
3. 开始编辑

### 任务列表

- [x] 项目骨架
- [x] 多 Tab 管理
- [ ] 所见即所得编辑器
- [ ] PDF 导出

## 引用

> 所见即所得（WYSIWYG）是 "What You See Is What You Get" 的缩写。
>
> — 维基百科

## 代码块

```typescript
export function greet(name: string): string {
  return `Hello, ${name}!`;
}
```

```rust
fn main() {
    println!("Hello from Tauri!");
}
```

## 表格

| 功能 | 状态 | 阶段 |
|:-----|:----:|-----:|
| 源码模式 | ✅ | 一 |
| 所见即所得 | 🚧 | 二 |
| PDF 导出 | ⏳ | 四 |

## 数学公式

行内公式 $E = mc^2$ 与块级公式：

$$
\int_{-\infty}^{\infty} e^{-x^2} \, dx = \sqrt{\pi}
$$

## 脚注与引用链接

这里有一个脚注[^1]，还有一个引用式链接 [Vue 官网][vue]。

[^1]: 这是脚注的内容。

[vue]: https://vuejs.org "Vue.js"

## 图片

![Tauri Logo](assets/logo.png "本地图片")

---

## 结尾

水平分割线上方是正文，这里是文档结尾。
