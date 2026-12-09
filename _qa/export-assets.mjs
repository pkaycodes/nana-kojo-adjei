import fs from "node:fs/promises";
import { fileURLToPath } from "node:url";

const HOST = "http://127.0.0.1:9222";
const OUT = fileURLToPath(new URL("../assets/", import.meta.url));
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

const targets = await fetch(`${HOST}/json/list`).then((r) => r.json());
const target = targets.find((item) => item.type === "page");
if (!target) throw new Error("No page target found");

const ws = new WebSocket(target.webSocketDebuggerUrl);
await new Promise((resolve, reject) => {
  ws.addEventListener("open", resolve, { once: true });
  ws.addEventListener("error", reject, { once: true });
});

let nextId = 0;
const pending = new Map();
ws.addEventListener("message", (event) => {
  const message = JSON.parse(event.data);
  if (!message.id) return;
  const handler = pending.get(message.id);
  if (!handler) return;
  pending.delete(message.id);
  if (message.error) handler.reject(new Error(JSON.stringify(message.error)));
  else handler.resolve(message.result);
});

const send = (method, params = {}) =>
  new Promise((resolve, reject) => {
    const id = ++nextId;
    pending.set(id, { resolve, reject });
    ws.send(JSON.stringify({ id, method, params }));
  });

const evaluate = async (expression) => {
  const result = await send("Runtime.evaluate", {
    expression,
    returnByValue: true,
    awaitPromise: true,
  });
  if (result.exceptionDetails) throw new Error(result.exceptionDetails.text);
  return result.result.value;
};

await send("Page.enable");
await send("Runtime.enable");
await send("Network.enable");
await send("Network.setCacheDisabled", { cacheDisabled: true });

// Apple touch icon
await send("Emulation.setDeviceMetricsOverride", {
  width: 180,
  height: 180,
  deviceScaleFactor: 1,
  mobile: false,
  screenWidth: 180,
  screenHeight: 180,
});
await send("Page.navigate", { url: "http://localhost:8000/_qa/app-icon.html" });
await sleep(700);
let shot = await send("Page.captureScreenshot", {
  format: "png",
  fromSurface: true,
  captureBeyondViewport: false,
  clip: { x: 0, y: 0, width: 180, height: 180, scale: 1 },
});
await fs.writeFile(`${OUT}apple-touch-icon.png`, Buffer.from(shot.data, "base64"));
console.log("Wrote apple-touch-icon.png");

// Social card
await send("Emulation.setDeviceMetricsOverride", {
  width: 1200,
  height: 630,
  deviceScaleFactor: 1,
  mobile: false,
  screenWidth: 1200,
  screenHeight: 630,
});
await send("Page.navigate", { url: "http://localhost:8000/_qa/og-card.html" });
await sleep(1600);
await evaluate(`
  (async () => {
    await document.fonts.ready;
    await Promise.all(Array.from(document.images).map((img) => {
      if (img.complete) return Promise.resolve();
      return new Promise((resolve) => {
        img.addEventListener("load", resolve, { once: true });
        img.addEventListener("error", resolve, { once: true });
      });
    }));
    return true;
  })()
`);
await sleep(500);
shot = await send("Page.captureScreenshot", {
  format: "jpeg",
  quality: 92,
  fromSurface: true,
  captureBeyondViewport: false,
  clip: { x: 0, y: 0, width: 1200, height: 630, scale: 1 },
});
await fs.writeFile(`${OUT}og.jpg`, Buffer.from(shot.data, "base64"));
console.log("Wrote og.jpg");

ws.close();
