/* ==========================================================================
   NANA KOJO ADJEI — STUDY 01
   Navigation, clocks, reveals, index preview, lightbox and contact routes.
   ========================================================================== */

(() => {
  "use strict";

  const doc = document;
  const reduceMotion = window.matchMedia(
    "(prefers-reduced-motion: reduce)"
  ).matches;

  /* ------------------------------------------------------------------------
     Clocks
     ------------------------------------------------------------------------ */

  const clocks = Array.from(doc.querySelectorAll("[data-clock]"));

  const renderClocks = () => {
    const now = new Date();
    clocks.forEach((node) => {
      const zone = node.dataset.clock;
      if (!zone) return;
      try {
        node.textContent = new Intl.DateTimeFormat("en-GB", {
          timeZone: zone,
          hour: "2-digit",
          minute: "2-digit",
          hourCycle: "h23",
        }).format(now);
      } catch {
        node.textContent = "--:--";
      }
    });
  };

  renderClocks();
  window.setInterval(renderClocks, 30000);

  /* ------------------------------------------------------------------------
     Year
     ------------------------------------------------------------------------ */

  doc.querySelectorAll("[data-year]").forEach((node) => {
    node.textContent = String(new Date().getFullYear());
  });

  /* ------------------------------------------------------------------------
     Header state and reading progress
     ------------------------------------------------------------------------ */

  const header = doc.querySelector("[data-header]");
  const progress = doc.querySelector("[data-progress]");
  let scrollQueued = false;

  const updateScrollState = () => {
    scrollQueued = false;
    const top = window.scrollY || window.pageYOffset;
    if (header) header.classList.toggle("is-scrolled", top > 24);

    if (progress) {
      const max =
        doc.documentElement.scrollHeight - window.innerHeight;
      const ratio = max > 0 ? Math.min(1, Math.max(0, top / max)) : 0;
      progress.style.width = `${(ratio * 100).toFixed(2)}%`;
    }
  };

  const queueScrollState = () => {
    if (scrollQueued) return;
    scrollQueued = true;
    window.requestAnimationFrame(updateScrollState);
  };

  window.addEventListener("scroll", queueScrollState, { passive: true });
  window.addEventListener("resize", queueScrollState);
  updateScrollState();

  /* ------------------------------------------------------------------------
     Active section in the header navigation
     ------------------------------------------------------------------------ */

  const navLinks = Array.from(doc.querySelectorAll("[data-nav]"));
  const navSections = navLinks
    .map((link) => doc.getElementById(link.dataset.nav))
    .filter(Boolean);

  const clearCurrent = () => {
    navLinks.forEach((link) => link.removeAttribute("aria-current"));
  };

  if ("IntersectionObserver" in window && navSections.length) {
    const navObserver = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          if (!entry.isIntersecting) return;
          clearCurrent();
          const link = navLinks.find(
            (item) => item.dataset.nav === entry.target.id
          );
          if (link) link.setAttribute("aria-current", "true");
        });
      },
      { rootMargin: "-42% 0px -52% 0px", threshold: 0 }
    );

    navSections.forEach((section) => navObserver.observe(section));
  }

  /* ------------------------------------------------------------------------
     Menu
     ------------------------------------------------------------------------ */

  const menu = doc.querySelector("[data-menu-panel]");
  const menuToggle = doc.querySelector("[data-menu-toggle]");
  const menuClose = doc.querySelector("[data-menu-close]");
  const menuLinks = Array.from(doc.querySelectorAll("[data-menu-link]"));
  const menuBackground = [
    ...doc.querySelectorAll("[data-menu-inert]"),
    doc.querySelector("main"),
    doc.querySelector(".site-footer"),
    doc.querySelector(".skip-link"),
  ].filter(Boolean);

  let menuOpen = false;

  const setBackgroundInert = (inert) => {
    menuBackground.forEach((node) => {
      if (inert) node.setAttribute("inert", "");
      else node.removeAttribute("inert");
    });
    if (menuToggle) {
      if (inert) menuToggle.setAttribute("inert", "");
      else menuToggle.removeAttribute("inert");
    }
  };

  const focusMenuStart = () => {
    if (!menu) return;
    const first = menuLinks[0] || menuClose;
    if (first) first.focus({ preventScroll: true });
  };

  const openMenu = () => {
    if (!menu || !menuToggle || menuOpen) return;
    menuOpen = true;

    menu.removeAttribute("inert");
    menu.setAttribute("aria-hidden", "false");
    menu.setAttribute("role", "dialog");
    menu.setAttribute("aria-modal", "true");
    menu.setAttribute("aria-label", "Site menu");
    menu.classList.add("is-open");

    menuToggle.setAttribute("aria-expanded", "true");
    doc.body.classList.add("menu-open");
    setBackgroundInert(true);

    window.requestAnimationFrame(() => {
      window.requestAnimationFrame(focusMenuStart);
    });
  };

  const focusDestination = (hash) => {
    if (!hash || hash === "#") return;
    let target;
    try {
      target = doc.querySelector(hash);
    } catch {
      return;
    }
    if (!target) return;
    target.setAttribute("tabindex", "-1");
    target.focus({ preventScroll: true });
    target.addEventListener(
      "blur",
      () => target.removeAttribute("tabindex"),
      { once: true }
    );
  };

  const closeMenu = ({ restoreFocus = true, destination = "" } = {}) => {
    if (!menu || !menuToggle || !menuOpen) return;
    menuOpen = false;

    menu.classList.remove("is-open");
    menu.setAttribute("aria-hidden", "true");
    menu.setAttribute("inert", "");
    menu.removeAttribute("role");
    menu.removeAttribute("aria-modal");
    menu.removeAttribute("aria-label");

    menuToggle.setAttribute("aria-expanded", "false");
    doc.body.classList.remove("menu-open");
    setBackgroundInert(false);

    if (destination) {
      window.requestAnimationFrame(() => focusDestination(destination));
    } else if (restoreFocus) {
      window.requestAnimationFrame(() =>
        menuToggle.focus({ preventScroll: true })
      );
    }
  };

  if (menu && menuToggle) {
    menuToggle.addEventListener("click", openMenu);
    if (menuClose) menuClose.addEventListener("click", () => closeMenu());

    menuLinks.forEach((link) => {
      link.addEventListener("click", () => {
        const hash = link.getAttribute("href") || "";
        closeMenu({ restoreFocus: false, destination: hash });
      });
    });

    doc.addEventListener("keydown", (event) => {
      if (!menuOpen) return;

      if (event.key === "Escape") {
        event.preventDefault();
        closeMenu();
        return;
      }

      if (event.key !== "Tab") return;

      const focusable = Array.from(
        menu.querySelectorAll(
          'a[href], button:not([disabled]), [tabindex]:not([tabindex="-1"])'
        )
      ).filter((node) => !node.hasAttribute("inert"));

      if (!focusable.length) {
        event.preventDefault();
        return;
      }

      const first = focusable[0];
      const last = focusable[focusable.length - 1];
      const active = doc.activeElement;

      if (!menu.contains(active)) {
        event.preventDefault();
        first.focus();
      } else if (event.shiftKey && active === first) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && active === last) {
        event.preventDefault();
        first.focus();
      }
    });

    const wide = window.matchMedia("(min-width: 1081px)");
    const handleWide = (event) => {
      if (event.matches && menuOpen) closeMenu({ restoreFocus: false });
    };
    if (typeof wide.addEventListener === "function") {
      wide.addEventListener("change", handleWide);
    } else if (typeof wide.addListener === "function") {
      wide.addListener(handleWide);
    }
  }

  /* ------------------------------------------------------------------------
     Reveals
     ------------------------------------------------------------------------ */

  const revealNodes = Array.from(doc.querySelectorAll("[data-reveal]"));

  const revealAll = () => {
    revealNodes.forEach((node) => node.classList.add("is-revealed"));
  };

  if (reduceMotion || !("IntersectionObserver" in window)) {
    revealAll();
  } else {
    const revealObserver = new IntersectionObserver(
      (entries, observer) => {
        entries.forEach((entry) => {
          if (!entry.isIntersecting) return;
          entry.target.classList.add("is-revealed");
          observer.unobserve(entry.target);
        });
      },
      { rootMargin: "0px 0px -8% 0px", threshold: 0.05 }
    );

    revealNodes.forEach((node) => revealObserver.observe(node));

    window.addEventListener(
      "load",
      () => {
        window.setTimeout(() => {
          revealNodes.forEach((node) => {
            const rect = node.getBoundingClientRect();
            if (rect.top < window.innerHeight && rect.bottom > 0) {
              node.classList.add("is-revealed");
            }
          });
        }, 120);
      },
      { once: true }
    );
  }

  /* ------------------------------------------------------------------------
     Interactive index preview
     ------------------------------------------------------------------------ */

  const previewImage = doc.querySelector("[data-preview-img]");
  const previewNumber = doc.querySelector("[data-preview-num]");
  const previewCaption = doc.querySelector("[data-preview-caption]");
  const indexLinks = Array.from(doc.querySelectorAll("[data-index-link]"));

  if (previewImage && indexLinks.length) {
    let previewRequest = 0;

    const setPreview = (link) => {
      indexLinks.forEach((item) => {
        item.classList.toggle("is-active", item === link);
      });

      const number = link.querySelector(".index-row__num");
      if (previewNumber) {
        previewNumber.textContent = number
          ? number.textContent.trim()
          : "";
      }
      if (previewCaption) {
        previewCaption.textContent = link.dataset.previewText || "";
      }

      const source = link.dataset.preview;
      if (!source || previewImage.getAttribute("src") === source) return;

      const request = ++previewRequest;
      const loader = new Image();
      loader.decoding = "async";
      loader.onload = () => {
        if (request !== previewRequest) return;
        previewImage.classList.add("is-changing");
        previewImage.src = source;
        previewImage.alt = link.dataset.previewAlt || "";
        window.requestAnimationFrame(() => {
          previewImage.classList.remove("is-changing");
        });
      };
      loader.src = source;
    };

    indexLinks.forEach((link) => {
      link.addEventListener("mouseenter", () => setPreview(link));
      link.addEventListener("focus", () => setPreview(link));
      link.addEventListener("touchstart", () => setPreview(link), {
        passive: true,
      });
    });
  }

  /* ------------------------------------------------------------------------
     Gallery lightbox
     ------------------------------------------------------------------------ */

  const dialog = doc.getElementById("lightbox");
  const lightboxImage = doc.querySelector("[data-lightbox-img]");
  const lightboxCaption = doc.querySelector("[data-lightbox-caption]");
  const lightboxClose = doc.querySelector("[data-lightbox-close]");
  const lightboxPrev = doc.querySelector("[data-lightbox-prev]");
  const lightboxNext = doc.querySelector("[data-lightbox-next]");
  const lightboxTriggers = Array.from(doc.querySelectorAll("[data-lightbox]"));

  let lightboxIndex = 0;
  let lightboxTrigger = null;

  const canUseDialog =
    dialog && typeof dialog.showModal === "function";

  const preloadGalleryNeighbours = () => {
    if (!lightboxTriggers.length) return;
    [lightboxIndex - 1, lightboxIndex + 1].forEach((index) => {
      const trigger =
        lightboxTriggers[
          (index + lightboxTriggers.length) % lightboxTriggers.length
        ];
      const source = trigger && trigger.getAttribute("href");
      if (!source) return;
      const image = new Image();
      image.src = source;
    });
  };

  const showLightboxItem = (index) => {
    if (!lightboxImage || !lightboxTriggers.length) return;
    lightboxIndex =
      (index + lightboxTriggers.length) % lightboxTriggers.length;
    const trigger = lightboxTriggers[lightboxIndex];
    const source = trigger.getAttribute("href");
    if (!source) return;

    lightboxImage.src = source;
    const innerImage = trigger.querySelector("img");
    lightboxImage.alt = innerImage ? innerImage.alt : "";

    if (lightboxCaption) {
      const title = trigger.dataset.title || "";
      const caption = trigger.dataset.caption || "";
      lightboxCaption.textContent = [title, caption]
        .filter(Boolean)
        .join(" — ");
    }

    preloadGalleryNeighbours();
  };

  const openLightbox = (index, trigger) => {
    if (!dialog || !lightboxImage) return;
    lightboxTrigger = trigger;
    showLightboxItem(index);

    if (dialog.open) {
      // Already showing; update in place.
    } else if (canUseDialog) {
      dialog.showModal();
    } else {
      dialog.setAttribute("open", "");
    }

    doc.body.classList.add("lightbox-open");
    window.requestAnimationFrame(() => {
      if (lightboxClose) lightboxClose.focus({ preventScroll: true });
    });
  };

  const closeLightbox = () => {
    if (!dialog) return;
    if (canUseDialog && dialog.open) dialog.close();
    else dialog.removeAttribute("open");
    doc.body.classList.remove("lightbox-open");
  };

  if (dialog && lightboxImage && lightboxTriggers.length) {
    lightboxTriggers.forEach((trigger, index) => {
      trigger.addEventListener("click", (event) => {
        event.preventDefault();
        openLightbox(index, trigger);
      });
    });

    if (lightboxClose) {
      lightboxClose.addEventListener("click", closeLightbox);
    }
    if (lightboxPrev) {
      lightboxPrev.addEventListener("click", () =>
        showLightboxItem(lightboxIndex - 1)
      );
    }
    if (lightboxNext) {
      lightboxNext.addEventListener("click", () =>
        showLightboxItem(lightboxIndex + 1)
      );
    }

    dialog.addEventListener("keydown", (event) => {
      if (event.key === "ArrowLeft") {
        event.preventDefault();
        showLightboxItem(lightboxIndex - 1);
      } else if (event.key === "ArrowRight") {
        event.preventDefault();
        showLightboxItem(lightboxIndex + 1);
      }
    });

    dialog.addEventListener("click", (event) => {
      if (event.target === dialog) closeLightbox();
    });

    dialog.addEventListener("cancel", () => {
      doc.body.classList.remove("lightbox-open");
    });

    dialog.addEventListener("close", () => {
      doc.body.classList.remove("lightbox-open");
      if (lightboxTrigger && doc.contains(lightboxTrigger)) {
        window.requestAnimationFrame(() =>
          lightboxTrigger.focus({ preventScroll: true })
        );
      }
    });
  }

  /* ------------------------------------------------------------------------
     Copy email
     ------------------------------------------------------------------------ */

  const copyButton = doc.querySelector("[data-copy-email]");
  const copyStatus = doc.querySelector(".copy-status");

  const copyText = async (text) => {
    if (navigator.clipboard && window.isSecureContext) {
      try {
        await navigator.clipboard.writeText(text);
        return true;
      } catch {
        // Fall through to the selection-based fallback.
      }
    }

    try {
      const field = doc.createElement("textarea");
      field.value = text;
      field.setAttribute("readonly", "");
      field.style.position = "fixed";
      field.style.opacity = "0";
      doc.body.appendChild(field);
      field.select();
      const copied = doc.execCommand("copy");
      field.remove();
      return copied;
    } catch {
      return false;
    }
  };

  if (copyButton) {
    copyButton.addEventListener("click", async () => {
      const email = copyButton.dataset.copyEmail || "";
      const copied = await copyText(email);
      if (copyStatus) {
        copyStatus.textContent = copied
          ? "Copied to clipboard."
          : "Copy failed — please select the address.";
      }
      copyButton.textContent = copied ? "Copied" : "Try again";
      window.setTimeout(() => {
        copyButton.textContent = "Copy";
      }, 2600);
    });
  }

  /* ------------------------------------------------------------------------
     Contact form — email or WhatsApp
     ------------------------------------------------------------------------ */

  const contactForm = doc.getElementById("contactForm");
  const formStatus = doc.querySelector(".form-status");

  if (contactForm) {
    contactForm.addEventListener("submit", (event) => {
      event.preventDefault();
      if (!contactForm.checkValidity()) {
        contactForm.reportValidity();
        return;
      }

      const data = new FormData(contactForm);
      const name = String(data.get("name") || "").trim();
      const email = String(data.get("email") || "").trim();
      const interest =
        String(data.get("interest") || "").trim() || "A general hello";
      const message = String(data.get("message") || "").trim();
      const mode =
        event.submitter && event.submitter.value === "whatsapp"
          ? "whatsapp"
          : "email";

      const lines = [
        `Name: ${name}`,
        email ? `Email: ${email}` : "",
        `About: ${interest}`,
        "",
        message,
      ].filter((line) => line !== "");

      if (mode === "whatsapp") {
        const text = `Hello Nana Kojo,\n\n${lines.join("\n")}`;
        const url = `https://wa.me/233504343113?text=${encodeURIComponent(
          text
        )}`;
        const opened = window.open(url, "_blank", "noopener,noreferrer");
        if (!opened) window.location.href = url;
        if (formStatus) {
          formStatus.classList.remove("is-error");
          formStatus.textContent =
            "Opening WhatsApp with your note ready to send.";
        }
      } else {
        const subject = `Website enquiry — ${interest} — ${name}`;
        const body = lines.join("\n");
        const url = `mailto:fkmediahouse@gmail.com?subject=${encodeURIComponent(
          subject
        )}&body=${encodeURIComponent(body)}`;
        window.location.href = url;
        if (formStatus) {
          formStatus.classList.remove("is-error");
          formStatus.textContent =
            "Opening your email app with the note ready to send.";
        }
      }
    });
  }

  /* ------------------------------------------------------------------------
     Smooth in-page focus for browsers without scroll-padding support
     ------------------------------------------------------------------------ */

  doc.addEventListener("click", (event) => {
    const anchor = event.target.closest('a[href^="#"]');
    if (!anchor) return;
    const hash = anchor.getAttribute("href");
    if (!hash || hash === "#") return;
    if (menuOpen) closeMenu({ restoreFocus: false, destination: hash });
  });

  // Expose nothing globally; the page runs as one self-contained script.
})();
