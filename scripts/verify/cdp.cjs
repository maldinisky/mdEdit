// 通过 WebView2 的远程调试端口驱动正在运行的应用：执行脚本、截图。
// 不需要窗口在前台，也不占用键盘鼠标。配合 scripts/verify/README.md 使用。
//
//   node scripts/verify/cdp.cjs eval "<js 表达式>"
//   node scripts/verify/cdp.cjs shot <输出.png>
const fs = require("fs");

const port = process.env.CDP_PORT || 9333;

async function pageTarget() {
  const list = await (await fetch(`http://127.0.0.1:${port}/json`)).json();
  const page = list.find((t) => t.type === "page");
  if (!page) throw new Error("no page target on port " + port);
  return page;
}

function connect(url) {
  return new Promise((resolve, reject) => {
    const ws = new WebSocket(url);
    ws.onopen = () => resolve(ws);
    ws.onerror = (e) => reject(new Error("websocket error: " + (e.message || "")));
  });
}

let seq = 0;
function send(ws, method, params = {}) {
  return new Promise((resolve, reject) => {
    const id = ++seq;
    const onMessage = (ev) => {
      const msg = JSON.parse(ev.data);
      if (msg.id !== id) return;
      ws.removeEventListener("message", onMessage);
      if (msg.error) reject(new Error(msg.error.message));
      else resolve(msg.result);
    };
    ws.addEventListener("message", onMessage);
    ws.send(JSON.stringify({ id, method, params }));
  });
}

(async () => {
  const [cmd, arg] = process.argv.slice(2);
  const ws = await connect((await pageTarget()).webSocketDebuggerUrl);
  try {
    if (cmd === "eval") {
      const r = await send(ws, "Runtime.evaluate", { expression: arg, awaitPromise: true, returnByValue: true });
      if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description || r.exceptionDetails.text);
      const v = r.result.value;
      console.log(typeof v === "string" ? v : JSON.stringify(v, null, 2));
    } else if (cmd === "shot") {
      const r = await send(ws, "Page.captureScreenshot", { format: "png" });
      fs.writeFileSync(arg, Buffer.from(r.data, "base64"));
      console.log("saved " + arg);
    } else {
      throw new Error("usage: cdp.cjs eval <js> | shot <file.png>");
    }
  } finally {
    ws.close();
  }
})().catch((err) => {
  console.error(String(err.message || err));
  process.exit(1);
});
