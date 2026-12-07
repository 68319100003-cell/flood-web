# CLAUDE.md — Flood Alert & Shelter (Figma MCP integration rules)

Static, framework-free web app (HTML + CSS + vanilla JS, Thai UI). No build step, no package manager, no tests.
Run with Live Server / `python -m http.server 5500` (see `README.md`). Read this file before turning any Figma node into code.

## 0. Ground rules for Figma → code

1. **Never introduce a framework, bundler, Tailwind, CSS-in-JS or npm dependency.** Output plain HTML/CSS/JS that fits the existing files.
2. **Reuse tokens (CSS custom properties) — never hard-code Figma hex values** for surfaces, text, borders or brand colors. Map Figma variables/styles to the tokens in §1.
3. **Every new color token needs a dark value** in the `:root:not([data-theme="light"])` block (dark mode follows `prefers-color-scheme`).
4. **Icons are single-color line icons** from the `IC` map (§5). Do not paste Figma emoji/PNG/multi-color SVGs.
5. **Mobile-first behaviour matters**: below 980px the app is an app shell with a bottom tab bar (§6). Always check both layouts.
6. All UI copy is **Thai**; keep `lang="th"` and Thai-safe fonts. Escape any user text with `esc()`.
7. Respect `prefers-reduced-motion`: any new animation must be disabled in that media query.

## 1. Design tokens

**Where:** `style.css`, `:root` custom properties. The file is built as a *layered cascade*: earlier `:root` blocks are legacy palettes (teal, then navy) that are overridden by the **last** `:root` blocks near the end of the file. When editing tokens, change the **last** definition, or you will see no effect.

Current effective tokens (light → dark):

```css
/* last light block */
:root{--bg:#f3f6fb;--card:#fff;--ink:#0b1b33;--mut:#5b6a86;--line:#e1e7f1;
      --soft:#eef2f9;--blue:#1558e6;--deep:#0b1b33;--bd:#e1e7f1}
/* semantic status colors (defined earlier, still active) */
:root{--red:#d3342a;--amb:#d98e04;--grn:#2a9459;--redsoft:#fde8e6}

/* last dark block (applies unless <html data-theme="light">) */
@media(prefers-color-scheme:dark){
 :root:not([data-theme="light"]){--bg:#070f1f;--card:#0e1a30;--ink:#e8eefb;--mut:#93a3c2;
  --line:#1c2c4b;--soft:#14223d;--blue:#6aa8ff;--deep:#2f66f0;--bd:#1c2c4b}}
```

| Token | Role | Figma mapping hint |
|---|---|---|
| `--bg` | page background | page/canvas fill |
| `--card` | cards, sheets, dialogs | surface fill |
| `--ink` / `--mut` | primary / secondary text | text/primary, text/secondary |
| `--line` / `--bd` | hairlines and borders (1px) | stroke/subtle |
| `--soft` | tiles, chips, icon wells, stat cards | surface/muted |
| `--blue` | links, active tab, icon color | brand/accent |
| `--deep` | primary button fill (navy light / blue dark) | button/primary |
| `--red` `--amb` `--grn` | risk levels: high / watch / safe | status/* |
| `--redsoft` | soft red background | status/danger-subtle |

Fixed (non-themed) colors used on purpose:
- Live ticker band and splash/footer: `#081426` (+ `#e5382c` label, `#ffc23d` highlight, `#ff6b5e / #4ddc8c / #7db6ff` data colors).
- Map pins/legend (`RC` in `app.js`): high `#e53935`, watch `#f5a000`, safe `#1e9e48`.

**Typography:** headings, numbers, nav and tab labels use `"Prompt","Noto Sans Thai",sans-serif`; body uses `"Sarabun","Noto Sans Thai",Tahoma,sans-serif` (Google Fonts links in `index.html`). Big stat numbers: `clamp(30px,3.4vw,44px)`, weight 600, tight letter-spacing.

**Spacing / radius / shadow:** no scale tokens — values are literal. Observed radii: 8–24px (cards 22px, tiles 10–14px, pills 99px, round 999px). Prefer flat surfaces: 1px `--line` border, **no shadows** on cards.

**Token transformation:** none (no Style Dictionary). If Figma variables change, edit the CSS values by hand.

## 2. Component library

There is **no component framework or Storybook**. "Components" are:

1. **Static HTML sections** in `index.html` (`<aside id="side">`, `<main>`, `.tabbar`, dialogs).
2. **Render functions in `app.js`** that build HTML strings and assign `innerHTML`:

| Function | Renders |
|---|---|
| `drawSh()` / `drawSp()` | shelter list / supply-point list (`#shl`, `#spl`) |
| `renderPins()`, `drawHeat()`, `drawMap()` | inline-SVG map pins and heat layer |
| `drawLv()` | risk-level panel (chips + area list, `#lvl`) |
| `drawSol()`, `openSos()` | SOS request list and detail `<dialog id="sdt">` |
| `renderNews()` | news cards |
| `kin()` | live ticker content (`#tk`) |
| `showStats()` | the three stat cards (R / W / S counters) |

`draw()` re-renders everything; call it after mutating the data arrays.

**Data is in-memory arrays** at the top of `app.js` (no backend): `areas`, `shelters`, `supplies`, `reqs`, `stats`, `news`. Tuple shapes, e.g. `shelters=[name, place, "ok"|"full"]`, `areas=[name, x, y, "r"|"w"|"s"]`, `reqs=[title, "พิกัด: …", time, phone, detail, status]`.

**Reusable CSS building blocks** (reuse instead of inventing new ones):
- Card: `<section class="card pn <view>">` + `.hd` header (`<i>emoji</i><h2>Title<small>English</small></h2>`).
- List row: `.row` / `.it`, thumb `.th`, status pill `.pill.p-ok|p-lim|p-prog|p-full`.
- Chips/filters: `.chips button(.on)`. Stat card: `.stats .st` (clickable, has `.sg` hint).
- Buttons: `.sosbtn`, `.add`, dialog `.btns`. Dialogs use native `<dialog>` + `showModal()`.
- Visibility per view: card classes `pn m` (map), `sh`, `su`, `so`, `nw`, `ml`, `ad`; shown/hidden by `body[data-v="…"]` rules.

When converting a Figma component: create the markup inside a render function (or a static section), give it a class composed from the blocks above, and put new CSS **at the end of `style.css`** under a labelled comment.

## 3. Frameworks, styling, build

- **UI:** vanilla JS (ES5-style `var`/functions, global scope). IDs of elements are used as globals (e.g. `sol`, `tk`, `fp`) — don't rename IDs without grepping `app.js`.
- **Styling:** one global stylesheet `style.css` (~44 KB), plain CSS + custom properties. No CSS Modules/preprocessors.
- **Build/bundler:** none. Files are served as-is: `index.html`, `style.css`, `app.js`.
- **PWA:** `manifest.webmanifest`, `sw.js` (network-first, caches core files). Bump `CACHE` in `sw.js` when you rename/add files.

## 4. Asset management

- **No raster/video assets.** The map is an inline `<svg>` in `index.html`; pins are generated by `renderPins()`.
- App icons: `icon.svg`, `icon-192.png`, `icon-512.png` (referenced by manifest and `<link>`s).
- Only external requests: Google Fonts (Prompt, Sarabun, Noto Sans Thai). No CDN for images, no optimization pipeline. If a Figma design needs imagery, export optimized SVG/WebP to a new `assets/` folder and add it to `FILES` in `sw.js`.

## 5. Icon system

- **Source of truth:** the `IC` object in `app.js`: `emoji → SVG path data` on a **24×24** viewBox, rendered with `stroke:currentColor; fill:none; stroke-width:1.7; round caps/joins` (class `.ic`).
- **Usage:** write an emoji in markup or in a JS string (e.g. `🏠 หน้าหลัก`); `ico()` (run by a `MutationObserver` on `<body>`) replaces it with `<svg class="ic" data-k="🏠">…</svg>`. So emojis in source are *placeholders*, never shown to users.
- **Add an icon:** add `"🔧":"M…"` to `IC` (strip the `\uFE0F` variation selector in the key). Export from Figma as a 24px stroke icon, flatten to one path string.
- **Sizing/color:** `.ic{width:1.15em;height:1.15em}`; icons inherit text color. Icon wells: `.hd i`, `.th` (soft background, `--blue` icon).
- **Motion:** per-icon animations keyed by `svg[data-k="…"]` in the `/* animated icons */` section (`ic-bob`, `ic-ring`, `ic-spin`, `ic-hop`, `ic-pulse`, `ic-blink`, `ic-pop`).
- **Gotcha:** `<option>` and `placeholder` text are not converted (see how `#sc`/`#xc` option labels are handled at the end of `app.js`).

## 6. Responsive behaviour

Breakpoints (max-width unless noted): **980px** (tablet/mobile = app mode) and **700px** (small phones); `min-width:981px` for desktop-only tweaks; `hover:hover` guards hover effects.

- **Desktop (>980):** sticky header with `#nav` pill nav, left `aside#side` info drawer, two-column `main` grid.
- **≤980:** `#nav` hidden; fixed bottom `.tabbar` (5 buttons, raised red SOS FAB), "เมนู" opens bottom-sheet `<dialog id="more">`; body gets bottom padding for the bar; stats grid stays 3 columns.
- Safe areas: `:root` pads with `env(safe-area-inset-*)`; fixed bars add the inset to their own padding.
- Theme: dark mode via `prefers-color-scheme`, overridable with `data-theme="light"`.

## 7. Project structure

```
flood-alert/
├─ index.html            # all markup: header, #nav, .tabbar, <main> cards, <aside id="side">, dialogs
├─ style.css             # layered stylesheet; newest layers at the bottom win
├─ app.js                # data arrays, render functions, view switching (go()), admin, SOS, map
├─ manifest.webmanifest  # PWA manifest
├─ sw.js                 # service worker
├─ icon.svg, icon-192.png, icon-512.png  # app icons (kept at root so Netlify Drop uploads them)
├─ .vscode/              # Live Server recommendation
├─ README.md             # how to run
└─ CLAUDE.md             # this file
```

**Views** are `data-v` values on nav/tab buttons: `all, map, supply, shelter, sos, news, admin, i-about, i-contact, i-faq, i-guide, i-kit`. Switch with `go("map")` (clicks the matching `nav [data-v]` button, which sets `body.dataset.v`). The dashboard (`all`) shows summaries; clicking summary cards/links calls `go()` to the dedicated view.

## 8. Known quirks — read before editing

- `style.css` contains **stacked overrides** from earlier redesigns; to change something, search for *all* selectors that match it and edit the last one (or add a later, equal-specificity rule).
- `app.js` defines some functions **twice** (`kin`, `s`); the **last** declaration wins. Edit the later one.
- `stats.A` (affected people) and shelter capacity fields still exist in data but are **intentionally hidden** in the UI (`.stats .st:nth-child(4)`, shelter bar removed). Don't re-surface them unless asked.
- Admin login is a client-side demo (`authed` flag, `sessionStorage`/`localStorage`); nothing is secure or persisted server-side. SOS "send" does not reach any agency — it offers `tel:` links and share/copy only.
- Don't use `alert()`/`confirm()` for new UI where avoidable; use the `toast()` helper or `<dialog>`.

## 9. Figma MCP workflow (checklist)

1. `get_design_context` for the node → treat the generated React/Tailwind as a **visual reference only**.
2. Map colors/fonts/radii to §1 tokens; if a token is missing, add it (light + dark) at the end of `style.css`.
3. Reuse §2 building blocks; add markup via an existing render function or a static section.
4. Icons → §5 (`IC` map). Images → §4.
5. Verify at ≥981px, 390px width, and in dark mode; confirm reduced-motion is respected.
6. Keep Thai copy, `esc()` all dynamic text, and update `sw.js` `FILES` if you add files.
