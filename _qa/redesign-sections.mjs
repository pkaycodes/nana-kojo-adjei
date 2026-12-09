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

await send("Page.enable");
await send("Runtime.enable");
await send("Network.enable");
await send("Network.setCacheDisabled", { cacheDisabled: true });
await send("Page.bringToFront");

for (const view of [
  { label: "d", width: 1440, height: 1000 },
  { label: "m", width: 390, height: 844 },
]) {
  await send("Emulation.setDeviceMetricsOverride", {
    width: view.width,
    height: view.height,
    deviceScaleFactor: 1,
    mobile: false,
    screenWidth: view.width,
    screenHeight: view.height,
  });
  await send("Page.navigate", { url: PAGE_URL + "?sections=" + Date.now() });
  await sleep(2200);
  await evaluate(`
    (() => {
      document.documentElement.style.scrollBehavior = 'auto';
      document.querySelectorAll('[data-reveal]').forEach(el => el.classList.add('is-revealed'));
      document.querySelector('[data-header]').style.display = 'none';
      window.scrollTo(0, 0);
    })()
  `);
  await evaluate(`
    (async () => {
      const images = Array.from(document.images);
      images.forEach((img) => { img.loading = 'eager'; });
      await Promise.all(images.map((img) => {
        if (img.complete && img.naturalWidth) return Promise.resolve();
        return new Promise((resolve) => {
          img.addEventListener('load', resolve, { once: true });
          img.addEventListener('error', resolve, { once: true });
          img.src = img.src;
        });
      }));
      return images.length;
    })()
  `);
  await sleep(500);

  const sections = await evaluate(`
    JSON.stringify(
      [['hero','#top'],['preface','#preface'],['index','#index'],['story','#story'],['work','#work'],['sound','#sound'],['beyond','#beyond'],['gallery','#gallery'],['contact','#contact'],['footer','.site-footer']]
        .map(([name, selector]) => {
          const el = document.querySelector(selector);
          if (!el) return null;
          const r = el.getBoundingClientRect();
          return { name, y: Math.round(r.top + scrollY), height: Math.round(r.height) };
        })
        .filter(Boolean)
    )
  `);
  for (const section of JSON.parse(sections)) {
    const result = await send("Page.captureScreenshot", {
      format: "png",
      captureBeyondViewport: true,
      clip: {
        x: 0,
        y: section.y,
        width: view.width,
        height: Math.min(section.height, 4000),
        scale: 1,
      },
    });
    const path = `${OUT}sec-${view.label}-${section.name}.png`;
    await fs.writeFile(path, Buffer.from(result.data, "base64"));
    console.log(path, section.height);
  }
}

ws.close();
