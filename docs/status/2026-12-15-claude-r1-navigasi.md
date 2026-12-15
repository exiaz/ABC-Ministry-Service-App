# R1 — Navigation: bottom bar + Kelola menu

Agent: Claude (Opus; took over after the R1 worker stopped mid-task) · Branch: development · Base: development @ 0ef47a4 (R0) · Date: 2026-12-15
Status: IMPLEMENTED · Production: NO-GO

## Summary
The "Modul" menu (groups "Ruang kerja" + "Pengelolaan") is replaced by the redesign navigation. Phone (<1101 px): bottom bar Beranda · Pelayanan · center button · Kelola · Akun. Desktop (≥1101 px): sidebar with the same destinations, Kelola open and grouped. Page URLs, `#msa-navigation`, `#modul` (`<details>` + `<summary>`), `#msa-create` and all `<a href>` links are kept, so the 17 navigation tests still find their elements.

## Changes
- `msa-session.js`
  - New `navIcons`: one icon per destination (R0 icons).
  - Kelola groups: Pelayanan (Kalender `/msa-events.html#kalender`, Mitra, Cerita, Rekap, Inti, Dasbor), Orang, Barang & uang, Kantor, Sistem. Links are R0 tiles (`ui-tile` + `ui-disc`) with `ui-group-label` headings; empty groups are not shown; unknown modules go to an untitled group at the end.
  - Kalender moved from the primary bar into Kelola (only when the events module is present).
  - Shared `sheetBehavior()` for the Kelola sheet and the center-button sheet: Escape, Tab trap, scroll lock below 1101 px, focus return, close on same-page hash link.
  - New `setMsaActions(actions)` (K-R1): 0 actions = no center button, 1 = direct link `#msa-create`, 2+ = "Buat atau catat" sheet with tiles (`summary#msa-create`). Only relative same-origin hrefs are accepted. `setMsaCreate(bool)` stays as a wrapper.
  - Account menu shows as the "Akun" column of the bottom bar on phone; avatar and name only in the sidebar.
- `msa-shell.css`: bottom-bar order, sheet panel full width above the bar, sidebar Kelola as rows, account column, removed the floating top-right avatar and its 56 px title padding, org pill now uses the full width.
- `tests/msa-portal-browser.mjs`: Superadmin Kelola links 9 → 10 (Kalender moved in); visible primary links at 390 px 3 → 2 (Kalender moved out).
- `tests/emulator/msa-stories-ui.mjs`: comment only ("Modul" → "Kelola").

## Kontrak yang berubah
- Navigation DOM: Kalender link moved from `.msa-nav-primary` into `#modul .msa-nav-group`. Old → new test values recorded above.
- New export `setMsaActions(actions)` in `msa-session.js`. No API contract changed.

## Kebutuhan integrasi
- R3 calls `setMsaActions()` with the `actions` list from the R2 endpoint.
- `PROJECT_STATUS.md` line proposal: R1 selesai: navigasi bawah + menu Kelola.

## Actual verification
- `npm.cmd run check`: pass (338 files).
- `npm.cmd test`: 444/444 pass.
- `node --test tests/msa-portal-browser.mjs` (emulator, 4 viewports 360/390/768/1365): 1/1 pass, 706 s. Screenshots: `.emulator-data/msa-portal-qa/screenshots/` (git-ignored), incl. `module-menu-390.png`.
- Manual check in the built-in browser (static server, fictional profile, 6 modules, 3 actions): center sheet shows 3 tiles, `//evil.test` action rejected, focus moves into the sheet, scroll locked, Escape closes and returns focus to `#msa-create`; bottom-bar items 62×54 px (center 56 px); no horizontal overflow at 360 px; desktop 1365 px sidebar shows grouped Kelola rows and the "Buat atau catat" pill.
- Fix after review: Kelola tile labels inherited the blue link color from page CSS; set to ink (`msa-shell.css`).
- Not run: the other 16 navigation-dependent browser/emulator suites (they use the kept `#modul > summary` and `#msa-navigation a[href]` selectors).

## Risks and open questions
- A browser that cached the old sprite without revalidation shows empty icons for the new names. The app server sends `Cache-Control: no-cache`, so this only happened on the Python preview server.
- Center-button sheet with 2+ actions is only reachable once R2/R3 supply actions; until then the button is the single "Buat pelayanan" link.

## Serah terima
- Not committed by the worker; integrated and committed by the orchestrator.
- Remaining: R2 (Codex), then R3.
