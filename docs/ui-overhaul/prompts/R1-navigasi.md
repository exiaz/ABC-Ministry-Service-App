# R1 — Navigation: bottom bar + Kelola menu (size M)

Recommended worker: Sonnet 5.5, effort medium. Paste the block from `R-aturan-bersama.md` first. **Start after R0 is applied** (this package uses the R0 components and icons).

## Goal

Replace the "Modul" menu (groups "Ruang kerja" + "Pengelolaan", up to 20 links) with the mockup navigation:
- **Phone (<1101 px):** a bottom bar with 5 equal columns: Beranda · Pelayanan · center button · Kelola · Akun. Labels 12 px.
- **Desktop (≥1101 px):** a sidebar with the same destinations; the Kelola content is open and grouped.

Reference: `mockup ui_ux/redesign/03-staf-supervisor.html` screens 1, 3, 4 (Kelola sheet) and 6 (desktop); `02-mentor.html` screen 1.

## Write scope

- `msa-session.js` (the shell builder near lines 240–285, `renderCreate`, `navIcons`, `accountMenu`)
- `msa-shell.css`
- Tests whose assertions change because of this task (see below)
- status report `docs/status/<date>-<agent>-r1-navigasi.md`

## Known facts

- `msa-session.js` builds the shell: `<aside id="msa-navigation" class="ui-nav ui-tokens">` contains `nav[aria-label="Navigasi utama MSA"]`.
  - `msa-nav-primary` holds Beranda, Pelayanan, Kalender (`/msa-events.html#kalender`).
  - The menu is `<details id="modul" class="msa-nav-menu">` + `<summary>` "Modul" + `.msa-nav-panel` with the groups.
- The links come from `profile.modules` plus the modules of the active organization. **The server already filters them by permission.** The client must not add a destination that is not in that list.
- Below 1101 px the menu already behaves as a sheet: Escape closes it, Tab is trapped, page scroll is locked, focus returns. Keep this behavior.
- The center button is now `#msa-create` (link `/msa-events.html#baru`, "Buat pelayanan"). It shows when `setMsaCreate(true)` is called.
- **17 tests** use `#msa-navigation a[href="..."]` and `#modul > summary` (a click opens the menu). Examples:
  - `tests/emulator/msa-{finance,import,inventory,office,recap,stories,volunteers,worst-data}-ui.mjs`
  - `tests/msa-{access,assignments,import,invitations,partners,portal,recap,stories,volunteers}-browser.mjs`
- **Keep `id="modul"` as a `<details>` element with a `<summary>`, and keep every link as an `<a href>` inside `#msa-navigation`.** Then these tests do not need to change. If a test must change anyway, update it and record old -> new.

## Tasks

1. **Fixed destinations:**
   - Beranda (`/`).
   - Pelayanan (`/msa-events.html`), only when the events module is present.
   - The center button.
   - Kelola (`#modul`, summary label "Kelola", icon `layout-grid`).
   - Akun (the existing account menu, icon `user`).
   - Kalender moves into the PELAYANAN group of Kelola. Its link stays `/msa-events.html#kalender`.
2. **Kelola groups.** Group headings are 12 px capitals. Do not show an empty group.
   - PELAYANAN: `/msa-events.html#kalender` (Kalender), `/msa-partners.html`, `/msa-stories.html`, `/msa-recap.html`, `/msa-core.html`, `/msa-dashboard.html`
   - ORANG: `/msa-volunteers.html`, `/msa-assignments.html`
   - BARANG & UANG: `/msa-inventory.html`, `/msa-finance.html`
   - KANTOR: `/msa-office.html`
   - SISTEM: `/msa-users.html`, `/msa-devices.html`, `/msa-accounts.html`, `/msa-access.html`, `/msa-partner-kinds.html`, `/msa-import.html`, `/identity-review.html`, `/account-recovery.html`, `/migration-readiness.html`, `/visual-studio.html`
   - A module that is in no group shows in an untitled group at the end (current behavior).
   - Link labels stay as given in `profile.modules`. Use one icon per destination (update `navIcons` with the R0 icons). Do not use one icon for two destinations.
3. **Center button (decision K-R1).** Add a new public function, for example `setMsaActions(actions)`, with `actions = [{href,label,icon}]`.
   - 0 actions → do not show the center button. Either keep 5 columns with an empty slot or use 4 columns; choose the tidier result and record it.
   - 1 action → the center button goes directly to that action.
   - 2 or more actions → the center button opens a "Buat atau catat" sheet with action tiles (R0 tile component). The sheet behaves the same as the Kelola sheet.
   - For now the only source of actions is `setMsaCreate(true)` → `{href:'/msa-events.html#baru',label:'Buat pelayanan',icon:'plus'}`. Keep `setMsaCreate` and the id `#msa-create` on the center button, so that existing callers and tests still work.
   - R3 will add the other actions from the R2 endpoint. Do not guess permissions in the client.
4. **Active page:** the destination of the current page gets `aria-current="page"` and the yellow active style from the mockup. When the page is inside Kelola, the Kelola button is active.
5. **Layout:**
   - The bottom bar has 5 equal columns, height from the `--nav-height` token, and a 56 px black center button.
   - The 12 px labels stay on one line at 360 px.
   - The bar does not cover page content (`ui-with-nav`).
   - The organization pill and the pilot banner continue to work.

## Tests

- `npm.cmd run check`, `npm.cmd test`.
- Browser tests: `node tests/msa-portal-browser.mjs`, `node tests/msa-access-browser.mjs`, `node tests/msa-invitations-browser.mjs`, and at least one emulator suite that opens `#modul` (for example `tests/emulator/msa-inventory-ui.mjs`; see `package.json` or the README for how to run it).
- Screenshots:
  - 360 px: the bottom bar, the open Kelola sheet, and the center-button sheet with 2 or more actions (use test data).
  - 1365 px: the sidebar.
- An account with no modules: only Beranda and Akun show, with no error.

## Out of scope

Beranda content (R3), the actions/summary endpoint (R2), the styling of module pages.
