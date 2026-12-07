/* =========================================================
   Nana Kojo Adjei — Issue 01
   No dependencies. Small, focused, progressively enhanced.
   ========================================================= */

(() => {
  "use strict";

  const $ = (selector, root = document) => root.querySelector(selector);
  const $$ = (selector, root = document) => Array.from(root.querySelectorAll(selector));
  const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  /* ---------- Masthead state ---------- */

  const header = $("[data-header]");
  let headerTicking = false;

  const updateHeader = () => {
    if (!header) return;
    header.classList.toggle("is-scrolled", window.scrollY > 32);
    headerTicking = false;
  };

  updateHeader();
  window.addEventListener(
    "scroll",
    () => {
      if (!headerTicking) {
        window.requestAnimationFrame(updateHeader);
        headerTicking = true;
      }
    },
    { passive: true }
  );

  /* ---------- Menu ---------- */

  const menuToggle = $("[data-menu-toggle]");
  const menuPanel = $("[data-menu-panel]");
  const menuLabel = $(".menu-toggle__label", menuToggle || document);
  const menuInert = $$("[data-menu-inert]");
  const main = $("main");
  const footer = $(".site-footer");
  let lastFocused = null;

  const setMenu = (open) => {
    if (!menuToggle || !menuPanel) return;

    document.body.classList.toggle("menu-open", open);
    menuToggle.setAttribute("aria-expanded", String(open));
    menuPanel.setAttribute("aria-hidden", String(!open));
    menuPanel.toggleAttribute("inert", !open);

    if (menuLabel) menuLabel.textContent = open ? "Close" : "Menu";

    main?.toggleAttribute("inert", open);
    footer?.toggleAttribute("inert", open);
    menuInert.forEach((element) => element.toggleAttribute("inert", open));

    if (open) {
      lastFocused = document.activeElement;
      window.requestAnimationFrame(() => {
        window.requestAnimationFrame(() => {
          if (!document.body.classList.contains("menu-open")) return;
          $("a", menuPanel)?.focus();
        });
      });
    } else if (lastFocused instanceof HTMLElement) {
      lastFocused.focus();
    }
  };

  menuToggle?.addEventListener("click", () => {
    setMenu(!document.body.classList.contains("menu-open"));
  });

  $$("a", menuPanel || document).forEach((link) => {
    link.addEventListener("click", () => setMenu(false));
  });

  document.addEventListener("keydown", (event) => {
    if (!document.body.classList.contains("menu-open")) return;

    if (event.key === "Escape") {
      setMenu(false);
      return;
    }

    if (event.key !== "Tab" || !menuToggle || !menuPanel) return;

    const focusables = [menuToggle, ...$$("a, button", menuPanel)].filter(
      (element) => !element.hasAttribute("disabled") && element.offsetParent !== null
    );
    if (!focusables.length) return;

    const first = focusables[0];
    const last = focusables[focusables.length - 1];

    if (event.shiftKey && document.activeElement === first) {
      event.preventDefault();
      last.focus();
    } else if (!event.shiftKey && document.activeElement === last) {
      event.preventDefault();
      first.focus();
    }
  });

  window.addEventListener("resize", () => {
    if (window.innerWidth > 1024 && document.body.classList.contains("menu-open")) {
      setMenu(false);
    }
  });

  /* ---------- Active navigation ---------- */

  const navLinks = new Map(
    $$(".masthead__nav a").map((link) => [link.getAttribute("href")?.replace("#", ""), link])
  );

  if ("IntersectionObserver" in window && navLinks.size) {
    const navObserver = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          if (!entry.isIntersecting) return;
          navLinks.forEach((link) => link.classList.remove("is-active"));
          navLinks.get(entry.target.id)?.classList.add("is-active");
        });
      },
      { rootMargin: "-44% 0px -52% 0px", threshold: 0 }
    );

    navLinks.forEach((_, id) => {
      const section = document.getElementById(id);
      if (section) navObserver.observe(section);
    });
  }

  /* ---------- Reveals ---------- */

  const revealItems = $$(".reveal");

  if (!("IntersectionObserver" in window) || reduceMotion) {
    revealItems.forEach((item) => item.classList.add("is-in"));
  } else {
    const revealObserver = new IntersectionObserver(
      (entries, observer) => {
        entries.forEach((entry) => {
          if (!entry.isIntersecting) return;
          entry.target.classList.add("is-in");
          observer.unobserve(entry.target);
        });
      },
      { threshold: 0.12, rootMargin: "0px 0px -6% 0px" }
    );

    revealItems.forEach((item) => revealObserver.observe(item));
  }

  /* ---------- Accra & London clocks ---------- */

  const clockOptions = {
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  };

  const accraFormatter = new Intl.DateTimeFormat("en-GB", {
    ...clockOptions,
    timeZone: "Africa/Accra",
  });

  const londonFormatter = new Intl.DateTimeFormat("en-GB", {
    ...clockOptions,
    timeZone: "Europe/London",
  });

  const updateClock = () => {
    const now = new Date();
    const accraTime = accraFormatter.format(now);
    const londonTime = londonFormatter.format(now);

    $$("[data-accra-time]").forEach((node) => {
      node.textContent = accraTime;
    });

    $$("[data-london-time]").forEach((node) => {
      node.textContent = londonTime;
    });
  };

  updateClock();
  window.setInterval(updateClock, 30000);

  const year = $("[data-year]");
  if (year) year.textContent = String(new Date().getFullYear());

  /* ---------- Contact form → WhatsApp ---------- */

  const form = $("#contactForm");
  const formStatus = $(".form-status", form || document);

  form?.addEventListener("submit", (event) => {
    event.preventDefault();

    if (!form.reportValidity()) return;

    const data = new FormData(form);
    const name = String(data.get("name") || "").trim();
    const email = String(data.get("email") || "").trim();
    const interest = String(data.get("interest") || "").trim();
    const message = String(data.get("message") || "").trim();

    const lines = [
      "Hello Nana Kojo,",
      "",
      `My name is ${name}.`,
      "",
      `I'm reaching out about: ${interest}.`,
      "",
      message,
    ];

    if (email) {
      lines.push("", `Email: ${email}`);
    }

    const whatsappUrl = `https://wa.me/233504343113?text=${encodeURIComponent(lines.join("\n"))}`;
    window.open(whatsappUrl, "_blank", "noopener,noreferrer");

    if (formStatus) {
      formStatus.textContent = "Opening WhatsApp with your message ready to send.";
    }
  });
})();
