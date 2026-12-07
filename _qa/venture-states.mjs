import fs from "node:fs/promises";
import { fileURLToPath } from "node:url";

const HOST = "http://127.0.0.1:9222";
const PAGE = "http://localhost:8000/";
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
const evaluate = async (expression) => {
  const r = await send("Runtime.evaluate", { expression, returnByValue: true, awaitPromise: true });
  if (r.exceptionDetails) throw new Error(r.exceptionDetails.text);
  return r.result.value;
};

async function shot(name, rect) {
  const clip = {
    x: Math.round(rect.x),
    y: Math.round(rect.y),
    width: Math.round(rect.width),
    height: Math.round(rect.height),
    scale: 1,
  };
  const res = await send("Page.captureScreenshot", {
    format: "png",
    fromSurface: true,
    captureBeyondViewport: true,
    clip,
  });
  const path = `${OUT}${name}.png`;
  await fs.writeFile(path, Buffer.from(res.data, "base64"));
  console.log(path);
}

await send("Page.enable");
await send("Runtime.enable");
await send("Network.setCacheDisabled", { cacheDisabled: true });
await send("Emulation.setDeviceMetricsOverride", {
  width: 1440,
  height: 1000,
  deviceScaleFactor: 1,
  mobile: false,
  screenWidth: 1440,
  screenHeight: 1000,
});
await send("Page.navigate", { url: PAGE + "?states=" + Date.now() });
await sleep(2200);
await evaluate(`
  (async () => {
    document.documentElement.style.scrollBehavior = 'auto';
    const section = document.querySelector('#work');
    window.scrollTo(0, section.getBoundingClientRect().top + window.scrollY + 320);
    await new Promise((r) => setTimeout(r, 900));
    return true;
  })()
`);
await sleep(500);

const rect = await evaluate(`
  (() => {
    const row = document.querySelector('.venture-row--french-kiss');
    const r = row.getBoundingClientRect();
    return { x: r.x, y: r.y + window.scrollY, width: r.width, height: r.height };
  })()
`);

await send("Input.dispatchMouseEvent", {
  type: "mouseMoved",
  x: rect.x + rect.width * 0.55,
  y: rect.y + rect.height / 2 - (await evaluate("window.scrollY")),
});
await sleep(800);

const hover = await evaluate(`
  (() => {
    const row = document.querySelector('.venture-row--french-kiss');
    const s = getComputedStyle(row);
    return { bg: s.backgroundColor, color: s.color };
  })()
`);
console.log("hover", JSON.stringify(hover));
await shot("final-venture-hover", { ...rect, y: rect.y - 60, height: rect.height + 100 });

// Focus the previous row, then Tab into the French Kiss row so :focus-visible applies.
await evaluate(`document.querySelector('.venture-row--kojo').focus()`);
await send("Input.dispatchKeyEvent", { type: "keyDown", key: "Tab", code: "Tab", windowsVirtualKeyCode: 9 });
await send("Input.dispatchKeyEvent", { type: "keyUp", key: "Tab", code: "Tab", windowsVirtualKeyCode: 9 });
await sleep(500);

const focus = await evaluate(`
  (() => {
    const row = document.activeElement?.closest?.('.venture-row');
    if (!row) return { row: null, active: document.activeElement?.tagName };
    const s = getComputedStyle(row);
    const r = row.getBoundingClientRect();
    return {
      row: row.className,
      name: row.querySelector('.venture-row__name')?.textContent,
      bg: s.backgroundColor,
      color: s.color,
      outline: s.outline,
      rect: { x: r.x, y: r.y + window.scrollY, width: r.width, height: r.height },
    };
  })()
`);
console.log("focus", JSON.stringify(focus));
if (focus.row) {
  await shot("final-venture-focus", { ...focus.rect, y: focus.rect.y - 60, height: focus.rect.height + 100 });
}

ws.close();
