import fs from "node:fs/promises";
import { fileURLToPath } from "node:url";

const HOST = "http://127.0.0.1:9222";
const PAGE_URL = "http://localhost:8000/";
const OUT = fileURLToPath(new URL("./", import.meta.url));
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

async function getSectionSizes(width, height) {
  await send("Emulation.setDeviceMetricsOverride", {
    width,
    height,
    deviceScaleFactor: 1,
    mobile: width < 1024,
    screenWidth: width,
    screenHeight: height,
  });
  await send("Page.navigate", { url: PAGE_URL + "?sections=" + Date.now() });
  await sleep(1800);
  return JSON.parse(
    await evaluate(`
      JSON.stringify(Array.from(document.querySelectorAll('main > section')).map((section) => ({
        id: section.id,
        height: Math.round(section.getBoundingClientRect().height)
      })))
    `)
  );
}

async function captureSection(label, width, baseHeight, section) {
  const height = Math.max(section.height + 120, 600);
  await send("Emulation.setDeviceMetricsOverride", {
    width,
    height,
    deviceScaleFactor: 1,
    mobile: width < 1024,
    screenWidth: width,
    screenHeight: height,
  });
  await send("Page.navigate", { url: PAGE_URL + "?sections=" + Date.now() });
  await sleep(1900);
  await evaluate(`
    (() => {
      document.querySelectorAll('img').forEach((img) => { img.loading = 'eager'; });
      const header = document.querySelector('.masthead');
      const grain = document.querySelector('.grain');
      if (header) header.style.display = 'none';
      if (grain) grain.style.display = 'none';
      const section = document.getElementById(${JSON.stringify(section.id)});
      window.scrollTo(0, section.getBoundingClientRect().top + window.scrollY);
    })()
  `);
  await sleep(1600);
  const result = await send("Page.captureScreenshot", {
    format: "png",
    fromSurface: true,
    captureBeyondViewport: false,
  });
  const path = `${OUT}${label}-${section.id}-full.png`;
  await fs.writeFile(path, Buffer.from(result.data, "base64"));
  console.log(path, section.height, "->", height);
}

await send("Page.enable");
await send("Runtime.enable");
await send("Network.enable");
await send("Network.setCacheDisabled", { cacheDisabled: true });
await send("Page.bringToFront");

const sizes = await getSectionSizes(1440, 1000);
for (const section of sizes) {
  if (section.id === "top") continue;
  await captureSection("wide", 1440, 1000, section);
}

const phoneSizes = await getSectionSizes(390, 844);
for (const section of phoneSizes) {
  if (section.id === "top") continue;
  await captureSection("phone", 390, 844, section);
}

ws.close();
