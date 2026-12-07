import process from "node:process";
import fs from "node:fs/promises";
import { fileURLToPath } from "node:url";

/* =========================================================
   Nana Kojo Adjei — Issue 01
   Structural, responsive, interaction and reduced-motion audit.
   Usage: node _qa/audit.mjs
   Live:  AUDIT_PAGE=https://nanaadjei.com/?audit= node _qa/audit.mjs
   Requires: Chrome on :9222, plus python3 -m http.server 8000 for local runs
   ========================================================= */

const HOST = "http://127.0.0.1:9222";
const PAGE = process.env.AUDIT_PAGE || "http://localhost:8000/?audit=";
const OUT = fileURLToPath(new URL("./", import.meta.url));
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const results = [];
const check = (name, pass, detail = "") => {
  results.push({ name, pass: Boolean(pass), detail: String(detail || "") });
  console.log(`${pass ? "PASS" : "FAIL"}  ${name}${detail ? ` — ${detail}` : ""}`);
};

const targets = await fetch(`${HOST}/json/list`).then((r) => r.json());
const target = targets.find((t) => t.type === "page");
if (!target) throw new Error("No page target");
const ws = new WebSocket(target.webSocketDebuggerUrl);
await new Promise((resolve, reject) => {
  ws.addEventListener("open", resolve, { once: true });
  ws.addEventListener("error", reject, { once: true });
});

let nextId = 0;
const pending = new Map();
let consoleErrors = [];
let failedRequests = [];
let tracking = false;

ws.addEventListener("message", (event) => {
  const msg = JSON.parse(event.data);
  if (msg.id) {
    const job = pending.get(msg.id);
    if (!job) return;
    pending.delete(msg.id);
    msg.error ? job.reject(new Error(JSON.stringify(msg.error))) : job.resolve(msg.result);
    return;
  }
  if (!tracking) return;
  if (msg.method === "Runtime.consoleAPICalled" && msg.params.type === "error") {
    consoleErrors.push(
      msg.params.args.map((arg) => arg.value ?? arg.description ?? "").join(" ").slice(0, 300)
    );
  }
  if (msg.method === "Runtime.exceptionThrown") {
    consoleErrors.push(
      (msg.params.exceptionDetails.exception?.description || msg.params.exceptionDetails.text || "").slice(0, 300)
    );
  }
  if (msg.method === "Network.loadingFailed") {
    const type = msg.params.type;
    const error = msg.params.errorText || "unknown";
    if (error.includes("ERR_ABORTED")) return;
    if (type === "Image" && error.includes("ERR_ABORTED")) return;
    failedRequests.push({ type, error });
  }
});

ws.addEventListener("close", () => {
  for (const [id, job] of pending) {
    pending.delete(id);
    job.reject(new Error("CDP connection closed"));
  }
});

const send = (method, params = {}) =>
  new Promise((resolve, reject) => {
    const id = ++nextId;
    const timer = setTimeout(() => {
      pending.delete(id);
      reject(new Error(`Timed out waiting for ${method}`));
    }, 30000);
    pending.set(id, {
      resolve: (value) => {
        clearTimeout(timer);
        resolve(value);
      },
      reject: (error) => {
        clearTimeout(timer);
        reject(error);
      },
    });
    ws.send(JSON.stringify({ id, method, params }));
  });

const evaluate = async (expression) => {
  const res = await send("Runtime.evaluate", { expression, returnByValue: true, awaitPromise: true });
  if (res.exceptionDetails) {
    throw new Error(res.exceptionDetails.exception?.description || res.exceptionDetails.text);
  }
  return res.result.value;
};

await send("Page.enable");
await send("Runtime.enable");
await send("Network.enable");
await send("Network.setCacheDisabled", { cacheDisabled: true });
await send("Page.bringToFront");

async function setViewport(width, height) {
  await send("Emulation.setDeviceMetricsOverride", {
    width,
    height,
    deviceScaleFactor: 1,
    mobile: width < 1024,
    screenWidth: width,
    screenHeight: height,
  });
}

async function setMotion(value) {
  await send("Emulation.setEmulatedMedia", {
    features: [{ name: "prefers-reduced-motion", value }],
  });
}

async function waitFor(expression, timeout = 20000) {
  const start = Date.now();
  while (Date.now() - start < timeout) {
    const ready = await evaluate(expression).catch(() => false);
    if (ready) return true;
    await sleep(250);
  }
  throw new Error(`Timed out waiting for ${expression}`);
}

async function fresh(width, height) {
  await setViewport(width, height);
  await setMotion("no-preference");
  await send("Page.navigate", { url: PAGE + Date.now() });
  await waitFor(`document.readyState === 'complete' && !!document.querySelector('.cover__title')`);
  await sleep(400);
  await evaluate(`
    (async () => {
      await document.fonts.ready;
      window.__imgLoading = Array.from(document.images).map((img) => img.getAttribute('loading'));
      document.querySelectorAll('img').forEach((img) => {
        img.loading = 'eager';
        img.decoding = 'sync';
      });
      await Promise.all(Array.from(document.images).map((img) => img.decode().catch(() => null)));
      await new Promise((r) => setTimeout(r, 300));
      return true;
    })()
  `);
}

tracking = true;

/* ---------- 1. Structure and content ---------- */

await fresh(1440, 1000);

const structure = await evaluate(`
  (() => {
    const ids = Array.from(document.querySelectorAll('main > section')).map((s) => s.id);
    const navTargets = Array.from(document.querySelectorAll('a[href^="#"]'))
      .map((a) => a.getAttribute('href').slice(1))
      .filter((id) => id && id !== 'main');
    const brokenAnchors = [...new Set(navTargets)].filter((id) => !document.getElementById(id));
    const images = Array.from(document.images).map((img, index) => ({
      src: img.getAttribute('src'),
      natural: img.naturalWidth,
      alt: img.getAttribute('alt'),
      loading: window.__imgLoading?.[index] ?? img.getAttribute('loading'),
    }));
    return {
      ids,
      sections: document.querySelectorAll('main > section').length,
      ventureRows: document.querySelectorAll('.venture-row').length,
      contentsRows: document.querySelectorAll('.contents__list > li').length,
      frames: document.querySelectorAll('.frame').length,
      h1: document.querySelectorAll('h1').length,
      h1Text: document.querySelector('h1')?.textContent.replace(/\\s+/g, ' ').trim(),
      skip: document.querySelector('.skip-link')?.getAttribute('href'),
      landmarks: {
        header: document.querySelectorAll('header.masthead').length,
        main: document.querySelectorAll('main').length,
        footer: document.querySelectorAll('footer.site-footer').length,
      },
      brokenAnchors,
      images,
      bodoni: document.fonts.check('16px "Bodoni Moda"'),
      archivo: document.fonts.check('16px "Archivo"'),
      titleFont: getComputedStyle(document.querySelector('.cover__title')).fontFamily,
      bodyFont: getComputedStyle(document.body).fontFamily,
      overflow: Math.max(document.documentElement.scrollWidth, document.body.scrollWidth) - window.innerWidth,
      obsoleteRail: Boolean(document.querySelector('[data-rail], [data-rail-prev], [data-rail-next]')),
      ogImage: document.querySelector('meta[property="og:image"]')?.content,
      canonical: document.querySelector('link[rel="canonical"]')?.href,
      title: document.title,
      description: document.querySelector('meta[name="description"]')?.content,
    };
  })()
`);

const expectedSections = ["top", "contents", "story", "work", "sound", "beyond", "gallery", "contact"];
check(
  "Sections in order",
  JSON.stringify(structure.ids) === JSON.stringify(expectedSections),
  structure.ids.join(" → ")
);
check("Six venture rows", structure.ventureRows === 6, structure.ventureRows);
check("Six contents entries", structure.contentsRows === 6, structure.contentsRows);
check("Four gallery frames", structure.frames === 4, structure.frames);
check("Exactly one h1", structure.h1 === 1, structure.h1Text);
check("Skip link targets main", structure.skip === "#main", structure.skip);
check(
  "Landmarks present",
  structure.landmarks.header === 1 && structure.landmarks.main === 1 && structure.landmarks.footer === 1,
  JSON.stringify(structure.landmarks)
);
check("All fragment links resolve", structure.brokenAnchors.length === 0, structure.brokenAnchors.join(", "));
check("Bodoni Moda loaded", structure.bodoni, structure.titleFont);
check("Archivo loaded", structure.archivo, structure.bodyFont);
check("Obsolete gallery rail removed", !structure.obsoleteRail);
check("Canonical URL", structure.canonical === "https://nanaadjei.com/", structure.canonical);
check("OG image declared", /og\.jpg$/.test(structure.ogImage || ""), structure.ogImage);
check("Title is set", /Nana Kojo Adjei/.test(structure.title), structure.title);
check(
  "Description is set",
  (structure.description || "").length > 80,
  `${(structure.description || "").length} chars`
);

const badImages = structure.images.filter((img) => !img.natural);
check(
  "All images load",
  badImages.length === 0,
  badImages.map((img) => img.src).join(", ") || `${structure.images.length} images`
);
const missingAlt = structure.images.filter((img) => !img.alt || !img.alt.trim());
check("All images have alt text", missingAlt.length === 0, missingAlt.map((img) => img.src).join(", "));

const staleImages = structure.images.filter((img) => /kimberrys|fk-|furniture-|lounge-/.test(img.src || ""));
check("No Kimberrys/FK photography", staleImages.length === 0, staleImages.map((img) => img.src).join(", "));

const eagerBelowFold = structure.images.filter(
  (img, index) => index > 0 && img.loading !== "lazy"
);
check(
  "Below-fold images lazy",
  eagerBelowFold.length === 0,
  eagerBelowFold.map((img) => img.src).join(", ") || `${structure.images.length - 1} lazy`
);

/* ---------- 2. Responsive widths ---------- */

const viewports = [
  ["1920×1080", 1920, 1080],
  ["1440×1000", 1440, 1000],
  ["1366×768", 1366, 768],
  ["1024×768", 1024, 768],
  ["768×1024", 768, 1024],
  ["390×844", 390, 844],
  ["320×568", 320, 568],
];

for (const [label, width, height] of viewports) {
  await fresh(width, height);
  const layout = await evaluate(`
    (() => {
      const overflow = Math.max(document.documentElement.scrollWidth, document.body.scrollWidth) - window.innerWidth;
      const cover = document.querySelector('.cover');
      const title = document.querySelector('.cover__title').getBoundingClientRect();
      const rect = cover.getBoundingClientRect();
      const cta = document.querySelector('.menu-toggle');
      const toggleBox = cta ? cta.getBoundingClientRect() : null;
      return {
        overflow,
        coverHeight: Math.round(rect.height),
        viewport: window.innerHeight,
        titleRight: Math.round(title.right),
        titleBottom: Math.round(title.bottom),
        toggleVisible: cta ? getComputedStyle(cta).display !== 'none' : false,
        toggleSize: toggleBox ? [Math.round(toggleBox.width), Math.round(toggleBox.height)] : null,
        navVisible: getComputedStyle(document.querySelector('.masthead__nav')).display !== 'none',
        ventureOverflow: Array.from(document.querySelectorAll('.venture-row')).some(
          (row) => row.scrollWidth > row.clientWidth + 1
        ),
      };
    })()
  `);

  check(`${label} — no horizontal overflow`, layout.overflow <= 1, `${layout.overflow}px`);
  check(
    `${label} — cover fills viewport`,
    layout.coverHeight >= layout.viewport - 1,
    `${layout.coverHeight}px / ${layout.viewport}px`
  );
  check(
    `${label} — title inside viewport`,
    layout.titleRight <= width + 1 && layout.titleBottom <= layout.coverHeight + 1,
    `right ${layout.titleRight}, bottom ${layout.titleBottom}`
  );
  check(
    `${label} — nav mode correct`,
    width <= 1024 ? layout.toggleVisible && !layout.navVisible : !layout.toggleVisible && layout.navVisible,
    width <= 1024 ? "menu toggle" : "inline nav"
  );
  if (layout.toggleVisible) {
    check(
      `${label} — menu toggle target ≥ 24px`,
      layout.toggleSize[0] >= 24 && layout.toggleSize[1] >= 24,
      layout.toggleSize.join("×")
    );
  }
  check(`${label} — venture rows do not overflow`, !layout.ventureOverflow);
}

/* ---------- 3. Mobile menu behaviour ---------- */

await fresh(390, 844);

const menuOpen = await evaluate(`
  (async () => {
    const toggle = document.querySelector('[data-menu-toggle]');
    toggle.focus();
    toggle.click();
    await new Promise((r) => setTimeout(r, 500));
    const panel = document.querySelector('[data-menu-panel]');
    const style = getComputedStyle(panel);
    return {
      expanded: toggle.getAttribute('aria-expanded'),
      bodyOpen: document.body.classList.contains('menu-open'),
      panelHidden: panel.getAttribute('aria-hidden'),
      panelInert: panel.hasAttribute('inert'),
      panelVisible: style.visibility === 'visible' && Number(style.opacity) > 0.9,
      mainInert: document.querySelector('main').hasAttribute('inert'),
      focusInPanel: panel.contains(document.activeElement),
      activeText: document.activeElement?.textContent?.replace(/\\s+/g, ' ').trim().slice(0, 40),
    };
  })()
`);

check("Menu opens", menuOpen.expanded === "true" && menuOpen.bodyOpen, JSON.stringify(menuOpen));
check("Menu panel becomes visible", menuOpen.panelVisible && menuOpen.panelHidden === "false");
check("Menu panel is interactive", !menuOpen.panelInert);
check("Page behind menu is inert", menuOpen.mainInert);
check("Focus moves into menu", menuOpen.focusInPanel, menuOpen.activeText);

const menuEscape = await evaluate(`
  (async () => {
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    await new Promise((r) => setTimeout(r, 500));
    const toggle = document.querySelector('[data-menu-toggle]');
    return {
      expanded: toggle.getAttribute('aria-expanded'),
      bodyOpen: document.body.classList.contains('menu-open'),
      panelHidden: document.querySelector('[data-menu-panel]').getAttribute('aria-hidden'),
      panelInert: document.querySelector('[data-menu-panel]').hasAttribute('inert'),
      mainInert: document.querySelector('main').hasAttribute('inert'),
      focusOnToggle: document.activeElement === toggle,
      label: toggle.textContent.replace(/\\s+/g, ' ').trim(),
    };
  })()
`);

check(
  "Escape closes menu",
  menuEscape.expanded === "false" && !menuEscape.bodyOpen && menuEscape.panelHidden === "true",
  JSON.stringify(menuEscape)
);
check("Menu closes to inert panel", menuEscape.panelInert && !menuEscape.mainInert);
check("Focus returns to toggle", menuEscape.focusOnToggle, menuEscape.label);

const menuLink = await evaluate(`
  (async () => {
    const toggle = document.querySelector('[data-menu-toggle]');
    toggle.click();
    await new Promise((r) => setTimeout(r, 400));
    const link = document.querySelector('.menu-panel__nav a[href="#story"]');
    link.click();
    await new Promise((r) => setTimeout(r, 300));
    return {
      bodyOpen: document.body.classList.contains('menu-open'),
      expanded: toggle.getAttribute('aria-expanded'),
      hash: location.hash,
    };
  })()
`);

check(
  "Menu link closes menu and navigates",
  !menuLink.bodyOpen && menuLink.expanded === "false" && menuLink.hash === "#story",
  JSON.stringify(menuLink)
);

/* ---------- 4. Form → WhatsApp ---------- */

await fresh(1440, 1000);

const formCheck = await evaluate(`
  (async () => {
    const form = document.querySelector('#contactForm');
    const validWhenEmpty = form.checkValidity();
    const name = form.elements.name;
    const message = form.elements.message;
    name.value = 'Ama Mensah';
    message.value = 'I would like to discuss a studio fitting in Accra.';
    let opened = null;
    const original = window.open;
    window.open = (url) => { opened = String(url); return null; };
    form.requestSubmit();
    await new Promise((r) => setTimeout(r, 300));
    const status = document.querySelector('.form-status').textContent.trim();
    window.open = original;
    return { validWhenEmpty, opened, status };
  })()
`);

check("Form blocks empty submit", formCheck.validWhenEmpty === false);
check(
  "Form opens WhatsApp number",
  (formCheck.opened || "").startsWith("https://wa.me/233504343113?text="),
  (formCheck.opened || "").slice(0, 72)
);
check(
  "WhatsApp message contains the note",
  (formCheck.opened || "").includes(encodeURIComponent("Ama Mensah")) &&
    (formCheck.opened || "").includes(encodeURIComponent("studio fitting")),
  (formCheck.opened || "").slice(0, 120)
);
check("Form status announces next step", /WhatsApp/i.test(formCheck.status), formCheck.status);

/* ---------- 5. Reduced motion ---------- */

await setMotion("reduce");
await send("Page.navigate", { url: PAGE + Date.now() });
await sleep(1700);

const motion = await evaluate(`
  (() => {
    const reveals = Array.from(document.querySelectorAll('.reveal'));
    const hidden = reveals.filter((el) => Number(getComputedStyle(el).opacity) < 1);
    const cover = getComputedStyle(document.querySelector('.cover__media img'));
    return {
      revealCount: reveals.length,
      hidden: hidden.length,
      animation: cover.animationName,
      duration: cover.animationDuration,
      scrollBehavior: getComputedStyle(document.documentElement).scrollBehavior,
    };
  })()
`);

check(
  "Reduced motion shows all content",
  motion.hidden === 0,
  `${motion.revealCount} reveals, ${motion.hidden} hidden`
);
check("Reduced motion removes cover animation", motion.animation === "none", motion.duration);
check("Reduced motion disables smooth scroll", motion.scrollBehavior === "auto", motion.scrollBehavior);

/* ---------- 6. Console / network health ---------- */

await setMotion("no-preference");
consoleErrors = [];
failedRequests = [];
await setViewport(1440, 1000);
await send("Page.navigate", { url: PAGE + Date.now() });
await sleep(2400);
await evaluate(`
  (async () => {
    const max = document.documentElement.scrollHeight - window.innerHeight;
    for (let y = 0; y <= max; y += 600) {
      window.scrollTo(0, y);
      await new Promise((r) => setTimeout(r, 70));
    }
    window.scrollTo(0, 0);
    return true;
  })()
`);
await sleep(700);

check("No console errors", consoleErrors.length === 0, consoleErrors.join(" | "));
check("No failed requests", failedRequests.length === 0, JSON.stringify(failedRequests.slice(0, 5)));

tracking = false;

/* ---------- Summary ---------- */

const failures = results.filter((r) => !r.pass);
console.log(`\n${results.length - failures.length}/${results.length} checks passed.`);
if (failures.length) {
  console.log("\nFailures:");
  failures.forEach((f) => console.log(`- ${f.name}${f.detail ? ` (${f.detail})` : ""}`));
}

await fs.writeFile(
  `${OUT}/audit-report.json`,
  JSON.stringify({ date: new Date().toISOString(), results }, null, 2)
);
console.log(`Report: ${OUT}/audit-report.json`);

ws.close();
process.exit(failures.length ? 1 : 0);
