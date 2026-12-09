import fs from "node:fs/promises";
import { fileURLToPath } from "node:url";

const HOST = "http://127.0.0.1:9222";
const PAGE_URL = process.env.PAGE_URL || "http://localhost:8000/";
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

const views = [
  { label: "w1440", width: 1440, height: 1000, scale: 1 },
  { label: "w390", width: 390, height: 844, scale: 1, mobile: false },
];

const sections = [
  ["hero", "#top"],
  ["preface", "#preface"],
  ["index", "#index"],
  ["story", "#story"],
  ["work", "#work"],
  ["sound", "#sound"],
  ["beyond", "#beyond"],
  ["gallery", "#gallery"],
  ["contact", "#contact"],
  ["footer", ".site-footer"],
];

for (const view of views) {
  await send("Emulation.setDeviceMetricsOverride", {
    width: view.width,
    height: view.height,
    deviceScaleFactor: view.scale,
    mobile: view.mobile === true,
    screenWidth: view.width,
    screenHeight: view.height,
  });
  await send("Page.navigate", {
    url: PAGE_URL + "?shots=" + Date.now(),
  });
  await sleep(2200);
  await evaluate(`
    (() => {
      document.documentElement.style.scrollBehavior = 'auto';
      document.querySelectorAll('[data-reveal]').forEach(el => el.classList.add('is-revealed'));
      window.dispatchEvent(new Event('scroll'));
    })()
  `);

  for (const [name, selector] of sections) {
    if (name === "hero") {
      await evaluate(`window.scrollTo(0, 0)`);
    } else {
      await evaluate(`
        (() => {
          const el = document.querySelector(${JSON.stringify(selector)});
          if (!el) return;
          window.scrollTo(0, el.getBoundingClientRect().top + window.scrollY - 76);
        })()
      `);
    }
    await sleep(450);
    const result = await send("Page.captureScreenshot", {
      format: "png",
      fromSurface: true,
      captureBeyondViewport: false,
    });
    const path = `${OUT}new-${view.label}-${name}.png`;
    await fs.writeFile(path, Buffer.from(result.data, "base64"));
    console.log(path);
  }
}

const metrics = await evaluate(
  `JSON.stringify({height: document.documentElement.scrollHeight, width: innerWidth})`
);
console.log("metrics", metrics);
ws.close();
