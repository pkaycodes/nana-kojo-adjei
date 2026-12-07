import fs from "node:fs/promises";
import { fileURLToPath } from "node:url";

const HOST = "http://127.0.0.1:9222";
const SITE = process.env.LIVE_URL || "https://nanaadjei.com/";
const OUT = fileURLToPath(new URL("./", import.meta.url));
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const targets = await fetch(`${HOST}/json/list`).then((r) => r.json());
const target = targets.find((t) => t.type === "page");
if (!target) throw new Error("No page target");

const ws = new WebSocket(target.webSocketDebuggerUrl);
await new Promise((resolve, reject) => {
  ws.addEventListener("open", resolve, { once: true });
  ws.addEventListener("error", reject, { once: true });
});

let id = 0;
const pending = new Map();
const consoleErrors = [];
const failed = [];

ws.addEventListener("message", (event) => {
  const msg = JSON.parse(event.data);
  if (msg.id) {
    const job = pending.get(msg.id);
    if (!job) return;
    pending.delete(msg.id);
    msg.error ? job.reject(new Error(JSON.stringify(msg.error))) : job.resolve(msg.result);
    return;
  }
  if (msg.method === "Runtime.consoleAPICalled" && msg.params.type === "error") {
    consoleErrors.push(msg.params.args.map((a) => a.value ?? a.description ?? "").join(" ").slice(0, 200));
  }
  if (msg.method === "Runtime.exceptionThrown") {
    consoleErrors.push((msg.params.exceptionDetails.exception?.description || msg.params.exceptionDetails.text || "").slice(0, 200));
  }
  if (msg.method === "Network.loadingFailed" && !(msg.params.errorText || "").includes("ERR_ABORTED")) {
    failed.push(`${msg.params.type}: ${msg.params.errorText}`);
  }
});

const send = (method, params = {}) =>
  new Promise((resolve, reject) => {
    const n = ++id;
    const timer = setTimeout(() => {
      pending.delete(n);
      reject(new Error(`Timeout: ${method}`));
    }, 30000);
    pending.set(n, {
      resolve: (v) => {
        clearTimeout(timer);
        resolve(v);
      },
      reject: (e) => {
        clearTimeout(timer);
        reject(e);
      },
    });
    ws.send(JSON.stringify({ id: n, method, params }));
  });

const evaluate = async (expression) => {
  const r = await send("Runtime.evaluate", { expression, returnByValue: true, awaitPromise: true });
  if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description || r.exceptionDetails.text);
  return r.result.value;
};

async function waitFor(expression, timeout = 20000) {
  const start = Date.now();
  while (Date.now() - start < timeout) {
    if (await evaluate(expression).catch(() => false)) return;
    await sleep(250);
  }
  throw new Error(`Timed out waiting for ${expression}`);
}

async function shot(name) {
  const res = await send("Page.captureScreenshot", { format: "png", fromSurface: true, captureBeyondViewport: false });
  const path = `${OUT}${name}.png`;
  await fs.writeFile(path, Buffer.from(res.data, "base64"));
  console.log(path);
}

async function visit(url, width, height, mobile) {
  await send("Emulation.setDeviceMetricsOverride", {
    width,
    height,
    deviceScaleFactor: 1,
    mobile,
    screenWidth: width,
    screenHeight: height,
  });
  await send("Page.navigate", { url });
  await waitFor(`document.readyState === 'complete' && !!document.querySelector('h1')`);
  await evaluate(`document.fonts.ready.then(() => true)`);
  await sleep(900);
}

await send("Page.enable");
await send("Runtime.enable");
await send("Network.enable");
await send("Network.setCacheDisabled", { cacheDisabled: true });
await send("Page.bringToFront");

await visit(`${SITE}?live=${Date.now()}`, 1440, 1000, false);
await shot("live-desktop-top");

await visit(`${SITE}?live=${Date.now()}`, 390, 844, true);
await shot("live-phone-top");

await visit(`${SITE}404.html?live=${Date.now()}`, 1440, 1000, false);
await shot("live-404");

const health = await evaluate(`
  (() => ({
    title: document.title,
    fonts: {
      bodoni: document.fonts.check('16px "Bodoni Moda"'),
      archivo: document.fonts.check('16px "Archivo"'),
    },
    images: Array.from(document.images).map((i) => ({ src: i.getAttribute('src'), ok: i.naturalWidth > 0 })),
    overflow: Math.max(document.documentElement.scrollWidth, document.body.scrollWidth) - window.innerWidth,
  }))()
`);
console.log(JSON.stringify(health));
console.log(JSON.stringify({ consoleErrors, failed }));

ws.close();
