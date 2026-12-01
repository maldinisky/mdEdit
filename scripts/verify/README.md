# 界面验证工具

在不抢焦点、不占用键鼠的前提下检查正在运行的应用：用独立的应用标识启动一个开发版实例
（与已安装的 mdEdit 互不干扰，数据目录是 `%APPDATA%\com.mdedit.verify`），窗口放在所有显示器之外（坐标 30000,30000；注意多显示器时较小的坐标可能落在副屏上），
通过 WebView2 的远程调试端口读取界面状态和截图。

```bash
# 1. 启动（Git Bash）
WEBVIEW2_ADDITIONAL_BROWSER_ARGUMENTS="--remote-debugging-port=9333" \
  npx tauri dev --config scripts/verify/tauri.verify.conf.json

# 2. 在页面里执行脚本 / 截图
node scripts/verify/cdp.cjs eval "document.title"
node scripts/verify/cdp.cjs shot out.png

# 3. 读取原生菜单的文字（菜单不在 WebView 里，走 Win32 接口）
powershell -ExecutionPolicy Bypass -File scripts/verify/menu.ps1
```

取 Pinia store 的写法（开发版和正式版都可用）：

```js
document.querySelector("#app").__vue_app__.config.globalProperties.$pinia._s.get("settings")
```

注意：窗口在屏幕外时，代码块等懒加载的节点停留在占位状态，要检查它们需要先滚动到可见或把窗口移回屏幕内。

`scripts/find-cjk.cjs` 用来检查前端源码里是否还有未走 `t()` 的中文文案。
