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

const views = [
  {
    label: "1920",
    width: 1920,
    height: 1080,
    sections: ["hero", "index", "work", "gallery", "contact", "footer"],
  },
  {
    label: "1024",
    width: 1024,
    height: 768,
    sections: ["hero", "index", "story", "work", "sound", "gallery", "contact"],
  },
  {
    label: "768",
    width: 768,
    height: 1024,
    sections: ["hero", "preface", "index", "story", "work", "sound", "gallery", "contact", "footer"],
  },
  {
    label: "320",
    width: 320,
    height: 640,
    sections: ["hero", "index", "work", "sound", "beyond", "gallery", "contact", "footer"],
  },
];

const sectionSelectors = {
  hero: "#top",
  preface: "#preface",
  index: "#index",
  story: "#story",
  work: "#work",
  sound: "#sound",
  beyond: "#beyond",
  gallery: "#gallery",
  contact: "#contact",
  footer: ".site-footer",
};

const report = [];

for (const view of views) {
  await send("Emulation.setDeviceMetricsOverride", {
    width: view.width,
    height: view.height,
    deviceScaleFactor: 1,
    mobile: false,
    screenWidth: view.width,
    screenHeight: view.height,
  });
  await send("Page.navigate", { url: PAGE_URL + "?responsive=" + Date.now() });
  await sleep(2200);
  await evaluate(`
    (async () => {
      document.documentElement.style.scrollBehavior = 'auto';
      document.querySelectorAll('[data-reveal]').forEach(el => el.classList.add('is-revealed'));
      const images = Array.from(document.images);
      images.forEach((img) => { img.loading = 'eager'; });
      await Promise.all(images.map((img) => {
        if (img.complete) return Promise.resolve();
        return new Promise((resolve) => {
          img.addEventListener('load', resolve, { once: true });
          img.addEventListener('error', resolve, { once: true });
        });
      }));
      window.scrollTo(0, 0);
    })()
  `);
  await sleep(500);

  const check = await evaluate(`
    JSON.stringify((() => {
      const width = innerWidth;
      const scrollWidth = document.documentElement.scrollWidth;
      const offenders = [];
      document.querySelectorAll('body *').forEach((el) => {
        if (el.closest('.marquee') || el.closest('.svg-defs') || el.classList.contains('svg-defs')) return;
        const cs = getComputedStyle(el);
        if (cs.display === 'none' || cs.visibility === 'hidden') return;
        const r = el.getBoundingClientRect();
        if (r.width === 0 || r.height === 0) return;
        if (r.right > width + 1 || r.left < -1) {
          offenders.push({
            tag: el.tagName.toLowerCase(),
            cls: typeof el.className === 'string' ? el.className.slice(0, 80) : '',
            left: Math.round(r.left),
            right: Math.round(r.right),
            width: Math.round(r.width),
          });
        }
      });
      const smallTargets = [];
      document.querySelectorAll('a[href], button').forEach((el) => {
        const cs = getComputedStyle(el);
        if (cs.display === 'none' || cs.visibility === 'hidden') return;
        const r = el.getBoundingClientRect();
        if (r.width === 0 || r.height === 0) return;
        if (r.height < 28 || r.width < 24) {
          smallTargets.push({
            tag: el.tagName.toLowerCase(),
            text: (el.textContent || '').trim().slice(0, 32),
            w: Math.round(r.width),
            h: Math.round(r.height),
          });
        }
      });
      const brokenImages = Array.from(document.images)
        .filter((img) => !img.complete || img.naturalWidth === 0)
        .map((img) => img.getAttribute('src'));
      return {
        viewport: [width, innerHeight],
        scrollWidth,
        docHeight: document.documentElement.scrollHeight,
        horizontalOverflow: scrollWidth > width,
        offenders: offenders.slice(0, 20),
        offenderCount: offenders.length,
        smallTargets: smallTargets.slice(0, 30),
        smallTargetCount: smallTargets.length,
        brokenImages,
      };
    })())
  `);
  const parsed = JSON.parse(check);
  report.push({ label: view.label, ...parsed });
  console.log("VIEW", view.label, JSON.stringify(parsed));

  for (const name of view.sections) {
    const selector = sectionSelectors[name];
    const info = JSON.parse(
      await evaluate(`
        JSON.stringify((() => {
          const el = document.querySelector(${JSON.stringify(selector)});
          if (!el) return null;
          const r = el.getBoundingClientRect();
          return { y: Math.round(r.top + scrollY), height: Math.round(r.height) };
        })())
      `)
    );
    if (!info) continue;
    const result = await send("Page.captureScreenshot", {
      format: "png",
      captureBeyondViewport: true,
      clip: {
        x: 0,
        y: info.y,
        width: view.width,
        height: Math.min(info.height, 4000),
        scale: 1,
      },
    });
    const path = `${OUT}resp-${view.label}-${name}.png`;
    await fs.writeFile(path, Buffer.from(result.data, "base64"));
    console.log(path, info.height);
  }
}

await fs.writeFile(
  `${OUT}responsive-report.json`,
  JSON.stringify(report, null, 2)
);
ws.close();
