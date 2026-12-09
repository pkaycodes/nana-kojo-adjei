# Nana Kojo Adjei — A Life in Six Parts

The personal brand site for Ghanaian-British businessman, founder and DJ Nana Kojo Adjei — known as French Kiss DJ (FK).

**Live:** [nanaadjei.com](https://nanaadjei.com/) — deployed from `main` to Hostinger<br>
**Repository:** [github.com/pkaycodes/nana-kojo-adjei](https://github.com/pkaycodes/nana-kojo-adjei) (public)

The site is built as **Study 01 — A Life in Six Parts**: an editorial cover story in six chapters, moving between Accra and London. The identity is anchored by the supplied NKA vector wordmark, warm paper, cobalt and clay, with a typographic system built around Fraunces, Manrope and Space Mono.

Plain HTML, CSS and JavaScript. No build step, framework, database or backend.

## Preview locally

From this folder:

```bash
python3 -m http.server 8000
```

Then open <http://localhost:8000>. Any static server works.

## Structure

```text
nana-kojo-adjei/
├── index.html              Page content, logo symbol, metadata and structured data
├── styles.css              Design system, components and responsive layout
├── script.js               Menu, clocks, progress, reveals, index preview, lightbox, contact routes
├── 404.html                Branded not-found page in the same system
├── site.webmanifest        Install metadata
├── sitemap.xml             Single-page sitemap
├── robots.txt
├── .htaccess               Hostinger: HTTPS, canonical host, caching, compression, headers
├── assets/
│   ├── nka-wordmark.svg    Transparent vector wordmark
│   ├── favicon.svg         Cobalt tile with the paper N
│   ├── apple-touch-icon.png
│   ├── og.jpg              1200 × 630 social card
│   ├── fonts/              Self-hosted Fraunces, Manrope and Space Mono WOFF2
│   └── img/                Optimised WebP portraits and DJ photography
└── _qa/                    Development-only QA scripts and screenshots
```

## The page

- **Cover** (`#top`) — split editorial cover: the NKA mark, “A life in six parts,” the portrait, dual Accra/London clocks and a high-contrast cobalt rule.
- **Marquee** — a slow cobalt band of the six disciplines: hospitality, food, fashion, craft, metal, sound.
- **Preface** (`#preface`) — a short statement of the idea: one life, six parts, two cities.
- **Index** (`#index`) — a dark, interactive table of contents. Hovering or focusing a row updates the sticky portrait preview, number and caption.
- **Story** (`#story`) — an asymmetric spread on Accra, London and the working philosophy.
- **Ventures** (`#work`) — six businesses as full-width cobalt rows with numbers, descriptions, links and WhatsApp routes.
- **Sound** (`#sound`) — French Kiss DJ as a dark chapter: award, stage work, FKTV Live, platform links.
- **Craft** (`#beyond`) — custom furniture, metal fabrication and bespoke design on a clay ground.
- **Gallery** (`#gallery`) — a paper-toned editorial mosaic that opens an accessible `<dialog>` lightbox with captions, arrow-key navigation and focus return.
- **Contact** (`#contact`) — a cobalt chapter with email, WhatsApp, Instagram, live clocks and a two-route enquiry form.
- **Footer** — an oversized NKA wordmark, section links, contact details and a closing line.

Photography is reserved for Nana. Kimberrys and FK Lounge are carried by type, colour and description rather than borrowed room photography.

## The ventures

| Venture | Presentation |
| --- | --- |
| Kimberrys | Restaurant, café and bakery in Osu — links to kimberrys.com |
| FK Lounge | Lounge and entertainment in Dome Pillar 2 — links to fklounge.com |
| Kojo Adjei | Couture and made-to-measure in Accra — links to kojoadjei.com |
| French Kiss DJ | DJ and entertainment, Accra / London / worldwide — links to frenchkissdj.com |
| Kojo’s Eatery | Restaurant in Osu, Accra — WhatsApp enquiry |
| Furniture & Metal | Custom furniture, metal fabrication and bespoke design — WhatsApp enquiry |

“Furniture & Metal” is a descriptive working name for the workshop. Replace it when the final brand name is confirmed. Kojo’s Eatery and the workshop use prefilled WhatsApp enquiries because they do not have public websites.

## Design system

Tokens live at the top of `styles.css`:

```css
--paper: #f2eee4;
--paper-deep: #e6ddcc;
--ink: #111110;
--ink-soft: #292824;
--cobalt: #1f35e6;
--cobalt-deep: #1527be;
--cobalt-light: #9aa5ff;
--clay: #8f3f2c;
--sand: #d9cdb8;
--muted: #6b665b;
```

- **Fraunces** — display and editorial headlines, including the italic for emphasis.
- **Manrope** — body copy and interface text.
- **Space Mono** — labels, numbers, metadata and small caps.

All three are self-hosted in `assets/fonts/`, so the page makes no third-party font requests. The NKA logo is embedded once as a `<symbol id="nka-logo">` and reused through `<use>`.

The layout behaves like a printed study rather than a card grid: full-bleed colour chapters, hairline rules, numbered sections, captions and oversized type. The index and lightbox add the interactive layer without turning the page into an app.

## Contact

- **Email:** [fkmediahouse@gmail.com](mailto:fkmediahouse@gmail.com) — primary contact, also used in structured data.
- **WhatsApp:** [+233 50 434 3113](https://wa.me/233504343113)
- **Instagram:** [@frenchkissdj](https://www.instagram.com/frenchkissdj/)

The contact form stores nothing. On submit it validates the required fields and then either opens the visitor’s mail app with a prefilled email to `fkmediahouse@gmail.com` or opens WhatsApp with the note ready to send. Update the destination in `script.js` and the direct links in `index.html` if either changes.

## Deploy to Hostinger

The site is fully static — no PHP, database, Node or build step. Hostinger shared hosting serves it from `public_html`.

### Ready-to-upload package

A production ZIP is prepared outside this folder at:

```text
../nanaadjei-hostinger.zip
```

Its files sit at the archive root (no nested folder), and it excludes `_qa/`, the README and Git files. Rebuild it with:

```bash
cd nana-kojo-adjei
zip -r ../nanaadjei-hostinger.zip . \
  -x "_qa/*" -x "README.md" -x ".git/*" -x ".gitignore" \
  -x ".DS_Store" -x "*.zip"
```

### Upload manually

1. In Hostinger hPanel, open **Websites → Manage → File Manager** (or connect over FTP/SFTP).
2. Enter `public_html` and delete the default placeholder file if one exists.
3. Upload `nanaadjei-hostinger.zip` and use **Extract**. Confirm that `index.html`, `assets/`, `.htaccess` and `404.html` sit directly inside `public_html`.
4. Make hidden files visible and confirm `.htaccess` was uploaded.
5. Enable the free **SSL certificate** for `nanaadjei.com` and turn on **Force HTTPS** if shown.
6. Purge the Hostinger/LiteSpeed cache.
7. Visit `https://nanaadjei.com/`, `https://nanaadjei.com/404.html` and a made-up path such as `/missing` to confirm the 404 page and padlock.

`.htaccess` redirects `http://` to `https://`, redirects `www.` to the bare domain, compresses text assets, caches fonts and images for a year, sets basic security headers and blocks development files. If the host reports a redirect loop, disable the HTTPS block in `.htaccess` and use hPanel’s **Force HTTPS** switch instead.

### Deploy from GitHub

The live site is deployed from the `main` branch into `public_html` through hPanel → **Advanced → Git**. The repository is public, so Hostinger can read it without a deploy key.

Pushes to `main` are picked up automatically. If a change has not appeared after a minute or two, open hPanel → **Git**, confirm the branch is `main`, run **Deploy / Update from remote**, then purge the cache.

Git deploys the whole repository; `.htaccess` blocks `README.md`, `_qa/`, `.git/` and `.gitignore` from being served. Only the page files and `assets/` are public.

The domain must already be pointed at Hostinger (nameservers or an A record).

## Editing the site

### Content

All copy, links and venture details live in `index.html`. Each chapter is labelled in the markup; keep the section-head and `display` heading pattern when adding chapters. Update the structured data at the top of the file when ventures, roles or profile links change.

### Index preview

Each index link carries:

- `data-preview` — image path
- `data-preview-alt` — accessible description for the preview image
- `data-preview-text` — the caption shown under the preview

Keep `data-preview-caption` on the preview element only; it is the live text target. The script reads `data-preview-text` from the active row and writes it into `[data-preview-caption]`.

### Ventures

Each venture is an `<a class="venture">` inside the ventures list. Add a row by copying one existing row and updating its index, name, meta, description and `href`. Rows use a numbered grid on desktop and stack on small screens.

### Gallery and lightbox

Gallery buttons use `data-lightbox` plus the full-size image, alt text and caption. The `<dialog id="lightbox">` handles Escape, arrow keys, backdrop click and focus return automatically. Add a new image by copying an existing `button.frame` and updating its data attributes.

### Photography

Images live in `assets/img/`, sized and converted to WebP. Keep the `width` and `height` attributes so the layout does not shift while images load. Lazy loading is used below the fold; the cover portrait is preloaded with high fetch priority.

The portraits and DJ photography were sourced from the public brand sites `kojoadjei.com` and `frenchkissdj.com`.

### Social card and icons

- `assets/og.jpg` — 1200 × 630 share card
- `assets/favicon.svg` — cobalt tile, paper N derived from the wordmark
- `assets/apple-touch-icon.png` — 180 × 180

Sources are `_qa/og-card.html` and `_qa/app-icon.html`. After changing the portrait or share copy, run:

```bash
node _qa/export-assets.mjs
```

This regenerates both the Apple icon and the OG image through headless Chrome.

## SEO and accessibility

- Absolute canonical, `og:url`, `og:image` and `twitter:image` for `https://nanaadjei.com/`.
- Person structured data with `email`, `sameAs`, `award`, `knowsAbout` and current ventures.
- Single-page `sitemap.xml` and matching `robots.txt`.
- Semantic landmarks, a skip link, visible focus states and labelled navigation.
- One `h1`; chapters use `h2`; venture names use `h3`.
- The mobile menu moves focus into the panel, marks the page behind it `inert`, traps Tab, closes on Escape and on link use, and returns focus to the menu button.
- The lightbox is a native `<dialog>` with labelled controls, arrow-key navigation, Escape to close and focus return.
- Every image has descriptive alt text and intrinsic dimensions; below-fold images are lazy.
- Reveal animations and the marquee respect `prefers-reduced-motion`.
- Accra and London clocks update in `Africa/Accra` and `Europe/London` time.
- Form errors use native browser validation; status messages are announced with `aria-live`.

## QA

The `_qa/` folder is development-only. It expects the preview server on port 8000 and headless Chrome with the DevTools protocol on port 9222.

```bash
node _qa/audit.mjs              # structure, metadata, overflow, images, accessibility, form and reduced motion
node _qa/redesign-responsive.mjs # 1920 / 1024 / 768 / 320 overflow, target-size and section captures
node _qa/interactions.mjs        # index preview, menu, lightbox, copy email, form routes, clocks, nav
node _qa/redesign-sections.mjs   # full-height section captures at 1440 and 390
node _qa/redesign-shots.mjs      # viewport and cover captures
```

To run the audit against the deployed site:

```bash
AUDIT_PAGE='https://nanaadjei.com/?audit=' node _qa/audit.mjs
```

`audit.mjs` writes `_qa/audit-report.json` and exits non-zero if any check fails.

The production ZIP excludes `_qa/`; the Git deployment still contains it, but `.htaccess` blocks it from being served.

## Content accuracy

The site deliberately avoids invented personal biography, dates, follower counts or unverified milestones.

- The **Ghana DJ Awards 2026 — House DJ of the Year** recognition, the Accra/London performance note and FKTV Live are from the public French Kiss DJ site as checked in December 2026.
- **Accra / London** follows the brief and the public French Kiss DJ booking copy.
- The **Kojo Adjei** debut collection is described as coming soon, matching the public preview site.
- Kimberrys, FK Lounge, Kojo Adjei and French Kiss DJ link to their live public sites.
- Kojo’s Eatery and Furniture & Metal use WhatsApp enquiries rather than invented URLs.
- The working principle and workshop descriptions are editorial framing, not quoted biography.

Before launch, review the story copy with Nana Kojo and add any confirmed biography, milestones or press details.

## Rights notes before launch

- **Photography** is publicly published brand imagery from Kojo Adjei and French Kiss DJ, collected for this prototype. Confirm usage rights with the owners and replace with final approved photography before publishing.
- **Copy** is an editorial draft, not an approved biography. Review the story, working principle and workshop descriptions with Nana Kojo.
- **Furniture & Metal** is a descriptive working name. Replace it when the real brand is confirmed.
- **Kojo’s Eatery** has no public site in this build; the row uses WhatsApp. Replace with the live URL when available.
- **Award and stage claims** should be rechecked on launch day.
- **London** is presented as a second base and a regular booking city, not as a street address.

## Before deploying

1. Point `nanaadjei.com` at Hostinger and serve over HTTPS.
2. Confirm the email, WhatsApp number, booking links and social handles.
3. Run `node _qa/audit.mjs` and `node _qa/interactions.mjs`; both should pass.
4. Regenerate `assets/og.jpg` if the cover portrait or copy changes.
5. Run a final content and photography-rights review.
6. Submit `https://nanaadjei.com/sitemap.xml` to Google Search Console.

The site is fully static, so the same folder can also be deployed to Netlify, Vercel, Cloudflare Pages or GitHub Pages.
