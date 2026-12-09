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
const consoleErrors = [];

ws.addEventListener("message", (event) => {
  const message = JSON.parse(event.data);
  if (message.id) {
    const handler = pending.get(message.id);
    if (!handler) return;
    pending.delete(message.id);
    if (message.error) handler.reject(new Error(JSON.stringify(message.error)));
    else handler.resolve(message.result);
    return;
  }
  if (message.method === "Runtime.consoleAPICalled" && message.params.type === "error") {
    consoleErrors.push(message.params.args.map((arg) => arg.value || arg.description).join(" "));
  }
  if (message.method === "Runtime.exceptionThrown") {
    consoleErrors.push(message.params.exceptionDetails.text);
  }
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
  if (result.exceptionDetails) {
    throw new Error(result.exceptionDetails.text);
  }
  return result.result.value;
};

const shoot = async (name) => {
  const result = await send("Page.captureScreenshot", {
    format: "png",
    fromSurface: true,
    captureBeyondViewport: false,
  });
  const path = `${OUT}${name}.png`;
  await fs.writeFile(path, Buffer.from(result.data, "base64"));
  console.log(path);
};

const captureAt = async (name, selector) => {
  if (selector === "top") {
    await evaluate(`document.documentElement.style.scrollBehavior = 'auto'; window.scrollTo(0, 0);`);
  } else {
    await evaluate(`
      (() => {
        document.documentElement.style.scrollBehavior = 'auto';
        const el = document.querySelector(${JSON.stringify(selector)});
        if (el) window.scrollTo(0, el.getBoundingClientRect().top + window.scrollY - 70);
      })();
    `);
  }
  await sleep(1200);
  await shoot(name);
};

await send("Page.enable");
await send("Runtime.enable");
await send("Network.enable");
await send("Network.setCacheDisabled", { cacheDisabled: true });
await send("Page.setLifecycleEventsEnabled", { enabled: true });
await send("Page.bringToFront");

async function captureViewport({ label, width, height, mobile, scale }) {
  await send("Emulation.setDeviceMetricsOverride", {
    width,
    height,
    deviceScaleFactor: scale,
    mobile,
    screenWidth: width,
    screenHeight: height,
  });
  await send("Page.navigate", { url: PAGE_URL });
  await sleep(2600);
  await evaluate(`document.documentElement.style.setProperty('scroll-behavior', 'auto', 'important');`);

  const sections = [
    ["top", "top"],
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

  for (const [name, selector] of sections) {
    await captureAt(`${label}-${name}`, selector);
  }
}

await captureViewport({ label: "desktop", width: 1440, height: 1000, mobile: false, scale: 1 });
await captureViewport({ label: "mobile", width: 390, height: 844, mobile: true, scale: 2 });

// Short laptop cover, where the height-based layout is tightest.
await send("Emulation.setDeviceMetricsOverride", {
  width: 1366,
  height: 768,
  deviceScaleFactor: 1,
  mobile: false,
  screenWidth: 1366,
  screenHeight: 768,
});
await send("Page.navigate", { url: PAGE_URL });
await sleep(2000);
await send("Input.dispatchMouseEvent", { type: "mouseMoved", x: 1, y: 1 });
await sleep(250);
await shoot("short-desktop-top");

// Smallest phone cover.
await send("Emulation.setDeviceMetricsOverride", {
  width: 320,
  height: 568,
  deviceScaleFactor: 2,
  mobile: true,
  screenWidth: 320,
  screenHeight: 568,
});
await send("Page.navigate", { url: PAGE_URL });
await sleep(2000);
await send("Input.dispatchMouseEvent", { type: "mouseMoved", x: 1, y: 1 });
await sleep(250);
await shoot("short-phone-top");

// Mobile menu, opened with a real mouse click so no keyboard focus ring shows.
await send("Emulation.setDeviceMetricsOverride", {
  width: 390,
  height: 844,
  deviceScaleFactor: 2,
  mobile: true,
  screenWidth: 390,
  screenHeight: 844,
});
await send("Page.navigate", { url: PAGE_URL });
await sleep(1800);
const toggle = JSON.parse(
  await evaluate(`JSON.stringify(document.querySelector('[data-menu-toggle]').getBoundingClientRect().toJSON())`),
);
const toggleX = toggle.x + toggle.width / 2;
const toggleY = toggle.y + toggle.height / 2;
await send("Input.dispatchMouseEvent", { type: "mousePressed", x: toggleX, y: toggleY, button: "left", clickCount: 1 });
await send("Input.dispatchMouseEvent", { type: "mouseReleased", x: toggleX, y: toggleY, button: "left", clickCount: 1 });
await sleep(700);
await shoot("mobile-menu");

if (consoleErrors.length) {
  console.log("CONSOLE ERRORS:", consoleErrors);
} else {
  console.log("No console errors.");
}

ws.close();
