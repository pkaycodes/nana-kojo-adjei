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

const key = async (keyName, code, vk, modifiers = 0) => {
  await send("Input.dispatchKeyEvent", {
    type: "keyDown",
    key: keyName,
    code,
    windowsVirtualKeyCode: vk,
    nativeVirtualKeyCode: vk,
    modifiers,
  });
  await send("Input.dispatchKeyEvent", {
    type: "keyUp",
    key: keyName,
    code,
    windowsVirtualKeyCode: vk,
    nativeVirtualKeyCode: vk,
    modifiers,
  });
};

const view = async (width, height) => {
  await send("Emulation.setDeviceMetricsOverride", {
    width,
    height,
    deviceScaleFactor: 1,
    mobile: false,
    screenWidth: width,
    screenHeight: height,
  });
  await send("Page.navigate", { url: PAGE_URL + "?test=" + Date.now() });
  await sleep(1900);
};

const shot = async (name) => {
  const result = await send("Page.captureScreenshot", {
    format: "png",
    fromSurface: true,
    captureBeyondViewport: false,
  });
  const path = `${OUT}ix-${name}.png`;
  await fs.writeFile(path, Buffer.from(result.data, "base64"));
  console.log("SHOT", path);
};

const results = [];
const check = (label, pass, detail = "") => {
  results.push({ label, pass, detail });
  console.log(pass ? "PASS" : "FAIL", label, detail);
};

await send("Page.enable");
await send("Runtime.enable");
await send("Network.enable");
await send("Network.setCacheDisabled", { cacheDisabled: true });
await send("Page.bringToFront");
try {
  await send("Emulation.setFocusEmulationEnabled", { enabled: true });
} catch (error) {
  console.log("focus emulation unavailable", String(error));
}

/* ---------------------------------- index --------------------------------- */

await view(1024, 800);
await evaluate(`
  (() => {
    document.documentElement.style.scrollBehavior = 'auto';
    document.querySelectorAll('[data-reveal]').forEach(el => el.classList.add('is-revealed'));
    const index = document.querySelector('#index');
    window.scrollTo(0, index.getBoundingClientRect().top + scrollY - 60);
    const link = document.querySelectorAll('[data-index-link]')[1];
    link.dispatchEvent(new MouseEvent('mouseenter', { bubbles: true }));
    link.focus();
  })()
`);
await sleep(1200);
const indexState = JSON.parse(
  await evaluate(`
    JSON.stringify({
      firstRow: document.querySelectorAll('[data-index-link]')[0].innerText.replace(/\\s+/g, ' ').trim(),
      activeRow: document.querySelectorAll('[data-index-link]')[1].classList.contains('is-active'),
      previewNum: document.querySelector('[data-preview-num]').textContent.trim(),
      previewCaption: document.querySelector('[data-preview-caption]').textContent.trim(),
      previewSrc: document.querySelector('[data-preview-img]').getAttribute('src'),
      previewLoaded: document.querySelector('[data-preview-img]').naturalWidth > 0,
      rows: document.querySelectorAll('[data-index-link]').length
    })
  `)
);
check("index keeps row 1 intact", indexState.firstRow.startsWith("01 Story"), indexState.firstRow);
check("index marks hovered row active", indexState.activeRow);
check("index preview number updates", indexState.previewNum === "02", indexState.previewNum);
check(
  "index preview caption updates",
  indexState.previewCaption === "02 / Ventures — Six businesses, one point of view.",
  indexState.previewCaption
);
check(
  "index preview image updates",
  indexState.previewSrc.endsWith("couture.webp") && indexState.previewLoaded,
  indexState.previewSrc
);
await shot("index");

/* ----------------------------------- menu --------------------------------- */

await view(390, 844);
await evaluate(`
  (() => {
    document.documentElement.style.scrollBehavior = 'auto';
    document.querySelector('[data-menu-toggle]').click();
  })()
`);
await sleep(600);
const menuOpen = JSON.parse(
  await evaluate(`
    JSON.stringify({
      open: document.querySelector('[data-menu-panel]').classList.contains('is-open'),
      ariaHidden: document.querySelector('[data-menu-panel]').getAttribute('aria-hidden'),
      expanded: document.querySelector('[data-menu-toggle]').getAttribute('aria-expanded'),
      bodyClass: document.body.classList.contains('menu-open'),
      mainInert: document.querySelector('main').hasAttribute('inert'),
      focusText: (document.activeElement.textContent || '').replace(/\\s+/g, ' ').trim().slice(0, 40),
      focusInMenu: document.querySelector('[data-menu-panel]').contains(document.activeElement)
    })
  `)
);
check("menu opens", menuOpen.open && menuOpen.ariaHidden === "false" && menuOpen.expanded === "true");
check("menu locks background", menuOpen.bodyClass && menuOpen.mainInert);
check("menu moves focus inside", menuOpen.focusInMenu, menuOpen.focusText);
await shot("menu");

const trap = JSON.parse(
  await evaluate(`
    (() => {
      const menu = document.querySelector('[data-menu-panel]');
      const focusable = [...menu.querySelectorAll('a[href], button:not([disabled])')];
      focusable[focusable.length - 1].focus();
      const event = new KeyboardEvent('keydown', { key: 'Tab', bubbles: true, cancelable: true });
      const allowed = document.dispatchEvent(event);
      return JSON.stringify({
        prevented: !allowed,
        focusedFirst: document.activeElement === focusable[0],
        focusText: (document.activeElement.textContent || '').replace(/\\s+/g, ' ').trim().slice(0, 40)
      });
    })()
  `)
);
check("menu traps Tab at the end", trap.prevented && trap.focusedFirst, trap.focusText);

await key("Escape", "Escape", 27);
await sleep(500);
const menuClosed = JSON.parse(
  await evaluate(`
    JSON.stringify({
      open: document.querySelector('[data-menu-panel]').classList.contains('is-open'),
      bodyClass: document.body.classList.contains('menu-open'),
      mainInert: document.querySelector('main').hasAttribute('inert'),
      focusOnToggle: document.activeElement === document.querySelector('[data-menu-toggle]')
    })
  `)
);
check(
  "Escape closes menu and restores focus",
  !menuClosed.open && !menuClosed.bodyClass && !menuClosed.mainInert && menuClosed.focusOnToggle,
  JSON.stringify(menuClosed)
);

/* --------------------------------- lightbox ------------------------------- */

await view(1440, 1000);
await evaluate(`
  (() => {
    document.documentElement.style.scrollBehavior = 'auto';
    document.querySelectorAll('[data-reveal]').forEach(el => el.classList.add('is-revealed'));
    const trigger = document.querySelectorAll('[data-lightbox]')[0];
    window.scrollTo(0, document.querySelector('#gallery').getBoundingClientRect().top + scrollY + 120);
    trigger.click();
  })()
`);
await sleep(700);
const lbOpen = JSON.parse(
  await evaluate(`
    JSON.stringify({
      open: document.getElementById('lightbox').open,
      bodyClass: document.body.classList.contains('lightbox-open'),
      focusOnClose: document.activeElement === document.querySelector('[data-lightbox-close]'),
      src: document.querySelector('[data-lightbox-img]').getAttribute('src'),
      caption: document.getElementById('lightbox-caption').textContent.trim(),
      closeText: document.querySelector('[data-lightbox-close]').textContent.trim()
    })
  `)
);
check("lightbox opens", lbOpen.open && lbOpen.bodyClass);
check("lightbox moves focus to close", lbOpen.focusOnClose, lbOpen.closeText);
check("lightbox loads image and caption", Boolean(lbOpen.src) && lbOpen.caption.length > 3, lbOpen.caption);
await shot("lightbox");
const firstSrc = lbOpen.src;

await key("ArrowRight", "ArrowRight", 39);
await sleep(500);
const lbNext = JSON.parse(
  await evaluate(`
    JSON.stringify({
      src: document.querySelector('[data-lightbox-img]').getAttribute('src'),
      caption: document.getElementById('lightbox-caption').textContent.trim()
    })
  `)
);
check("lightbox arrow advances", lbNext.src !== firstSrc, lbNext.caption);

await key("Escape", "Escape", 27);
await sleep(500);
const lbClosed = JSON.parse(
  await evaluate(`
    JSON.stringify({
      open: document.getElementById('lightbox').open,
      bodyClass: document.body.classList.contains('lightbox-open'),
      focusReturned: document.activeElement === document.querySelectorAll('[data-lightbox]')[0]
    })
  `)
);
check("Escape closes lightbox and restores focus", !lbClosed.open && !lbClosed.bodyClass && lbClosed.focusReturned);

/* ------------------------------- copy email ------------------------------- */

try {
  await send("Browser.grantPermissions", {
    origin: "http://localhost:8000",
    permissions: ["clipboardReadWrite", "clipboardSanitizedWrite"],
  });
} catch (error) {
  console.log("clipboard grant failed", String(error));
}
await evaluate(`
  (() => {
    document.querySelector('#contact').scrollIntoView();
    document.querySelector('[data-copy-email]').click();
  })()
`);
await sleep(600);
const copyState = JSON.parse(
  await evaluate(`
    (() => {
      const button = document.querySelector('[data-copy-email]');
      return JSON.stringify({
        status: document.querySelector('.copy-status').textContent.trim(),
        label: button.textContent.trim(),
        email: button.dataset.copyEmail
      });
    })()
  `)
);
check("copy email reports success", /Copied/i.test(copyState.status), copyState.status);
check("copy button gives feedback", /Copied|Try again/.test(copyState.label), copyState.label);
await sleep(4200);
const copyReset = await evaluate(`document.querySelector('[data-copy-email]').textContent.trim()`);
check("copy button resets", copyReset === "Copy", copyReset);

/* ---------------------------------- form ---------------------------------- */

await evaluate(`
  (() => {
    window.__opened = null;
    window.open = (url) => { window.__opened = url; return { closed: false }; };
    const form = document.getElementById('contactForm');
    form.querySelector('[name="name"]').value = 'Test Person';
    form.querySelector('[name="email"]').value = 'test@example.com';
    form.querySelector('[name="interest"]').value = 'A French Kiss DJ booking';
    form.querySelector('[name="message"]').value = 'Hello from the interaction test.';
  })()
`);
await evaluate(`document.querySelector('#contactForm button[value="whatsapp"]').click()`);
await sleep(500);
const waState = JSON.parse(
  await evaluate(`
    JSON.stringify({
      url: window.__opened,
      status: document.querySelector('.form-status').textContent.trim()
    })
  `)
);
check("WhatsApp route opens wa.me", Boolean(waState.url && waState.url.startsWith("https://wa.me/233504343113?text=")), waState.url ? waState.url.slice(0, 90) : "");
check("WhatsApp note includes the message", Boolean(waState.url && decodeURIComponent(waState.url).includes("Hello from the interaction test.")));
check("WhatsApp status confirms", /WhatsApp/i.test(waState.status), waState.status);

await evaluate(`document.querySelector('#contactForm button[value="email"]').click()`);
await sleep(400);
const emailState = await evaluate(`document.querySelector('.form-status').textContent.trim()`);
check("email route updates status", /email app/i.test(emailState), emailState);

await evaluate(`
  (() => {
    const form = document.getElementById('contactForm');
    form.querySelector('[name="message"]').value = '';
    form.querySelector('button[value="email"]').click();
    window.__validity = form.checkValidity();
  })()
`);
const validity = await evaluate(`window.__validity`);
check("email route respects required fields", validity === false);

/* ------------------------------ clocks / nav ------------------------------ */

const clocks = JSON.parse(
  await evaluate(`
    JSON.stringify([...document.querySelectorAll('[data-clock]')].map(node => ({ zone: node.dataset.clock, value: node.textContent.trim() })))
  `)
);
check(
  "clocks render HH:MM",
  clocks.length >= 4 && clocks.every((clock) => /^\d{2}:\d{2}$/.test(clock.value)),
  JSON.stringify(clocks.slice(0, 4))
);

await send("Page.bringToFront");
await evaluate(`
  (() => {
    const target = document.querySelector('#sound');
    window.scrollTo({ top: target.getBoundingClientRect().top + scrollY + 200, behavior: 'instant' });
    window.dispatchEvent(new Event('scroll'));
  })()
`);
await sleep(1500);
const navState = JSON.parse(
  await evaluate(`
    JSON.stringify({
      current: [...document.querySelectorAll('[data-nav]')].filter(link => link.getAttribute('aria-current') === 'true').map(link => link.dataset.nav),
      scrolled: document.querySelector('[data-header]').classList.contains('is-scrolled'),
      progress: document.querySelector('[data-progress]').style.width
    })
  `)
);
const navDebug = JSON.parse(await evaluate(`JSON.stringify({
  y: Math.round(scrollY),
  soundTop: Math.round(document.querySelector('#sound').getBoundingClientRect().top + scrollY),
  galleryTop: Math.round(document.querySelector('#gallery').getBoundingClientRect().top + scrollY),
  docH: document.documentElement.scrollHeight,
  visibility: document.visibilityState,
  scrollBehavior: getComputedStyle(document.documentElement).scrollBehavior
})`));
console.log("NAVDEBUG", navDebug);
check("active nav follows the section", navState.current.includes("sound"), navState.current.join(","));
check("header enters scrolled state", navState.scrolled);
check("reading progress updates", parseFloat(navState.progress) > 0, navState.progress);

await evaluate(`document.querySelector('#contact').scrollIntoView()`);
await sleep(900);
const revealState = JSON.parse(
  await evaluate(`
    JSON.stringify({
      total: document.querySelectorAll('[data-reveal]').length,
      revealed: document.querySelectorAll('[data-reveal].is-revealed').length,
      contactRevealed: document.querySelector('#contact [data-reveal]').classList.contains('is-revealed')
    })
  `)
);
check("reveals run on scroll", revealState.contactRevealed, `${revealState.revealed}/${revealState.total}`);

/* ----------------------------- reduced motion ----------------------------- */

await send("Emulation.setEmulatedMedia", {
  features: [{ name: "prefers-reduced-motion", value: "reduce" }],
});
await view(1024, 800);
const reduced = JSON.parse(
  await evaluate(`
    JSON.stringify({
      hiddenReveals: [...document.querySelectorAll('[data-reveal]')].filter(el => !el.classList.contains('is-revealed')).length,
      marqueeAnimation: getComputedStyle(document.querySelector('.marquee__track')).animationName,
      scrollBehavior: getComputedStyle(document.documentElement).scrollBehavior
    })
  `)
);
check("reduced motion reveals everything", reduced.hiddenReveals === 0, String(reduced.hiddenReveals));
check("reduced motion stops marquee", reduced.marqueeAnimation === "none", reduced.marqueeAnimation);
check("reduced motion disables smooth scroll", reduced.scrollBehavior === "auto", reduced.scrollBehavior);
await send("Emulation.setEmulatedMedia", { features: [] });

/* --------------------------------- summary -------------------------------- */

const failed = results.filter((item) => !item.pass);
console.log("SUMMARY", results.length - failed.length, "/", results.length, "passed");
if (failed.length) console.log("FAILURES", JSON.stringify(failed, null, 2));
ws.close();
