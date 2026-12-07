# Nana Kojo Adjei — Accra / London

The personal brand site for Ghanaian-British businessman, entrepreneur and DJ Nana Kojo Adjei — known as French Kiss DJ (FK).

**Live domain:** [nanaadjei.com](https://nanaadjei.com/) — deployed from `main` to Hostinger.

**Repository:** [github.com/pkaycodes/nana-kojo-adjei](https://github.com/pkaycodes/nana-kojo-adjei) (public)

The site is built as a digital cover story in six chapters: the man first, the work second, the life between Accra and London running through both.

> The man behind the work — and the life behind the name.

Plain HTML, CSS and JavaScript. No build step, framework or backend.

## Preview locally

From this folder:

```bash
python3 -m http.server 8000
```

Then open <http://localhost:8000>.

Any static server works. Opening `index.html` directly also works, though a local server is closer to production.

## Structure

```text
nana-kojo-adjei/
├── index.html              Page content, metadata and structured data
├── styles.css              Visual system and responsive layout
├── script.js               Menu, reveals, clocks and WhatsApp form
├── site.webmanifest        Install metadata
├── sitemap.xml             Single-page sitemap
├── robots.txt
├── .htaccess               Hostinger: HTTPS, canonical host, caching, compression, headers
├── 404.html                Branded not-found page
├── assets/
│   ├── favicon.svg
│   ├── apple-touch-icon.png
│   ├── og.jpg              1200 × 630 social share card
│   ├── fonts/              Self-hosted Bodoni Moda + Archivo WOFF2
│   └── img/                Optimized WebP portraits and DJ photography
└── _qa/                    Development-only screenshots and QA scripts
```

## Deploy to Hostinger

The site is fully static — no PHP, database, Node or build step. Hostinger shared hosting serves it from `public_html`.

### Ready-to-upload package

A production ZIP is prepared outside this folder at:

```text
../nanaadjei-hostinger.zip
```

Its files sit at the archive root (no nested folder), and it excludes `_qa/`, the README and Git files. To rebuild it after edits:

```bash
cd nana-kojo-adjei
zip -r ../nanaadjei-hostinger.zip . \
  -x "_qa/*" -x "README.md" -x ".git/*" -x ".gitignore" \
  -x ".DS_Store" -x "*.zip"
```

### Upload

1. In Hostinger hPanel, open **Websites → Manage → File Manager** (or connect over FTP/SFTP).
2. Enter `public_html` and delete the default placeholder file if one exists.
3. Upload `nanaadjei-hostinger.zip` and use **Extract** in File Manager. Confirm that `index.html`, `assets/`, `.htaccess` and `404.html` sit directly inside `public_html`.
4. Make hidden files visible in File Manager and confirm `.htaccess` was uploaded.
5. In hPanel, enable the free **SSL certificate** for `nanaadjei.com` and turn on **Force HTTPS** if the option is shown.
6. Purge the Hostinger/LiteSpeed cache after the first upload and after later content changes.
7. Visit `https://nanaadjei.com/`, plus `https://nanaadjei.com/404.html`, and confirm the padlock is present.

`.htaccess` redirects `http://` to `https://`, redirects `www.` to the bare domain, compresses text assets, caches fonts and images for a year, and sets basic security headers. If the host reports a redirect loop, disable the HTTPS block in `.htaccess` and use hPanel's **Force HTTPS** switch instead.

### Deploy from GitHub

The live site is deployed from the `main` branch into `public_html` through hPanel → **Advanced → Git**. The repository is public, so Hostinger can read it without a deploy key.

Pushes to `main` are picked up automatically even though no GitHub webhook is registered; the panel appears to poll the repository. If a change has not appeared after a minute or two, open hPanel → **Git**, confirm the branch is `main`, run **Deploy** / **Update from remote**, then purge the cache.

Because Git deploys the whole repository, `.htaccess` returns a 404 for `README.md`, `_qa/`, `.git/` and `.gitignore`. Only `index.html`, `styles.css`, `script.js`, `404.html`, `.htaccess` and `assets/` are part of the public site.

The domain must already be pointed at Hostinger (nameservers or an A record). Hostinger's own DNS dashboard is the simplest route.


## The page

- `#top` — full-bleed magazine cover: the portrait, the name, the issue line and dual Accra/London clocks.
- `#contents` — the issue index: six numbered chapters with short descriptions.
- `#story` — an asymmetric spread on the two-city life and the working philosophy.
- `#work` — six ventures as oversized typographic rows rather than a card grid. Kimberrys and FK Lounge are deliberately pictureless.
- `#sound` — French Kiss DJ as a dark chapter: award, stage work, FKTV Live, portraits and platform links.
- `#beyond` — the custom furniture, metal fabrication and bespoke design side of the business.
- `#gallery` — a staggered editorial mosaic of portraits and looks.
- `#contact` — business, bookings, press and collaborations, with a WhatsApp form.
- `footer` — a closing wordmark, links and live city clocks.

The photography is reserved for Nana: cover, story, sound, craft and gallery. The two hospitality ventures are carried by type, colour and description instead of borrowed room photography.

## The ventures

| Venture | Presentation |
| --- | --- |
| Kimberrys | Restaurant, café and bakery in Osu — typographic row, links to kimberrys.com |
| FK Lounge | Lounge and entertainment in Dome Pillar 2 — typographic row, links to fklounge.com |
| Kojo Adjei | Couture and made-to-measure in Accra — links to kojoadjei.com |
| French Kiss DJ | DJ and entertainment, Accra / London / worldwide — links to frenchkissdj.com |
| Kojo’s Eatery | Restaurant in Osu, Accra — WhatsApp enquiry |
| Furniture & Metal | Custom furniture, metal fabrication and bespoke design — WhatsApp enquiry |

“Furniture & Metal” is a descriptive working name for the workshop. Replace it when the final brand name is confirmed. Kojo’s Eatery and the workshop currently use prefilled WhatsApp enquiries because they do not have public websites.

## Design system

Tokens live at the top of `styles.css`:

```css
--bone: #f1ebdd;
--bone-deep: #e7ddca;
--ink: #15130f;
--ink-soft: #201c17;
--oxblood: #5a1f28;
--camel: #b08a5d;
--sand: #c9ad89;
```

Bodoni Moda is the display face, with its italic for emphasis. Archivo is the sans for body copy, labels and interface text. Both are self-hosted in `assets/fonts/`, so the page makes no third-party font requests.

The layout is a luxury magazine rather than a conventional portfolio: full-bleed cover, hairline rules, issue numbers, captions, oversized display type and a bone-paper ground. The ventures invert to deep accent colours on hover and keyboard focus; the sound and contact chapters go fully dark.

## Editing the site

### Content

All copy, links and venture details live in `index.html`. Each section is labelled in the markup; keep the existing chapter-head and `display` heading pattern when adding chapters.

### Ventures

Each venture is an `<a class="venture-row">` inside `.venture-list`. Add a row by copying one existing row and updating its index, modifier class, name, meta, description and `href`. The row grid is five columns on desktop and stacks to name plus meta on small screens. Each row has its own `--accent` colour for the hover/focus state.

### Photography

Images are in `assets/img/`, sized and converted to WebP. Keep the `width` and `height` attributes in the HTML so the layout does not shift while images load. Lazy loading is used below the fold; the cover portrait is preloaded with high fetch priority.

The portraits and DJ photography were sourced from the public brand sites `kojoadjei.com` and `frenchkissdj.com`. No Kimberrys or FK Lounge photography is used in this build.

### Social card and icons

- `assets/og.jpg` — 1200 × 630 share card
- `assets/favicon.svg` — ink square, bone N, camel dot
- `assets/apple-touch-icon.png` — 180 × 180

The share-card source is `_qa/og-card.html`. It uses the cover portrait and the same Bodoni/Archivo system as the page. If the portrait or copy changes, update that template and run `node _qa/export-og.mjs` to regenerate the JPEG.

### Contact form

The form stores nothing. On submit it validates the required fields and opens WhatsApp with a prefilled message to **+233 50 434 3113**. To change the destination, update the number in `script.js` and the direct `wa.me` links in `index.html`.

## Content accuracy

The site deliberately avoids invented personal biography, dates, follower counts or unverified milestones.

- The **Ghana DJ Awards 2026 — House DJ of the Year** recognition, the Accra/London performance note and FKTV Live are from the public French Kiss DJ site as checked in December 2026.
- **Accra / London** follows the brief and the public French Kiss DJ booking copy.
- The **Kojo Adjei** debut collection is described as coming soon, matching the public preview site.
- Kimberrys, FK Lounge, Kojo Adjei and French Kiss DJ link to their live public sites.
- Kojo’s Eatery and Furniture & Metal use WhatsApp enquiries rather than invented URLs.
- The working principle and workshop descriptions are editorial framing, not quoted biography.

Before launch, review the story copy with Nana Kojo and add any confirmed biography, milestones or press details. Keep placeholder claims clearly marked until verified.

## SEO and accessibility

- Absolute canonical, `og:url`, `og:image` and `twitter:image` for `https://nanaadjei.com/`.
- Person structured data with `sameAs`, `award`, `knowsAbout` and current ventures.
- Single-page `sitemap.xml` and matching `robots.txt`.
- Semantic landmarks, a skip link, visible focus states and labelled navigation.
- One `h1`; chapters use `h2`; venture names use `h3`.
- The mobile menu moves focus into the panel, marks the page behind it `inert`, traps Tab, closes on Escape and on link use, and returns focus to the toggle.
- Every image has descriptive alt text and intrinsic dimensions; below-fold images are lazy.
- Reveal animations respect `prefers-reduced-motion`.
- The cover portrait does not animate when reduced motion is requested.
- Accra and London clocks update in `Africa/Accra` and `Europe/London` time.
- Form errors use native browser validation; success status is announced with `aria-live`.

## QA

The `_qa/` folder is for development only. It expects the preview server on port 8000 and headless Chrome with the DevTools protocol on port 9222.

```bash
node _qa/shoot.mjs        # viewport screenshots and section captures
node _qa/sections.mjs     # full-height section captures at 1440 and 390
node _qa/cover-check.mjs  # cover crop at seven target widths
node _qa/venture-states.mjs # venture hover and keyboard-focus states
node _qa/audit.mjs        # structure, overflow, fonts, images, menu, form and reduced motion
node _qa/live-shots.mjs   # live-domain cover, phone cover and 404 screenshots
node _qa/export-og.mjs    # rebuild assets/og.jpg from _qa/og-card.html
```

To run the same audit against the deployed site:

```bash
AUDIT_PAGE='https://nanaadjei.com/?audit=' node _qa/audit.mjs
```

`node _qa/audit.mjs` writes `_qa/audit-report.json` and exits non-zero if any check fails.

The production ZIP excludes `_qa/`; the Git deployment still contains it, but `.htaccess` blocks it from being served.

## Content and rights notes before launch

- **Photography** is publicly published brand imagery from Kojo Adjei and French Kiss DJ, collected for this prototype. Confirm usage rights with the owners and replace with final approved photography before publishing.
- **Copy** is an editorial draft, not an approved biography. Review the story, working principle and workshop descriptions with Nana Kojo.
- **Furniture & Metal** is a descriptive working name. Replace it when the real brand is confirmed.
- **Kojo’s Eatery** has no public site in this build; the row uses WhatsApp. Replace with the live URL when available.
- **Award and stage claims** should be rechecked on launch day.
- **Contact details** are limited to the public WhatsApp number and Instagram handle already in use. Add a press email only when confirmed.
- **London** is presented as a second base and a regular booking city, not as a street address.

## Before deploying

1. Point `nanaadjei.com` at the host and serve over HTTPS.
2. Confirm the WhatsApp number, booking links and social handles.
3. Run a final content and photography-rights review.
4. Regenerate `assets/og.jpg` if the cover portrait or copy changes.
5. Delete `_qa/` and any unused source images from the deployed folder.
6. Submit `https://nanaadjei.com/sitemap.xml` to Google Search Console.

The site is fully static, so it can be deployed to Netlify, Vercel, Cloudflare Pages, GitHub Pages or any web host by uploading this folder.
