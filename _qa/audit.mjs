import process from "node:process";
import fs from "node:fs/promises";
import { fileURLToPath } from "node:url";

/* =========================================================================
   NANA KOJO ADJEI — STUDY 01
   Structural, responsive, interaction and reduced-motion audit.

   Local:  node _qa/audit.mjs
   Live:   AUDIT_PAGE='https://nanaadjei.com/?audit=' node _qa/audit.mjs

   Requires Chrome on :9222 and, for local runs, a static server on :8000.
   ========================================================================= */

const HOST = "http://127.0.0.1:9222";
const PAGE = process.env.AUDIT_PAGE || "http://localhost:8000/?audit=";
const OUT = fileURLToPath(new URL("./", import.meta.url));
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

const results = [];
const check = (name, pass, detail = "") => {
  results.push({ name, pass: Boolean(pass), detail: String(detail ?? "") });
  console.log(`${pass ? "PASS" : "FAIL"}  ${name}${detail ? ` — ${detail}` : ""}`);
};

const targets = await fetch(`${HOST}/json/list`).then((response) => response.json());
const target = targets.find((item) => item.type === "page");
if (!target) throw new Error("No page target found");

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
  const message = JSON.parse(event.data);
  if (message.id) {
    const job = pending.get(message.id);
    if (!job) return;
    pending.delete(message.id);
    if (message.error) job.reject(new Error(JSON.stringify(message.error)));
    else job.resolve(message.result);
    return;
  }
  if (!tracking) return;
  if (message.method === "Runtime.consoleAPICalled" && message.params.type === "error") {
    consoleErrors.push(
      message.params.args
        .map((arg) => arg.value ?? arg.description ?? "")
        .join(" ")
        .slice(0, 300)
    );
  }
  if (message.method === "Runtime.exceptionThrown") {
    consoleErrors.push(
      (
        message.params.exceptionDetails.exception?.description ||
        message.params.exceptionDetails.text ||
        ""
      ).slice(0, 300)
    );
  }
  if (message.method === "Network.loadingFailed") {
    const error = message.params.errorText || "unknown";
    if (error.includes("ERR_ABORTED")) return;
    failedRequests.push({ type: message.params.type, error });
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
  const result = await send("Runtime.evaluate", {
    expression,
    returnByValue: true,
    awaitPromise: true,
  });
  if (result.exceptionDetails) {
    throw new Error(
      result.exceptionDetails.exception?.description || result.exceptionDetails.text
    );
  }
  return result.result.value;
};

const key = async (keyName, code, virtualKey, modifiers = 0) => {
  await send("Input.dispatchKeyEvent", {
    type: "keyDown",
    key: keyName,
    code,
    windowsVirtualKeyCode: virtualKey,
    nativeVirtualKeyCode: virtualKey,
    modifiers,
  });
  await send("Input.dispatchKeyEvent", {
    type: "keyUp",
    key: keyName,
    code,
    windowsVirtualKeyCode: virtualKey,
    nativeVirtualKeyCode: virtualKey,
    modifiers,
  });
};

const setViewport = (width, height) =>
  send("Emulation.setDeviceMetricsOverride", {
    width,
    height,
    deviceScaleFactor: 1,
    mobile: width < 1024,
    screenWidth: width,
    screenHeight: height,
  });

const setMotion = (value) =>
  send("Emulation.setEmulatedMedia", {
    features: [{ name: "prefers-reduced-motion", value }],
  });

const waitFor = async (expression, timeout = 20000) => {
  const start = Date.now();
  while (Date.now() - start < timeout) {
    const ready = await evaluate(expression).catch(() => false);
    if (ready) return true;
    await sleep(250);
  }
  throw new Error(`Timed out waiting for ${expression}`);
};

const fresh = async (width, height) => {
  await setViewport(width, height);
  await setMotion("no-preference");
  await send("Page.navigate", { url: `${PAGE}${Date.now()}` });
  await waitFor(
    "document.readyState === 'complete' && !!document.querySelector('#hero-title')"
  );
  await sleep(450);
  await evaluate(`
    (async () => {
      await document.fonts.ready;
      const images = Array.from(document.images).filter((img) => img.getAttribute('src'));
      window.__imgLoading = images.map((img) => img.getAttribute('loading'));
      images.forEach((img) => {
        img.loading = 'eager';
        img.decoding = 'sync';
      });
      await Promise.all(images.map((img) => {
        if (img.complete) return Promise.resolve();
        return new Promise((resolve) => {
          img.addEventListener('load', resolve, { once: true });
          img.addEventListener('error', resolve, { once: true });
        });
      }));
      await new Promise((resolve) => setTimeout(resolve, 300));
      return true;
    })()
  `);
};

await send("Page.enable");
await send("Runtime.enable");
await send("Network.enable");
await send("Network.setCacheDisabled", { cacheDisabled: true });
await send("Page.bringToFront");
try {
  await send("Emulation.setFocusEmulationEnabled", { enabled: true });
} catch {
  // Older Chrome builds may not expose focus emulation; physical key events still work.
}

tracking = true;

/* ------------------------------ 1. Structure ------------------------------ */

await fresh(1440, 1000);

const structure = await evaluate(`
  (() => {
    const sections = Array.from(document.querySelectorAll('main > section'));
    const anchors = Array.from(document.querySelectorAll('a[href^="#"]'))
      .map((link) => link.getAttribute('href').slice(1))
      .filter((id) => id && id !== 'main');
    const brokenAnchors = [...new Set(anchors)].filter((id) => !document.getElementById(id));
    const schema = JSON.parse(
      document.querySelector('script[type="application/ld+json"]').textContent
    );
    const images = Array.from(document.images)
      .filter((img) => img.getAttribute('src'))
      .map((img, index) => ({
        src: img.getAttribute('src'),
        natural: img.naturalWidth,
        alt: img.getAttribute('alt'),
        loading: window.__imgLoading?.[index] ?? img.getAttribute('loading'),
        inPreview: Boolean(img.closest('.index__preview')),
      }));
    const unlabelledLinks = Array.from(document.querySelectorAll('a[href]')).filter(
      (link) =>
        !(link.textContent || '').trim() &&
        !link.getAttribute('aria-label') &&
        !link.getAttribute('aria-labelledby')
    );
    const unlabelledButtons = Array.from(document.querySelectorAll('button')).filter(
      (button) =>
        !(button.textContent || '').trim() &&
        !button.getAttribute('aria-label') &&
        !button.getAttribute('aria-labelledby')
    );
    return {
      ids: sections.map((section) => section.id),
      sectionCount: sections.length,
      ventures: document.querySelectorAll('.venture').length,
      indexRows: document.querySelectorAll('[data-index-link]').length,
      frames: document.querySelectorAll('.frame[data-lightbox]').length,
      h1: document.querySelectorAll('h1').length,
      h1Text: document.querySelector('h1')?.textContent.replace(/\\s+/g, ' ').trim(),
      skip: document.querySelector('.skip-link')?.getAttribute('href'),
      landmarks: {
        header: document.querySelectorAll('header.site-header').length,
        main: document.querySelectorAll('main').length,
        footer: document.querySelectorAll('footer.site-footer').length,
      },
      logo: Boolean(document.querySelector('#nka-logo')),
      logoUses: document.querySelectorAll('use[href="#nka-logo"]').length,
      brokenAnchors,
      images,
      unlabelledLinks: unlabelledLinks.length,
      unlabelledButtons: unlabelledButtons.length,
      fonts: {
        loaded: Array.from(document.fonts)
          .filter((font) => font.status === 'loaded')
          .map((font) => font.family.replace(/["']/g, '')),
        fraunces: document.fonts.check('16px "Fraunces"'),
        manrope: document.fonts.check('16px "Manrope"'),
        spaceMono: document.fonts.check('16px "Space Mono"'),
      },
      fontFamilies: {
        body: getComputedStyle(document.body).fontFamily,
        display: getComputedStyle(document.querySelector('.display')).fontFamily,
      },
      canonical: document.querySelector('link[rel="canonical"]')?.href,
      ogImage: document.querySelector('meta[property="og:image"]')?.content,
      title: document.title,
      description: document.querySelector('meta[name="description"]')?.content,
      themeColor: document.querySelector('meta[name="theme-color"]')?.content,
      manifest: document.querySelector('link[rel="manifest"]')?.getAttribute('href'),
      schema,
      overflow:
        Math.max(document.documentElement.scrollWidth, document.body.scrollWidth) -
        window.innerWidth,
    };
  })()
`);

const expectedSections = [
  "top",
  "preface",
  "index",
  "story",
  "work",
  "sound",
  "beyond",
  "gallery",
  "contact",
];

check(
  "Nine sections in order",
  JSON.stringify(structure.ids) === JSON.stringify(expectedSections),
  structure.ids.join(" → ")
);
check("Six ventures", structure.ventures === 6, structure.ventures);
check("Six index rows", structure.indexRows === 6, structure.indexRows);
check("Five gallery frames", structure.frames === 5, structure.frames);
check("Exactly one h1", structure.h1 === 1, structure.h1Text);
check("Skip link targets main", structure.skip === "#main", structure.skip);
check(
  "Landmarks present",
  structure.landmarks.header === 1 &&
    structure.landmarks.main === 1 &&
    structure.landmarks.footer === 1,
  JSON.stringify(structure.landmarks)
);
check("Logo symbol present and reused", structure.logo && structure.logoUses >= 3, `${structure.logoUses} uses`);
check("All fragment links resolve", structure.brokenAnchors.length === 0, structure.brokenAnchors.join(", "));
check(
  "Fraunces, Manrope and Space Mono loaded",
  structure.fonts.fraunces &&
    structure.fonts.manrope &&
    structure.fonts.spaceMono &&
    ["Fraunces", "Manrope", "Space Mono"].every((family) =>
      structure.fonts.loaded.includes(family)
    ),
  `${structure.fontFamilies.display.split(",")[0]} / ${structure.fontFamilies.body.split(",")[0]} — ${structure.fonts.loaded.join(", ")}`
);
check("Canonical URL", structure.canonical === "https://nanaadjei.com/", structure.canonical);
check("OG image declared", /assets\/og\.jpg(\?.*)?$/.test(structure.ogImage || ""), structure.ogImage);
check("Theme colour is paper", structure.themeColor === "#f2eee4", structure.themeColor);
check("Web manifest linked", structure.manifest === "site.webmanifest", structure.manifest);
check("Title is set", /Nana Kojo Adjei/.test(structure.title), structure.title);
check(
  "Description is set",
  (structure.description || "").length > 80,
  `${(structure.description || "").length} chars`
);
check(
  "Structured data is Person with public email",
  structure.schema?.["@type"] === "Person" &&
    structure.schema?.email === "fkmediahouse@gmail.com",
  structure.schema?.email
);
check(
  "Structured data lists six ventures",
  Array.isArray(structure.schema?.worksFor) && structure.schema.worksFor.length === 6,
  structure.schema?.worksFor?.length
);
check(
  "Every link and button has a name",
  structure.unlabelledLinks === 0 && structure.unlabelledButtons === 0,
  `${structure.unlabelledLinks} links, ${structure.unlabelledButtons} buttons`
);
check("No horizontal overflow at 1440", structure.overflow <= 1, `${structure.overflow}px`);

const images = structure.images;
const badImages = images.filter((image) => !image.natural);
check(
  "All images load",
  badImages.length === 0,
  badImages.map((image) => image.src).join(", ") || `${images.length} images`
);

const contentImages = images.filter((image) => !image.inPreview);
const missingAlt = contentImages.filter((image) => !image.alt || !image.alt.trim());
check(
  "Content images have alt text",
  missingAlt.length === 0,
  missingAlt.map((image) => image.src).join(", ")
);
check(
  "Index preview is decorative",
  images.filter((image) => image.inPreview).every((image) => image.alt === ""),
  "alt=\"\""
);

const eagerBelowFold = images.filter(
  (image, index) => index > 0 && image.loading !== "lazy"
);
check(
  "Below-fold images are lazy",
  eagerBelowFold.length === 0,
  eagerBelowFold.map((image) => image.src).join(", ") ||
    `${images.length - 1} lazy`
);

const staleImages = images.filter((image) =>
  /kimberrys|fk-lounge|furniture-|lounge-/.test(image.src || "")
);
check("No Kimberrys/FK Lounge photography", staleImages.length === 0, staleImages.map((image) => image.src).join(", "));

/* ----------------------------- 2. Responsive ------------------------------ */

const viewports = [
  ["1920×1080", 1920, 1080],
  ["1440×1000", 1440, 1000],
  ["1366×768", 1366, 768],
  ["1024×768", 1024, 768],
  ["768×1024", 768, 1024],
  ["390×844", 390, 844],
  ["320×640", 320, 640],
];

for (const [label, width, height] of viewports) {
  await fresh(width, height);
  const layout = await evaluate(`
    (() => {
      const overflow =
        Math.max(document.documentElement.scrollWidth, document.body.scrollWidth) -
        window.innerWidth;
      const title = document.querySelector('#hero-title').getBoundingClientRect();
      const toggle = document.querySelector('[data-menu-toggle]');
      const nav = document.querySelector('.site-nav');
      const preview = document.querySelector('.index__preview');
      const toggleBox = toggle ? toggle.getBoundingClientRect() : null;
      const displayOverflow = Array.from(document.querySelectorAll('.display')).filter(
        (heading) => {
          const box = heading.getBoundingClientRect();
          return box.right > window.innerWidth + 1 || box.left < -1;
        }
      ).length;
      return {
        overflow,
        titleRight: Math.round(title.right),
        titleBottom: Math.round(title.bottom),
        heroBottom: Math.round(document.querySelector('#top').getBoundingClientRect().bottom),
        toggleVisible: getComputedStyle(toggle).display !== 'none',
        toggleSize: toggleBox ? [Math.round(toggleBox.width), Math.round(toggleBox.height)] : null,
        navVisible: getComputedStyle(nav).display !== 'none',
        previewVisible: getComputedStyle(preview).display !== 'none',
        displayOverflow,
        heroImage: document.querySelector('.hero__image img')?.naturalWidth || 0,
      };
    })()
  `);

  check(`${label} — no horizontal overflow`, layout.overflow <= 1, `${layout.overflow}px`);
  check(
    `${label} — hero title inside the grid`,
    layout.titleRight <= width + 1 && layout.titleBottom <= layout.heroBottom + 1,
    `right ${layout.titleRight}, bottom ${layout.titleBottom} / ${layout.heroBottom}`
  );
  check(
    `${label} — display headings fit`,
    layout.displayOverflow === 0,
    `${layout.displayOverflow} overflowing`
  );
  check(
    `${label} — navigation mode`,
    width <= 1080
      ? layout.toggleVisible && !layout.navVisible
      : !layout.toggleVisible && layout.navVisible,
    width <= 1080 ? "menu toggle" : "inline nav"
  );
  check(
    `${label} — index preview mode`,
    width <= 1000 ? !layout.previewVisible : layout.previewVisible,
    layout.previewVisible ? "sticky preview" : "hidden"
  );
  check(`${label} — hero image renders`, layout.heroImage > 0, `${layout.heroImage}px`);

  if (layout.toggleVisible) {
    check(
      `${label} — menu toggle target ≥ 28px`,
      layout.toggleSize[0] >= 28 && layout.toggleSize[1] >= 28,
      layout.toggleSize.join("×")
    );
  }
}

/* --------------------------- 3. Index preview ----------------------------- */

await fresh(1440, 1000);
await evaluate(`
  (() => {
    document.documentElement.style.scrollBehavior = 'auto';
    document.querySelectorAll('[data-reveal]').forEach((el) => el.classList.add('is-revealed'));
    const index = document.querySelector('#index');
    window.scrollTo(0, index.getBoundingClientRect().top + scrollY - 60);
    const link = document.querySelectorAll('[data-index-link]')[1];
    link.dispatchEvent(new MouseEvent('mouseenter', { bubbles: true }));
    link.focus();
  })()
`);
await sleep(800);

const indexState = JSON.parse(
  await evaluate(`
    JSON.stringify({
      firstRow: document.querySelectorAll('[data-index-link]')[0].innerText.replace(/\\s+/g, ' ').trim(),
      activeRow: document.querySelectorAll('[data-index-link]')[1].classList.contains('is-active'),
      previewNum: document.querySelector('[data-preview-num]').textContent.trim(),
      previewCaption: document.querySelector('[data-preview-caption]').textContent.trim(),
      previewSrc: document.querySelector('[data-preview-img]').getAttribute('src'),
      previewLoaded: document.querySelector('[data-preview-img]').naturalWidth > 0
    })
  `)
);

check("Index: row 1 stays intact", indexState.firstRow.startsWith("01 Story"), indexState.firstRow.slice(0, 50));
check("Index: active row follows focus", indexState.activeRow);
check("Index: preview number updates", indexState.previewNum === "02", indexState.previewNum);
check(
  "Index: preview caption updates",
  indexState.previewCaption === "02 / Ventures — Six businesses, one point of view.",
  indexState.previewCaption
);
check(
  "Index: preview image updates",
  indexState.previewSrc.endsWith("couture.webp") && indexState.previewLoaded,
  indexState.previewSrc
);

/* -------------------------------- 4. Menu --------------------------------- */

await fresh(390, 844);
await evaluate(`
  (async () => {
    document.querySelector('[data-menu-toggle]').click();
    await new Promise((resolve) => setTimeout(resolve, 500));
  })()
`);

const menuOpen = JSON.parse(
  await evaluate(`
    JSON.stringify({
      open: document.querySelector('[data-menu-panel]').classList.contains('is-open'),
      expanded: document.querySelector('[data-menu-toggle]').getAttribute('aria-expanded'),
      ariaHidden: document.querySelector('[data-menu-panel]').getAttribute('aria-hidden'),
      bodyOpen: document.body.classList.contains('menu-open'),
      mainInert: document.querySelector('main').hasAttribute('inert'),
      panelVisible: getComputedStyle(document.querySelector('[data-menu-panel]')).visibility === 'visible',
      focusInPanel: document.querySelector('[data-menu-panel]').contains(document.activeElement),
      focusText: (document.activeElement.textContent || '').replace(/\\s+/g, ' ').trim().slice(0, 40)
    })
  `)
);

check(
  "Menu opens and locks the page",
  menuOpen.open && menuOpen.expanded === "true" && menuOpen.ariaHidden === "false" &&
    menuOpen.bodyOpen && menuOpen.mainInert && menuOpen.panelVisible
);
check("Menu moves focus inside", menuOpen.focusInPanel, menuOpen.focusText);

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

check("Menu traps Tab at the end", trap.prevented && trap.focusedFirst, trap.focusText);

await key("Escape", "Escape", 27);
await sleep(500);

const menuClosed = JSON.parse(
  await evaluate(`
    JSON.stringify({
      open: document.querySelector('[data-menu-panel]').classList.contains('is-open'),
      bodyOpen: document.body.classList.contains('menu-open'),
      mainInert: document.querySelector('main').hasAttribute('inert'),
      focusOnToggle: document.activeElement === document.querySelector('[data-menu-toggle]')
    })
  `)
);

check(
  "Escape closes menu and restores focus",
  !menuClosed.open && !menuClosed.bodyOpen && !menuClosed.mainInert && menuClosed.focusOnToggle,
  JSON.stringify(menuClosed)
);

const menuLink = JSON.parse(
  await evaluate(`
    (async () => {
      const toggle = document.querySelector('[data-menu-toggle]');
      toggle.click();
      await new Promise((resolve) => setTimeout(resolve, 400));
      document.querySelector('.menu__nav a[href="#story"]').click();
      await new Promise((resolve) => setTimeout(resolve, 350));
      return JSON.stringify({
        open: document.querySelector('[data-menu-panel]').classList.contains('is-open'),
        bodyOpen: document.body.classList.contains('menu-open'),
        expanded: toggle.getAttribute('aria-expanded'),
        hash: location.hash
      });
    })()
  `)
);

check(
  "Menu link closes the menu and navigates",
  !menuLink.open && !menuLink.bodyOpen && menuLink.expanded === "false" && menuLink.hash === "#story",
  JSON.stringify(menuLink)
);

/* ------------------------------ 5. Lightbox ------------------------------- */

await fresh(1440, 1000);
await evaluate(`
  (() => {
    document.documentElement.style.scrollBehavior = 'auto';
    document.querySelectorAll('[data-reveal]').forEach((el) => el.classList.add('is-revealed'));
    const trigger = document.querySelectorAll('[data-lightbox]')[0];
    window.scrollTo(0, document.querySelector('#gallery').getBoundingClientRect().top + scrollY + 120);
    trigger.click();
  })()
`);
await sleep(700);

const lightboxOpen = JSON.parse(
  await evaluate(`
    JSON.stringify({
      open: document.getElementById('lightbox').open,
      bodyOpen: document.body.classList.contains('lightbox-open'),
      focusOnClose: document.activeElement === document.querySelector('[data-lightbox-close]'),
      src: document.querySelector('[data-lightbox-img]').getAttribute('src'),
      natural: document.querySelector('[data-lightbox-img]').naturalWidth,
      caption: document.getElementById('lightbox-caption').textContent.trim()
    })
  `)
);

check("Lightbox opens as a dialog", lightboxOpen.open && lightboxOpen.bodyOpen);
check("Lightbox moves focus to close", lightboxOpen.focusOnClose);
check(
  "Lightbox loads image and caption",
  Boolean(lightboxOpen.src) && lightboxOpen.natural > 0 && lightboxOpen.caption.length > 3,
  lightboxOpen.caption
);

const firstSrc = lightboxOpen.src;
await key("ArrowRight", "ArrowRight", 39);
await sleep(500);

const lightboxNext = JSON.parse(
  await evaluate(`
    JSON.stringify({
      src: document.querySelector('[data-lightbox-img]').getAttribute('src'),
      caption: document.getElementById('lightbox-caption').textContent.trim()
    })
  `)
);
check("Lightbox arrow advances", lightboxNext.src !== firstSrc, lightboxNext.caption);

await key("Escape", "Escape", 27);
await sleep(500);

const lightboxClosed = JSON.parse(
  await evaluate(`
    JSON.stringify({
      open: document.getElementById('lightbox').open,
      bodyOpen: document.body.classList.contains('lightbox-open'),
      focusReturned: document.activeElement === document.querySelectorAll('[data-lightbox]')[0]
    })
  `)
);
check(
  "Escape closes lightbox and restores focus",
  !lightboxClosed.open && !lightboxClosed.bodyOpen && lightboxClosed.focusReturned,
  JSON.stringify(lightboxClosed)
);

/* ----------------------------- 6. Copy email ------------------------------ */

try {
  await send("Browser.grantPermissions", {
    origin: new URL(PAGE).origin,
    permissions: ["clipboardReadWrite", "clipboardSanitizedWrite"],
  });
} catch {
  // Clipboard permission may not be grantable on remote targets.
}

await evaluate(`
  (() => {
    document.querySelector('#contact').scrollIntoView();
    document.querySelector('[data-copy-email]').click();
  })()
`);
await sleep(500);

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

check("Copy button targets the public email", copyState.email === "fkmediahouse@gmail.com", copyState.email);
check("Copy button reports success", /Copied/i.test(copyState.status), copyState.status);
check("Copy button gives feedback", /Copied|Try again/.test(copyState.label), copyState.label);
await sleep(4200);
const copyReset = await evaluate(`document.querySelector('[data-copy-email]').textContent.trim()`);
check("Copy button resets", copyReset === "Copy", copyReset);

/* ------------------------------- 7. Form ---------------------------------- */

const formState = JSON.parse(
  await evaluate(`
    (async () => {
      const form = document.getElementById('contactForm');
      const emptyInvalid = !form.checkValidity();
      form.elements.name.value = 'Ama Mensah';
      form.elements.email.value = 'ama@example.com';
      form.elements.interest.value = 'A French Kiss DJ booking';
      form.elements.message.value = 'We would like to book a set in London in March.';

      let opened = null;
      const originalOpen = window.open;
      window.open = (url) => {
        opened = String(url);
        return { closed: false };
      };
      form.querySelector('button[value="whatsapp"]').click();
      await new Promise((resolve) => setTimeout(resolve, 400));
      const waStatus = document.querySelector('.form-status').textContent.trim();
      window.open = originalOpen;

      form.querySelector('button[value="email"]').click();
      await new Promise((resolve) => setTimeout(resolve, 400));
      const emailStatus = document.querySelector('.form-status').textContent.trim();

      return JSON.stringify({ emptyInvalid, opened, waStatus, emailStatus });
    })()
  `)
);

check("Form blocks empty submit", formState.emptyInvalid);
check(
  "WhatsApp route opens the public number",
  (formState.opened || "").startsWith("https://wa.me/233504343113?text="),
  (formState.opened || "").slice(0, 72)
);
check(
  "WhatsApp note contains the message",
  (formState.opened || "").includes(encodeURIComponent("We would like to book a set")) &&
    (formState.opened || "").includes(encodeURIComponent("Ama Mensah")),
  "name + note included"
);
check("WhatsApp status confirms", /WhatsApp/i.test(formState.waStatus), formState.waStatus);
check("Email route opens the mail app", /email app/i.test(formState.emailStatus), formState.emailStatus);

/* --------------------------- 8. Clocks / nav ------------------------------ */

const clocks = JSON.parse(
  await evaluate(`
    JSON.stringify([...document.querySelectorAll('[data-clock]')].map((node) => ({
      zone: node.dataset.clock,
      value: node.textContent.trim()
    })))
  `)
);

check(
  "Clocks render HH:MM in both cities",
  clocks.length >= 4 &&
    clocks.some((clock) => clock.zone === "Africa/Accra") &&
    clocks.some((clock) => clock.zone === "Europe/London") &&
    clocks.every((clock) => /^\d{2}:\d{2}$/.test(clock.value)),
  JSON.stringify(clocks.slice(0, 4))
);

await evaluate(`
  (() => {
    const target = document.querySelector('#sound');
    window.scrollTo({ top: target.getBoundingClientRect().top + scrollY + 200, behavior: 'instant' });
    window.dispatchEvent(new Event('scroll'));
  })()
`);
await sleep(900);

const navState = JSON.parse(
  await evaluate(`
    JSON.stringify({
      current: [...document.querySelectorAll('[data-nav]')]
        .filter((link) => link.getAttribute('aria-current') === 'true')
        .map((link) => link.dataset.nav),
      scrolled: document.querySelector('[data-header]').classList.contains('is-scrolled'),
      progress: document.querySelector('[data-progress]').style.width
    })
  `)
);

check("Active nav follows the section", navState.current.includes("sound"), navState.current.join(","));
check("Header enters scrolled state", navState.scrolled);
check("Reading progress updates", parseFloat(navState.progress) > 0, navState.progress);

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

check("Reveals run on scroll", revealState.contactRevealed, `${revealState.revealed}/${revealState.total}`);

/* ------------------------------- 9. 404 ----------------------------------- */

const notFoundUrl = new URL("404.html", PAGE).href;
await setViewport(390, 844);
await setMotion("no-preference");
await send("Page.navigate", { url: `${notFoundUrl}?t=${Date.now()}` });
await waitFor("document.readyState === 'complete' && !!document.querySelector('.error-title')");
await sleep(600);

const notFound = JSON.parse(
  await evaluate(`
    JSON.stringify({
      title: document.title,
      heading: document.querySelector('.error-title').textContent.replace(/\\s+/g, ' ').trim(),
      backLink: document.querySelector('.error-actions a[href="/"]')?.getAttribute('href'),
      panels: document.querySelectorAll('.error-link').length,
      overflow:
        Math.max(document.documentElement.scrollWidth, document.body.scrollWidth) -
        window.innerWidth,
      fonts: document.fonts.check('16px "Fraunces"') && document.fonts.check('16px "Manrope"')
    })
  `)
);

check("404: branded title", /Page not found/.test(notFound.title), notFound.title);
check("404: message and links present", /isn’t in/.test(notFound.heading) && notFound.backLink === "/" && notFound.panels === 5, `${notFound.panels} chapter links`);
check("404: no overflow at 390", notFound.overflow <= 1, `${notFound.overflow}px`);
check("404: new font system loads", notFound.fonts);

/* -------------------------- 10. Reduced motion ---------------------------- */

await setMotion("reduce");
await setViewport(1024, 800);
await send("Page.navigate", { url: `${PAGE}${Date.now()}` });
await waitFor("document.readyState === 'complete' && !!document.querySelector('#hero-title')");
await sleep(900);

const reduced = JSON.parse(
  await evaluate(`
    JSON.stringify({
      hiddenReveals: [...document.querySelectorAll('[data-reveal]')]
        .filter((el) => !el.classList.contains('is-revealed') || Number(getComputedStyle(el).opacity) < 0.99).length,
      revealTotal: document.querySelectorAll('[data-reveal]').length,
      marqueeAnimation: getComputedStyle(document.querySelector('.marquee__track')).animationName,
      scrollBehavior: getComputedStyle(document.documentElement).scrollBehavior
    })
  `)
);

check(
  "Reduced motion reveals everything",
  reduced.hiddenReveals === 0,
  `${reduced.hiddenReveals} hidden of ${reduced.revealTotal}`
);
check("Reduced motion stops the marquee", reduced.marqueeAnimation === "none", reduced.marqueeAnimation);
check("Reduced motion disables smooth scroll", reduced.scrollBehavior === "auto", reduced.scrollBehavior);

/* ------------------------ 11. Console and network ------------------------- */

await setMotion("no-preference");
consoleErrors = [];
failedRequests = [];
await fresh(1440, 1000);
await evaluate(`
  (async () => {
    const max = document.documentElement.scrollHeight - window.innerHeight;
    for (let y = 0; y <= max; y += 700) {
      window.scrollTo(0, y);
      await new Promise((resolve) => setTimeout(resolve, 70));
    }
    window.scrollTo(0, 0);
    return true;
  })()
`);
await sleep(800);

check("No console errors", consoleErrors.length === 0, consoleErrors.join(" | "));
check("No failed requests", failedRequests.length === 0, JSON.stringify(failedRequests.slice(0, 5)));

tracking = false;

/* -------------------------------- Summary --------------------------------- */

const failures = results.filter((result) => !result.pass);
console.log(`\n${results.length - failures.length}/${results.length} checks passed.`);
if (failures.length) {
  console.log("\nFailures:");
  for (const failure of failures) {
    console.log(`- ${failure.name}${failure.detail ? ` (${failure.detail})` : ""}`);
  }
}

await fs.writeFile(
  `${OUT}audit-report.json`,
  JSON.stringify(
    {
      date: new Date().toISOString(),
      page: PAGE,
      total: results.length,
      passed: results.length - failures.length,
      results,
    },
    null,
    2
  )
);
console.log(`Report: ${OUT}audit-report.json`);

ws.close();
process.exit(failures.length ? 1 : 0);
