# Handoff brief: UI display stages for Antigravity (Neon orchestrator, Hydrogen workers)

Agent: Claude (Opus, planner) · Branch: development · Base: development @ c1cff66 · Date: 2026-11-29
Status: PLAN ONLY (no code changed) · Production: NO-GO

Audience: Antigravity (`agy`). Neon (`gemini-4-neon-medium`) plans, writes worker briefs, reads diffs, runs tests and writes status files. Hydrogen-medium (`gemini-4-hydrogen-medium`) writes code. Hydrogen-low (`gemini-4-hydrogen-low`) scans and makes small edits. The user starts and stops agy. Do not use `delegate.mjs`. This file is agent-facing (English); UI strings stay Indonesian, quoted exactly.

## 0. Read first (mandatory, in this order)

1. `AGENTS.md` (single rule source) and `docs/agents/KOLABORASI.md`.
2. `PROJECT_STATUS.md`, the top entry only (29 November 2026).
3. `docs/ui-overhaul/BRIEF.md` sections 2 (scope limits), 4 (contrast), 5 (open findings), 7 (verification), 8 (design principles).
4. Design sources: `ui/msa-tokens.css`, `ui/msa-components.css`, `ui-gallery.html`, `.taste/` (read only).
5. `docs/status/_TEMPLATE.md` (report format).

### Facts verified by the planner on 2026-11-29 (read the code again before you rely on them)

- Working tree clean on `development` @ `c1cff66`. `npm.cmd run check` PASS (286 files) and `npm.cmd test` 410/410 were reported by the orchestrator on 29 Nov; the planner did not run them.
- The UI phase table in `BRIEF.md` section 1 is older than the work. `PROJECT_STATUS.md` (19 and 20 Nov entries) records P4a–P4c IMPLEMENTED (portal home, Pelayanan, Kalender), P4d PARTIAL (`local-account-setup` deferred, needs `local-msa-setup.mjs` server work by Codex), P5-B/C served, P6b/P6c (attendance dashboard) IMPLEMENTED, P7–P10 closed. **Therefore this brief has no "P4 portal home / Pelayanan / Kalender" stage.** Do not rebuild those screens.
- Every active `msa-*.html` body has class `ui-root`, so the halo rule `:is(.ui-root,.ui-tokens) :focus-visible{...;box-shadow:0 0 0 2px #fff}` (`ui/msa-components.css:6`) already cascades to most controls. The outline-only rules (`msa-shell.css:21,85,178,225`, `ui/msa-rundown.css:41`, `ui/msa-admin.css:210,250`) do not set `box-shadow`, so they do not remove the halo by themselves. The halo is lost only where a rule with higher specificity sets `box-shadow` on the focused element (example: `msa-shell.css:181` `body[data-msa-portal] :is(.ui-card,.ui-stat,.msa-event-card){box-shadow:none}`). `mentor-account.html` has `body class="mentor-account"` without `ui-root`. Stage 1 is a computed-style audit, not a blind edit.
- Chart files: `ui/pil-charts.js`, `ui/absen-charts.js`, `ui/review-charts.js` are byte-identical (SHA-256 `9d2f929f…`); `ui/msa-charts.js` is different and is the only chart module of an active page (`msa-dashboard.js:2`). `tests/pil.test.mjs:31` asserts that `ui/pil-charts.js` equals `.taste/app-kit/charts.js`; `server.mjs:17,26` and `tests/absen-preview.test.mjs`, `tests/review.test.mjs` serve and fetch the copies; `BRIEF.md` section 6 says `ui-absen.html`/`ui-review.html` wait for a user decision (retire/archive). **Chart dedupe is excluded** (see section 7).
- Status colours: `--positive`/`--warning` exist only in prototype kits (`ui/pil-kit.css`, `ui/absen-kit.css`, `ui/review-kit.css`, three different greens). No active stylesheet uses a status colour hex; active badges use `--accent-yellow`, `--primary`, icon glyphs (`ui/msa-admin.css:56-59`). **Shared status tokens are excluded** (no consumer; it would be a speculative token).
- `ui/msa-tokens.css:25-26` already defines `--type-hero` (800 48/52) and `--type-subtitle` (700 24/28). `BRIEF.md:142` ("Hero 48/52 dan Subjudul 24/28 belum ada") is stale. The `--type-body` difference (400 16/24 vs D0 600 16/20) is still open and is a design decision for the user.
- Pages without `.ui-state` markup for non-ready states: `msa-accounts.js`, `msa-devices.js` (session card with legacy `<a class="btn">`), `msa-dashboard.js` (own `.dash-skel`/`.dash-state`), `msa-users.js`, `msa-core.js` (plain text in `#msa-list` / `#feedback`).
- Browser tests that already measure 360/390/768/1365: `tests/msa-portal-browser.mjs`, `tests/msa-portal-focus-browser.mjs`, `tests/msa-access-browser.mjs`, `tests/msa-assignments-browser.mjs`, `tests/msa-partners-browser.mjs`, `tests/auth-pilot-browser.mjs`, `tests/pil-browser.mjs`. The 2B/2F pages are measured only at 360 and 1365 (`tests/emulator/msa-rundown-ui.mjs:55`) or 360 (`tests/emulator/msa-stories-ui.mjs:27`). `tests/emulator/msa-worst-data-ui.mjs` (mock API, no emulator) covers users, core, partners, assignments, dashboard at 360 only.

### Real test commands (from `package.json` and `tests/stage3.mjs`)

| Purpose | Command |
|---|---|
| Syntax/import check | `npm.cmd run check` |
| Unit tests | `npm.cmd test` (`node --test tests/*.test.mjs`) |
| Token contrast | `node --test tests/ui-tokens.test.mjs` |
| Whitespace | `git diff --check` |
| Rundown (emulator + Chrome) | `node tests/stage3.mjs --rundown` |
| Stories (emulator + Chrome) | `node tests/stage3.mjs --stories` |
| Visual gate | `node tests/stage3.mjs --visual` |
| All browser suites | `node tests/stage3.mjs --from-browser` (long; run once per stage at most) |
| Worst data (mock API) | `node --test tests/emulator/msa-worst-data-ui.mjs` |
| Portal browser | `node tests/msa-portal-browser.mjs` (about 11 min), `node tests/msa-portal-focus-browser.mjs` |
| Gallery / Pil prototype | `node tests/pil-browser.mjs` |

Playwright resolves from `playwright` or `ABC_PLAYWRIGHT_MODULE`; Chrome from `CHROME_PATH` or `C:/Program Files/Google/Chrome/Application/chrome.exe`. Never run two `stage3` emulator runs at the same time (port clash, see P9 S5 in `PROJECT_STATUS.md`).

## 1. How Neon runs each stage (one cycle per stage)

1. **Start check.** Run `git rev-parse --show-toplevel`, `git branch --show-current`, `git status --short`. Root must be `D:/Work/ABC Ministry Service App/abc-ministry-service-app`, branch `development`. If any in-scope file has uncommitted changes that this stage did not make, stop and ask the user. Write down the baseline `git rev-parse HEAD`.
2. **Plan.** Read the in-scope files in full. Confirm that the line references in this brief are still correct. If the code differs from this brief, the code wins; record the difference.
3. **Scan (Hydrogen-low, read only).** Give the scan tasks of the stage. Ask for a report of 300 words or less with `file:line` references, not file dumps.
4. **Brief (Neon → Hydrogen-medium).** Copy the stage's worker brief, add the scan results, list the exact files that the worker may write. One writer at a time.
5. **Read the real diff.** Run `git diff -- <in-scope paths>` and `git status --short`. Reject the whole diff if it touches a file outside the stage scope, changes an `id`/`name`/`data-*`/ARIA hook, a hash route, a URL, a request/response field, or test-asserted text without the paired test change. Do not accept a worker summary instead of the diff.
6. **Verify.** Run the stage's commands. Do the browser check (section 2). Record real pass/fail counts.
7. **Report.** Write `docs/status/2026-MM-DD-antigravity-<stage-slug>.md` from `docs/status/_TEMPLATE.md` (body in Indonesian, technical terms in English), with the sections "Kontrak yang berubah", "Kebutuhan integrasi", "Serah terima", and a commit proposal (English Summary + Description).
8. **Stop.** Tell the user the result and wait. Do not start the next stage without the user's "go". Do not commit.

Retry rules: a transient failure (tool crash, port busy) gets one retry. A logic failure gets at most two worker rounds with a written critique. After that, Neon stops and reports. Tell the user in one line which worker failed, why, the attempt number, and the next step.

## 2. Shared verification rules

- Browser check at **360×800 and 1365×900** for every stage (Stage 3 adds 768×1024). Use Chrome through Playwright, fictional data only, IDs and names with prefix `test-`, a server on an isolated port (`listen(0)` like `tests/emulator/msa-worst-data-ui.mjs`, or the emulator ports that `stage3` sets). Put screenshots under `.emulator-data/<stage>/` (ignored by Git). Do not commit screenshots.
- Measure, do not estimate: `document.documentElement.scrollWidth <= innerWidth`; touch targets via `getBoundingClientRect()` ≥ 48×48 for interactive elements; focus style via `getComputedStyle(el)` after keyboard `Tab`.
- A temporary probe script goes in a scratch folder outside the repo, or is deleted before the report. Name it in the report.
- Record what was not tested: physical devices, Safari/iOS, screen readers, real Firebase, PWA cache. The user does the manual device and screen-reader tests.
- Never fix a failing test by adding a timeout or weakening an assertion. Find the root cause or stop.

## 3. "Do not" list (all stages)

- Do not commit, push, merge, rebase, stash, reset, amend, deploy, create or switch branches. No `git add -f` (also not for `.taste/` or `.impeccable/`). No `git rm --cached`, no `git clean`.
- Do not edit `backend/`, `firestore.rules`, authentication, session, authorization, device proof, the data or Absensi model, `server.mjs`/`admin-server.mjs`/`mentor-server.mjs`/`local-*.mjs`, `sw.js`, `PROJECT_STATUS.md`, `AGENTS.md`, `CLAUDE.md`, `.gitignore`, `docs/agents/`, `.claude/`, `.codex/`, `.agents/`, `.taste/`, `.impeccable/`.
- Do not edit `secure-mentor.js` (ATT-2 note and confirmation wording at about line 109 is an open user decision).
- Do not decide or touch: the three workbook questions (grand plan `docs/status/2026-11-14-claude-grand-plan-msa.md` §4/§7), H2 decisions, 2G import, 2H-c recap view, the `ABC_MSA_AUTHZ`/`ABC_MSA_AUTHZ_M3` flags, retire/archive of `ui-absen.html`/`ui-review.html`, the `--type-body` value.
- Do not build P6 (Anak/Volunteer dashboard): it is blocked on an authorized aggregate API (Codex backend).
- Do not design new screens without a mockup: Volunteer list, Akun, Riwayat, Jadwal Mentor. Navigation targets without a route stay hidden (`BRIEF.md` 2.5).
- Do not add npm dependencies, frameworks, CDNs or a build step. Vanilla HTML/CSS/ES modules only.
- Do not show numbers, charts or features that the API does not return. Hiding a control is not access control; do not add UI that implies a permission.
- Do not use real names or real children's data. Fixtures are fictional and `test-*`.
- Do not use `delegate.mjs`. Workers do not delegate.

## 4. File ownership and conflicts

- One writer per file at a time. Within agy, only one Hydrogen-medium writes per stage; Hydrogen-low scans read-only (or does a named small edit in a file that no other worker holds).
- Claude and Codex can work in the same workspace in parallel. Before each stage and again before the report, run `git status --short`. If a file in your scope changed and you did not change it, stop writing that file and ask the user. Never overwrite, revert or "clean up" changes that you did not make.
- Default ownership (`docs/agents/KOLABORASI.md`): Codex = backend/auth/data; Claude = UI/UI text; integrator = `sw.js`, `PROJECT_STATUS.md`, agent config. The user assigns these UI stages to agy for the duration of each stage only.

## 5. Stages

Run in order: S1 → S2 → S3 → S4. Each stage is independent in files, so the user may skip one, but do not run two at once.

---

### Stage 1 — Focus halo audit and stale BRIEF rows

**Goal.** Every keyboard-focusable control on the active pages shows the focus ring `var(--focus-ring)` plus a light halo (`box-shadow:0 0 0 2px var(--surface-100)` or `#fff`, the existing pattern), so the rule in `BRIEF.md:140` holds also on red/dark surfaces. Correct the stale BRIEF rows.

**In scope (verified to exist).**
- `msa-shell.css` (focus rules at lines 21, 85, 169, 178, 225; `box-shadow:none` at 181)
- `ui/msa-rundown.css` (line 41)
- `ui/msa-admin.css` (lines 14, 210, 250)
- `ui/msa-components.css` (line 6, 207) — only if the scan proves a missing halo that no page stylesheet can fix
- `docs/ui-overhaul/BRIEF.md` rows at lines 140 and 142 (Indonesian text)

**Out of scope.** All `*.js`, all `*.html`, `ui/pil*.css`, `ui/absen*`, `ui/review*`, `ui-gallery.*`, `ui/msa-tokens.css` (no token value changes), `mentor-account.html`/`ui/msa-auth.css` (report only, see stop conditions), every file in section 3.

**Hydrogen-low scan tasks (read only).**
1. List every `:focus-visible`, `:focus`, `:focus-within` rule in the in-scope CSS files with `file:line`, selector, specificity, and whether it sets `box-shadow`.
2. List every rule in active stylesheets (`msa-shell.css`, `ui/msa-*.css` except kits) that sets `box-shadow` on an element that can receive focus (buttons, links, inputs, `[tabindex]`, `.ui-card` with `tabindex`, `.rdn-scroll`), with specificity. Mark the ones that beat `:is(.ui-root,.ui-tokens) :focus-visible` (0,2,0).
3. Report focusable controls that sit on `--primary`, `--ink` or `.ui-panel--dark`/`.ui-panel--focus` backgrounds in active pages (BRIEF says only `ui-gallery.html` has them; confirm).

**Brief to Hydrogen-medium.**
- For each case from scan 2 where a focused element loses the halo, add the halo to that element's `:focus-visible` state in the same stylesheet, with a selector of equal or higher specificity. Keep the outline colour `var(--focus-ring)`; change `ui/msa-rundown.css:41` from `var(--accent-3-text)` to `var(--focus-ring)` (same hex `#1d5f99`, consistent name) and add the halo.
- Do not add `box-shadow` to rules where the halo already cascades (no-op churn). Do not change outline width/offset.
- Update `BRIEF.md:142`: hero/subtitle exist (`--type-hero`, `--type-subtitle` in `ui/msa-tokens.css:25-26`); keep the open `--type-body` difference as open (user decision). Update the last sentence of `BRIEF.md:140` to the measured result. Indonesian, no new claims.
- Acceptance: (a) a computed-style probe at 360 and 1365 shows, for each focused control on `msa-portal.html`, `msa-dashboard.html`, `msa-rundown.html`, `msa-rundown-field.html`, `msa-access.html`, `msa-events.html`, an outline of 3px `rgb(29, 95, 153)` and a `box-shadow` that contains a 2px white/`surface-100` ring; (b) `node --test tests/ui-tokens.test.mjs` passes; (c) no selector other than focus states changes; (d) `git diff --stat` lists only in-scope files.

**Verification.** `npm.cmd run check`, `npm.cmd test`, `node --test tests/ui-tokens.test.mjs`, `git diff --check`, `node tests/msa-portal-focus-browser.mjs`, `node tests/stage3.mjs --rundown`. Browser probe as in acceptance (a).

**Contract-change rules.** No hook, text or token value changes. Expected "Kontrak yang berubah: none".

**Stop and ask the user if:** a fix needs a token value change; a fix needs a change in `ui/msa-components.css` that changes `ui-gallery.html`; `mentor-account.html` controls lack the halo (that page is the Mentor path; report it, do not fix in S1); the probe cannot get an authenticated page state with mock data.

**Report slug.** `antigravity-s1-focus-halo`. Include the scan table (selector, before, after).

---

### Stage 2 — Shared state markup for Akun, Perangkat and Dasbor

**Goal.** The non-ready states (checking session, error, denied, loading) on `msa-accounts`, `msa-devices` and `msa-dashboard` use the shared `.ui-state` pattern (icon + title/text, `role="status"` or `role="alert"`, "Coba lagi" where a retry exists), like `msa-stories.js:27`. Status is not shown by colour only. Produce a read-only inventory of states for all active pages.

**In scope (verified to exist).**
- `msa-accounts.js` (the `render()` non-active branch, lines about 8-14)
- `msa-devices.js` (the `render()` non-active branch, lines about 11-16)
- `msa-dashboard.js` (`loading`/`message` helpers, lines 26-28)
- `ui/msa-admin.css` (only rules under `body.msa-dashboard .dash-*`, `body.msa-accounts`, `body.msa-devices`)

**Out of scope.** `admin-client.js`, `admin-accounts.js`, `admin-devices.js`, `admin-backup.js`, `admin-calendar.js`, `msa-session.js` (import only, no edits), `msa-users.js` and `msa-core.js` (their state text sits beside login/session code, and `tests/msa-portal-browser.mjs:102,106,202` waits on `#msa-list` text and `childElementCount`; list findings only), every file in section 3.

**Hydrogen-low scan tasks (read only).**
1. Inventory table for every active `msa-*.js`: loading / empty / error / denied / offline states, the element and `role`, retry present yes/no, uses `.ui-state` yes/no, `file:line`. This table goes into the report for the user and is the input for later work.
2. For the three in-scope files, list every string, class, `id`, `data-*` and `role` in the state branches, and grep `tests/` for each one. Known: `tests/emulator/msa-worst-data-ui.mjs:73` selects `.dash-group, .dash-state`; `tests/msa-portal-browser.mjs:181` asserts "Izin Anda tidak mencakup dasbor kehadiran"; `tests/msa-portal-browser.mjs:145` waits on `#admin-accounts[data-state=ready]`.

**Brief to Hydrogen-medium.**
- Import `uiEsc`, `uiIcon` from `./msa-session.js` (existing exports, `msa-session.js:282-283`) where needed. Write a local `stateHtml` in the same shape as `msa-stories.js:27` (each page keeps its own copy, as the other pages do; no new shared module).
- `msa-accounts.js`/`msa-devices.js`: render the non-active state as `.ui-state` (`.ui-state--error` for `invalid|error|expired|logout-error`), keep the exact texts ("Memeriksa sesi MSA…", `state.message`, "Periksa kembali sesi", "Beranda MSA / Masuk"), keep `data-admin="verify"`, keep the `role` logic, keep `aria-busy` on the root. Replace `<a class="btn" href="/">` with `class="ui-btn ui-btn--secondary"`. Keep the denied text "Izin Anda tidak mencakup pengelolaan akun Admin." as a `.ui-state` with `role="status"`.
- `msa-dashboard.js`: keep classes `dash-skel`/`dash-state` and `id="dash-retry"`, keep all texts; add `ui-state` classes, an icon, and `ui-state--error` for alerts, or only add an icon if the classes conflict with `ui/msa-admin.css:242-244`. Loading keeps `role="status"` and `aria-busy="true"`.
- Acceptance: (a) all tests that grep these pages pass unchanged; (b) at 360 and 1365 the states have no horizontal overflow, buttons/links ≥48 px, icon plus text visible; (c) diff lists only in-scope files; (d) no change in data flow, fetch calls, or the admin-client callbacks.

**Verification.** `npm.cmd run check`, `npm.cmd test`, `git diff --check`, `node --test tests/emulator/msa-worst-data-ui.mjs`, `node tests/msa-portal-browser.mjs` (long; it covers `msa-accounts`, `msa-devices`, dashboard 403). Browser check of the states with mocked `/api/portal/session` responses (pattern from `tests/emulator/msa-worst-data-ui.mjs`).

**Contract-change rules.** Class additions are allowed. Text, `id`, `data-*`, `role` and routes stay. If a test-asserted string must change, stop (do not change it in this stage).

**Stop and ask the user if:** a state needs new text (UI wording is a user/Claude decision); a state needs data the API does not return; a fix would touch `admin-*.js` or `msa-session.js`.

**Report slug.** `antigravity-s2-state-markup`. Include the full inventory table.

---

### Stage 3 — 768 px (tablet) pass for 2B/2F pages

**Goal.** `msa-rundown.html`, `msa-rundown-field.html` and `msa-stories.html` have no horizontal page overflow, no hidden or covered content, readable tables (own scroll region), and targets ≥48 px at 768×1024 (and 1024×768), and the 360/1365 result does not change. Lock it with the existing browser tests. No mockup exists for 768: this is a fit-and-fix pass, not a new layout.

**In scope (verified to exist).**
- `ui/msa-rundown.css` (breakpoints at lines 75-76)
- `ui/msa-rundown-field.css` (breakpoints at lines 26, 30)
- `ui/msa-partners.css`, `ui/msa-admin.css` — only new rules scoped to `body.msa-rundown` or `body.msa-stories` (these files are shared by other pages)
- `tests/emulator/msa-rundown-ui.mjs` (viewport list, line 55; selector switch, line 90)
- `tests/emulator/msa-stories-ui.mjs` (viewport, line 27)

**Out of scope.** `msa-rundown.js`, `msa-rundown-field.js`, `msa-stories.js`, all `*.html`, `msa-shell.css` breakpoints (641–1100 menu sheet behaviour is set by `BRIEF.md:102`), `backend/`, every file in section 3.

**Hydrogen-low scan tasks (read only).**
1. List all `@media` rules that affect the three pages (`msa-shell.css`, `ui/msa-components.css`, `ui/msa-admin.css`, `ui/msa-partners.css`, `ui/msa-rundown*.css`) with their width ranges. Note which layout (card list or table) the rundown Master uses at 768 and at 1024.
2. Read `tests/emulator/msa-rundown-ui.mjs` and `msa-stories-ui.mjs` and describe how they size the viewport, what they assert at each width, and how line 90 chooses `.rdn-item__name` vs `th[scope="row"]`.

**Brief to Hydrogen-medium.**
- First measure (probe at 768×1024 and 1024×768 with the same fixtures as the tests). Fix only measured defects, with CSS in the in-scope files. Keep the 360 and 1365 results identical (screenshots before/after).
- Add `{width:768,height:1024}` to the viewport list in `msa-rundown-ui.mjs`, and make the selector switch at line 90 follow the real breakpoint (not `width===360`). In `msa-stories-ui.mjs`, add a 768 overflow check next to the existing 360 one. Add assertions only; do not remove or relax any existing assertion or timeout.
- Acceptance: (a) `node tests/stage3.mjs --rundown` and `node tests/stage3.mjs --stories` PASS with the 768 viewport included; (b) at 768 the sticky table header, the print/share controls and the bottom navigation do not cover content; (c) no rule outside `body.msa-rundown`/`body.msa-stories` changes in shared files; (d) reduced-motion rule kept.

**Verification.** `npm.cmd run check`, `npm.cmd test`, `git diff --check`, `node tests/stage3.mjs --rundown`, `node tests/stage3.mjs --stories`, then `node tests/stage3.mjs --visual`. Screenshots 360/768/1024/1365.

**Contract-change rules.** None for hooks or text. Test changes are additions; list them in "Kontrak yang berubah" as "test coverage added: …".

**Stop and ask the user if:** a fix needs a new layout decision (for example table vs cards at 768), markup or JS changes, or changes in `msa-shell.css` navigation breakpoints; the emulator does not start (report, do not change launcher code).

**Report slug.** `antigravity-s3-tablet-768`.

---

### Stage 4 — Worst-data coverage for 2B/2F pages

**Goal.** Extend the mock-API test `tests/emulator/msa-worst-data-ui.mjs` (P10 S3) to `msa-stories.html`, `msa-rundown.html` and `msa-rundown-field.html`, and to widths 360 and 768: empty list, 50 rows, 40-character names with and without spaces, long emails. Fix only the overflow/wrap defects that the test proves, in CSS.

**In scope (verified to exist).**
- `tests/emulator/msa-worst-data-ui.mjs` (`HREFS`, `datasets()`, `PAGES` at lines 16-73)
- `ui/msa-rundown.css`, `ui/msa-rundown-field.css`; `ui/msa-partners.css`/`ui/msa-admin.css` only with `body.msa-rundown`/`body.msa-stories` selectors

**Out of scope.** All page `*.js` and `*.html`, `backend/` (read only, to copy response shapes), `tests/stage3.mjs` (the file is already in its browser list at line 66), every file in section 3.

**Hydrogen-low scan tasks (read only).**
1. For each of the three pages, list every `fetch`/`msaFetch` call (method, path, query) in `msa-stories.js`, `msa-rundown.js`, `msa-rundown-field.js`, and the response fields that the render code reads.
2. For each path, find the backend handler (`backend/msa-stories*.mjs`, `backend/msa-rundown*.mjs`, or the route list in `admin-server.mjs`) and copy the real response shape (field names only). The mock must not invent fields. Report any field that the render code reads but the backend does not return.
3. Note the "ready" selector for each page (an element that exists only after render, for example `.ui-state` or a list row).

**Brief to Hydrogen-medium.**
- Add the three pages to `HREFS`/`PAGES` and their mock data to `datasets(n)` with the shapes from scan 2, `test-*` IDs, fictional names. Loop widths `[360,768]` (keep the existing 360 checks as they are).
- Keep the existing checks: no horizontal overflow, long text wraps inside its card, empty state is visible, row buttons ≥48 px, no `pageerror`.
- If the new test fails, fix the CSS defect (not the test). If the defect needs JS or markup, stop.
- Acceptance: `node --test tests/emulator/msa-worst-data-ui.mjs` passes three runs in a row; the existing five pages still pass; no new console errors.

**Verification.** `npm.cmd run check`, `npm.cmd test`, `git diff --check`, `node --test tests/emulator/msa-worst-data-ui.mjs` (×3), `node tests/stage3.mjs --rundown`, `node tests/stage3.mjs --stories`.

**Contract-change rules.** Test additions only; mock shapes must match the backend. No changes to request/response contracts.

**Stop and ask the user if:** the render code reads a field that the backend does not return (that is a contract issue for Codex); a page needs an authenticated flow that the mock cannot give without editing `msa-session.js`; a fix needs JS or markup.

**Report slug.** `antigravity-s4-worst-data-2b2f`.

## 6. Stage report format (each stage)

Use `docs/status/_TEMPLATE.md`. File: `docs/status/<YYYY-MM-DD>-antigravity-<slug>.md`. Header line: `Agent: Antigravity (Neon orchestrator; Hydrogen-medium/low workers) · Branch: development · Base: development @ <hash> · Date: …`. Required content:

- Summary; Changes (file → what and why).
- **Kontrak yang berubah:** hooks/text/routes old → new, or "none"; test coverage added.
- **Kebutuhan integrasi:** `sw.js` cache bump yes/no (agy does not edit `sw.js`; say if a cached asset changed); new server modules: no; one proposed `PROJECT_STATUS.md` index line.
- **Actual verification:** each command with pass/fail counts; browser widths checked; probe script name; not tested (physical devices, Safari/iOS, screen readers, real Firebase).
- Risks and open questions; scan tables.
- **Serah terima:** turn status, baseline commit, scope paths, local changes of others that were kept, remaining work.
- Commit proposal (English Summary + Description). This is not permission to commit.

## 7. Excluded items (with reason; do not start them)

| Item | Reason | Owner |
|---|---|---|
| P4 portal home, Pelayanan, Kalender | Already IMPLEMENTED (P4a–P4c, U6a; `PROJECT_STATUS.md` 19 Nov and 5 Nov) | — |
| P4d `local-account-setup` | Needs `local-msa-setup.mjs` to serve tokens/components (server, Codex) and a UI brief | Codex, then user |
| P5-E cutover | Server cutover and Phase D decision | Codex, user |
| P6 Anak/Volunteer dashboard | Blocked on authorized aggregate API | Codex backend |
| Chart JS dedupe | `tests/pil.test.mjs:31` pins `ui/pil-charts.js` to `.taste/app-kit/charts.js`; `ui-absen`/`ui-review` retire/archive waits for the user | User decision first |
| Shared status-colour tokens | No active consumer; prototype kits disagree (three greens) | User/Claude design decision |
| `--type-body` vs D0 | Design decision | User |
| `.taste/brief.json` vs `BRIEF.md` direction sources | `.taste/` is a tracked design source; reconciliation is a documentation decision | User/Claude |
| Volunteer list, Akun, Riwayat, Jadwal Mentor screens | No mockup and/or no route | User (mockup) |
| ATT-2 wording (`secure-mentor.js` about line 109), workbook questions, H2, 2G, 2H-c, AUTHZ flags | Open user decisions | User |
| `msa-users.js`/`msa-core.js` state markup | Text and DOM shape are asserted by portal browser tests and sit in login/session code | Later stage, after the S2 inventory |
| Device, Safari/iOS, screen-reader tests for 2F | Manual tests by the user | User |

## 8. What the planner did not verify

- Did not run any test or browser; counts come from `PROJECT_STATUS.md` (29 Nov).
- Did not measure computed focus styles; the Stage 1 halo analysis is from CSS specificity reading only.
- Did not check which rundown layout applies at 768, nor the backend response shapes for Stage 4.
- Did not check agy model slugs or agy's own permission/guard setup.

## 9. Ready-to-paste prompt for Neon

```
You are the Antigravity orchestrator (Neon) for the ABC MSA repo at
D:\Work\ABC Ministry Service App\abc-ministry-service-app (branch development).
Read, in order: AGENTS.md, docs/agents/KOLABORASI.md, the top entry of
PROJECT_STATUS.md, docs/ui-overhaul/BRIEF.md sections 2, 4, 5, 7, 8, and the
handoff brief docs/status/2026-11-29-claude-opus-handoff-agy-ui-stages.md.
The handoff brief is your plan. Follow its section 1 cycle, section 2
verification rules, section 3 "Do not" list and section 4 ownership rules.
Use Hydrogen-low only for the read-only scans and Hydrogen-medium for the
writes of one stage. Do not use delegate.mjs. Do not commit, push, merge or
deploy. Do not edit files outside the stage scope.
First: run git rev-parse --show-toplevel, git branch --show-current,
git status --short, and report the result and your Stage 1 plan in 10 lines
or less. Do not write files yet. Start Stage 1 only after I reply "go".
After each stage, write the status file and stop until I say "go" again.
Reply to me in Indonesian.
```
