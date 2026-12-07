import fs from "node:fs/promises";
import { fileURLToPath } from "node:url";

const HOST = "http://127.0.0.1:9222";
const PAGE_URL = "http://localhost:8000/";
const OUT = fileURLToPath(new URL("./", import.meta.url));
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const targets = await fetch(`${HOST}/json/list`).then((r) => r.json());
const target = targets.find((t) => t.type === "page");
if (!target) throw new Error("No page target");
const ws = new WebSocket(target.webSocketDebuggerUrl);
await new Promise((res, rej) => {
  ws.addEventListener("open", res, { once: true });
  ws.addEventListener("error", rej, { once: true });
});

let id = 0;
const pending = new Map();
ws.addEventListener("message", (e) => {
  const m = JSON.parse(e.data);
  if (!m.id) return;
  const h = pending.get(m.id);
  if (!h) return;
  pending.delete(m.id);
  m.error ? h.reject(new Error(JSON.stringify(m.error))) : h.resolve(m.result);
});
const send = (method, params = {}) =>
  new Promise((resolve, reject) => {
    const n = ++id;
    pending.set(n, { resolve, reject });
    ws.send(JSON.stringify({ id: n, method, params }));
  });
const evaluate = (expression) =>
  send("Runtime.evaluate", { expression, returnByValue: true, awaitPromise: true });

await send("Page.enable");
await send("Runtime.enable");
await send("Network.setCacheDisabled", { cacheDisabled: true });

const viewports = [
  ["1920", 1920, 1080],
  ["1440", 1440, 1000],
  ["1366", 1366, 768],
  ["1024", 1024, 768],
  ["768", 768, 1024],
  ["390", 390, 844],
  ["320", 320, 568],
];

for (const [label, width, height] of viewports) {
  await send("Emulation.setDeviceMetricsOverride", {
    width,
    height,
    deviceScaleFactor: 1,
    mobile: width < 1024,
    screenWidth: width,
    screenHeight: height,
  });
  await send("Page.navigate", { url: PAGE_URL + "?cover=" + Date.now() });
  await sleep(2100);
  await evaluate(`
    (async () => {
      document.documentElement.style.scrollBehavior = 'auto';
      window.scrollTo(0, 0);
      await document.fonts.ready;
      await new Promise((r) => setTimeout(r, 400));
      return true;
    })()
  `);
  const shot = await send("Page.captureScreenshot", {
    format: "png",
    fromSurface: true,
    captureBeyondViewport: false,
  });
  const path = `${OUT}cover-${label}.png`;
  await fs.writeFile(path, Buffer.from(shot.data, "base64"));
  console.log(path);
}

ws.close();
