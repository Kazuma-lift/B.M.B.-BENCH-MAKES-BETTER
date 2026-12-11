import { spawn } from "node:child_process";

const chromePath = "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome";
const port = 9223;
const pageUrl = "http://127.0.0.1:8766/tests/tracking-check.html";
const profile = "/tmp/bench-chrome-profile-3";

const chrome = spawn(chromePath, [
  "--headless=new",
  "--disable-gpu",
  "--no-first-run",
  "--disable-extensions",
  `--remote-debugging-port=${port}`,
  `--user-data-dir=${profile}`,
  pageUrl,
], { stdio: "ignore" });

function stopChrome() {
  chrome.kill("SIGKILL");
}

async function waitForJsonList() {
  const deadline = Date.now() + 15000;
  while (Date.now() < deadline) {
    try {
      const response = await fetch(`http://127.0.0.1:${port}/json/list`);
      if (response.ok) return response.json();
    } catch {
      await new Promise((resolve) => setTimeout(resolve, 200));
    }
  }
  throw new Error("Chrome のデバッグポートが開きませんでした");
}

const targets = await waitForJsonList();
console.log(targets.map((target) => `${target.type} ${target.url}`).join("\n"));
const page = targets.find((target) => target.url.includes("tracking-check.html")) ?? targets.find((target) => target.type === "page");
if (!page?.webSocketDebuggerUrl) {
  stopChrome();
  throw new Error("検証ページのタブが見つかりませんでした");
}

const socket = new WebSocket(page.webSocketDebuggerUrl);
await new Promise((resolve, reject) => {
  socket.addEventListener("open", resolve, { once: true });
  socket.addEventListener("error", reject, { once: true });
});

let messageId = 0;
function evaluate(expression, awaitPromise = false, timeoutMs = 5000) {
  const id = ++messageId;
  return new Promise((resolve, reject) => {
    const timeout = setTimeout(() => {
      socket.removeEventListener("message", onMessage);
      reject(new Error("評価がタイムアウトしました"));
    }, timeoutMs);
    const onMessage = (event) => {
      const payload = JSON.parse(event.data);
      if (payload.id !== id) return;
      clearTimeout(timeout);
      socket.removeEventListener("message", onMessage);
      if (payload.error) {
        reject(new Error(payload.error.message));
        return;
      }
      resolve(payload.result?.result?.value);
    };
    socket.addEventListener("message", onMessage);
    socket.send(JSON.stringify({
      id,
      method: "Runtime.evaluate",
      params: { expression, awaitPromise, returnByValue: true },
    }));
  });
}

let text = "running";
try {
  console.log("sum", await evaluate("1+1", false, 5000));
  const probeDeadline = Date.now() + 45000;
  while (text === "running" && Date.now() < probeDeadline) {
    await new Promise((resolve) => setTimeout(resolve, 500));
    text = await evaluate("document.querySelector('#result')?.textContent ?? ''", false, 5000);
  }
  console.log(text);
} finally {
  socket.close();
  stopChrome();
}
console.log(text);
if (!text || text === "running") process.exit(1);
const report = JSON.parse(text);
if (report.error || report.visiblePassed !== true) process.exit(1);
