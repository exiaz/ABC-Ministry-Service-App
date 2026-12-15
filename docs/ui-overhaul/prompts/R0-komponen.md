# R0 — Shared components and icons (size S)

Recommended worker: Sonnet 5.5, effort medium. Paste the block from `R-aturan-bersama.md` first.

## Goal

Supply the components and icons that the redesign mockup uses, so that packages R1–R10 can use them. **Do not change any app page yet.**

## Write scope

- `ui/msa-components.css`
- `assets/icons/ui-sprite.svg`
- `ui-gallery.html`, `ui/ui-gallery.css`, `ui/ui-gallery.js`
- status report `docs/status/<date>-<agent>-r0-komponen.md`

## Known facts

- `ui/msa-components.css` (253 lines) already has:
  - `.ui-btn` with `--block --dark --fab --gray --icon --secondary --tertiary --text --yellow`
  - `.ui-badge` (24 px status badge), `.ui-chip` (48 px filter chip), `.ui-tabs`/`.ui-tab`
  - `.ui-sheet`, `.ui-sheet-backdrop`, `.ui-sheet__grip`, `.ui-sheet__actions`, `.ui-savebar`
  - `.ui-card`, `.ui-panel`, `.ui-stat*`, `.ui-state*`, `.ui-banner`
  - `.ui-field*`, `.ui-input`, `.ui-select`, `.ui-search`, `.ui-link-row*`, `.ui-student-row*`
  - `.ui-nav*`, `.ui-h-greeting`/`-screen`/`-title`/`-subtitle`, `.ui-caption`, `.ui-label-caps`, `.ui-avatar`, `.ui-donut`, `.ui-week`
- Tokens are in `ui/msa-tokens.css` (`--type-*`, `--space-*`, `--radius-*`, `--control`, colors). Use the tokens. Do not write a new value when a token exists.
- The sprite `assets/icons/ui-sprite.svg` has 32 icons with id `ui-i-<name>` (Lucide style, viewBox 24, stroke). Code calls them through `uiIcon(name)` in `msa-session.js`.
- The mockup uses `mockup ui_ux/redesign/pil-mockup.css` and the icons in the `icons` object of `mockup ui_ux/redesign/mockup.js`. These icon paths were drawn for this project. You may copy them.

## Tasks

1. **Reuse first.** For each component below, check whether an existing class is sufficient with a small addition. Make a new class only when no equivalent exists.
2. Add these components. You may choose the class names; start them with `ui-` and list them in the report.

   | Component | Mockup reference (class in pil-mockup.css) | Used in |
   |---|---|---|
   | Count badge next to a section heading (white number on red, 24 px) | `.sec .n` | Beranda |
   | Action card: round icon + title + caption + button on the right | `.card .row` + `.ic .ttl .meta` + `.btn` | Beranda, review lists |
   | Item row with a quantity on the right | `.li` + `.qty` | Inventaris |
   | Stepper − number + (48 px buttons with aria-label) | `.stepper` | Inventaris, cash count |
   | Menu tiles in a sheet (icon + label, 2–3 columns) | `.tiles .tile` | Kelola menu, action sheet |
   | Location breadcrumb | `.crumb` | Inventaris |
   | Bottom action bar that replaces the navigation during a task | `.bar` | Absensi, stock entry |
   | Label–value pairs | `.kv` | detail screens |
   | History timeline | `.tl` | receipt and item history |
   | Group heading inside a menu sheet (12 px capitals) | headings "PELAYANAN", "ORANG" in the Kelola sheet | Kelola menu |

3. Add the missing icons to the sprite with Lucide-style names. As a minimum: `layout-grid`, `package`, `receipt`, `hand`, `scale`, `banknote`, `handshake`, `book-open`, `key`, `upload`, `clock`, `arrow-left-right`, `truck`, `camera`, `shield`, `log-out`, `phone`, `file`, `building`, `layers`, `door-open`, `arrow-down-to-line`, `arrow-up-from-line`, `lock`, `copy`, `share`, `filter`, `sliders-horizontal`, `minus`, `mail`, `menu`, `flag`. Do not change the existing icons.
4. Add a new section to `ui-gallery.html` that shows each new component and all icons, with fictional data (role names such as "Mentor A"; a sample location may be "Lokasi 1").

## Acceptance criteria

- No `msa-*.html` page changes its appearance. Do not change the behavior of existing classes. If you change a rule of an existing class, say so and show that the pages that use it stay the same.
- Gallery at 360 px: no overflow, pills on one line, type sizes only from tokens.
- `npm.cmd run check` and `npm.cmd test` pass.
- The report names gallery screenshots at 360 px and 1365 px.
