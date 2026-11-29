# Scan: Fase 1 leftovers (read-only)

Agent: Claude (Haiku 5.5 scan worker) · Branch: development · Date: 2026-11-21
Status: SCAN DONE · No code changed · No commit · No stage · No delegation
Tests run: `node --test tests/mentor-ui.test.mjs` (2/2 pass), `node --test tests/local-msa-setup.test.mjs` (3/3 pass). No emulator, browser or stage3 run.

## Summary

| # | Item | Already fixed? | Size | Decision needed? |
|---|------|----------------|------|------------------|
| 1 | Mentor `/` probe 404 | Yes, in `a927335` (2026-11-18). Verify only. | S (verify) | No |
| 2 | ATT-2 "Belum diabsen" | No. Open. | L (Codex data work) | **Yes** (Q1 rule) |
| 3 | CSP `img-src data:` | Avoided with CSS icons in `mentor-account.css` | S (close) | Only if you want the CSP loosened |
| 4 | `local-msa-setup` tokens/components | No. Open. Real visual gap. | S (HTML only) | No |

---

## Item 1 — Mentor `/` probe 404

**Evidence**
- `1658bf7` removed `index.html` and `mentor.html` and changed `server.mjs` so an empty path no longer maps to `index.html`. Old code: `name=...||'index.html'`, then `mentorMode&&name==='index.html'?'mentor.html'`. New code: `name=...||''` (`server.mjs:28`), and `''` is not in `assets`, so it returns 404.
- The commit's own test changed to expect 404 at root: `tests/mentor-ui.test.mjs:27` `for(const base of [paired,legacy])assert.equal((await fetch(base)).status,404);`
- The probe was moved to `/msa-brand.js` in `a927335` (`fix(launcher): probe Mentor ke /msa-brand.js dan hapus tes UI PWA usang`):
  - `local-service.mjs:73` `mentor:['/msa-brand.js',200,'paired-local-fictional-roster']`
  - `local-demo.mjs:156` `[mentor+'/msa-brand.js',200,'paired-local-fictional-roster']`
  - `tests/emulator/local-demo.test.mjs:25` asserts `GET /` = 404 and `GET /msa-brand.js` = 200.
- `tests/emulator/mentor-attendance-ui.mjs` no longer exists (deleted in `a927335`). Its replacement is `tests/emulator/msa-a2-3-ui.mjs`.
- Note: the file name in the grand plan (`mentor-attendance-ui.mjs`) is stale. The live file is `tests/emulator/mentor-attendance-72.mjs`, which goes to `/mentor-account.html`, not `/`.

**Root cause**: The PWA root was removed on purpose. The probe kept pointing at `/`.

**Smallest fix**: Already applied. Only remaining item: `tests/emulator/mentor-pairing-ui.mjs` also opens `/` and waits for `#pairing-root`. The `a927335` note says it is out of scope and not in stage3. Leave it, or remove it as a follow-up (not part of this item).

**Risk**: Low (auth/data/privacy: none). Root 404 is intended.

**Size**: S (verify only).

**Decision needed**: No.

**Tests**: `node --test tests/mentor-ui.test.mjs` (passed). Emulator run of `local-demo.test.mjs` only if the orchestrator wants the full check (not run here).

---

## Item 2 — ATT-2 "Belum diabsen"

**Evidence**
- Audit (`docs/status/2026-11-17-claude-m2-m3-audit.md:20`): "finalisasi **ditolak** selama masih ada siswa `unmarked`. Keputusan Q1 (otomatis Tidak Hadir dengan keterangan) mengubah aturan absensi dan kontrak data → paket Codex ATT-2".
- Backend rejects finalize with unmarked students: `backend/attendance.mjs:113`
  `if(!batch||!records.length||records.some(r=>r.status==='unmarked'))conflict('Tandai seluruh siswa secara eksplisit sebelum menyelesaikan absensi.');`
- Legacy prototype (`mentor-attendance.js:64`) does the same: `if(action==='finalize'&&(...||state.students.some(s=>s.status==='unmarked')))return;`
- Status label exists: `mentor-attendance.js:3` `unmarked:'Belum Diabsen'`.
- Product text, `MASTER_BRIEF.md:138-140` (legacy prototype section, marked `(prototipe legacy)`):
  - Line 138: initial status is **Belum Diabsen**.
  - Line 140: finalize requires confirmation; the dialog "menjelaskan perubahan menjadi **Tidak Hadir**"; empty session cannot finish.
  - Line 220 (checked item): "Roster tidak lengkap menyebut jumlah belum diabsen sebelum konfirmasi Tidak Hadir; Batal mempertahankan draf."
- `docs/ui-overhaul/PLAN-M2-M3-ATT.md:11` says the Q1 decision touches attendance data, and it must check whether the marker already exists before changing the contract.

**What ATT-2 asks for (as documented)**: On finalize, students still `unmarked` become `Tidak Hadir` with a note, after a confirmation that shows how many will change. Records must keep history and a change trail.

**Conflict / gap**
- The backend still rejects finalize. The MASTER_BRIEF text (line 140) describes the new behaviour, but it is in the legacy prototype section, and the audit says the rule change is still a decision (Q1).
- The "keterangan" (note) text and the confirmation wording are not defined anywhere in code or docs.
- Current code keeps `unmarked` records in the batch. It does not rewrite any historical record (good).

**Root cause**: Not a bug. Q1 is an open product decision that was never implemented.

**Smallest fix (once decided)**: In `backend/attendance.mjs` finalize branch, convert `unmarked` to `absent` with a marker field (for example `autoAbsent: true`) inside the new version of the batch, keep the previous version (history trail), and change the UI confirmation text in the Mentor page. This touches the data model, so it is Codex work (per AGENTS.md: backend/data is not display work).

**Risk**: High (data/Absensi). Rule: never delete or overwrite historical Absensi records; a correction must keep the previous version and trail.

**Size**: L (contract, export, history, UI).

**Decision needed**: **Decided 2026-11-22 (user, in chat):** finalize may proceed; unmarked students become `Tidak Hadir` as in MASTER_BRIEF line 140, and the change must keep history and trail. **Still open:** the exact "keterangan" (note) text and the confirmation wording; these are not defined yet and must be given before the UI text is written.

**Tests (when implemented)**: `tests/emulator/attendance.test.mjs` (API, history), `tests/msa-attendance*` unit tests, UI test with 72 fictional students (`tests/emulator/mentor-attendance-72.mjs`). Not run here.

---

## Item 3 — CSP `img-src data:` on Mentor pages

**Evidence**
- CSP for Mentor mode: `server.mjs:43`
  `default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; connect-src 'self' ${apiOrigin}; object-src 'none'; base-uri 'none'; frame-ancestors 'none'; form-action 'none'`
  No `img-src`, so `default-src 'self'` applies. `data:` images and masks are blocked.
- Blocked resource: `ui/msa-auth.css:61` `:root{--auth-i-info:url("data:image/svg+xml,...")}` used by `mask` at lines 66+ (feedback icons). `ui/msa-auth.css` is loaded by `mentor-account.html` (and portal pages, which use a different CSP path).
- Workaround already applied: `mentor-account.css:198-200` draws the icon with CSS only (`content:"i"` / `"!"`) for `#account-feedback` when the login panel is visible.
- Sonnet report `docs/status/2026-11-19-claude-sonnet-s4-sisa-p3c.md:10,27` confirms the cause and the workaround; it lists `img-src data:` as a long-term alternative (Codex, `server.mjs`).

**Root cause**: Mentor CSP forbids `data:` images; `msa-auth.css` mask icon uses a `data:` SVG.

**Remaining gap**: The CSS fix covers only the login-state feedback (`#account-feedback` while `#account-login` is visible). Other feedback states on `mentor-account.html` that match `.ui-auth-page #feedback:not(:empty)::before` or `#portal-feedback` would still show a missing icon if they render on that page. Not checked in a browser (no run allowed).

**Smallest fix options**
- A: Close as "avoided" (current state). No code change.
- B: Add `img-src 'self' data:` to `server.mjs:43`. This relaxes the Mentor CSP, which is a security-policy change; it also needs Codex (server) ownership.

**Risk**: Security (CSP loosening) for option B. Option A has only a cosmetic risk.

**Size**: S (close) or S (option B, one line in server.mjs).

**Decision needed**: Only if you want option B. Recommendation: close as "avoided" and keep the CSP strict.

**Tests**: For option B: `tests/mentor-ui.test.mjs` CSP check (if any) plus a manual check of the feedback icon. Option A: none.

---

## Item 4 — `local-msa-setup` tokens/components

**Evidence**
- Setup page: `local-account-setup.html` links only `<link rel="stylesheet" href="/msa-shell.css">`. It does not link `ui/msa-tokens.css` or `ui/msa-components.css`.
- Served by: `local-msa-setup.mjs:66-73` handles only `/local-account-setup.html`, `/local-account-setup.js` and `/api/local-account-setup`. Other GET paths return `false`, so `admin-server.mjs` serves them.
- `admin-server.mjs:32` `assets.set('/msa-shell.css','msa-shell.css')` and `admin-server.mjs:36` maps `/ui/msa-tokens.css`, `/ui/msa-components.css` (both served by the static map). So the files are reachable but not linked from the setup page.
- Token injection only applies to portal pages: `admin-server.mjs:96` adds `<link rel="stylesheet" href="/msa-shell.css">` for portal HTML only (and that link is not tokens either).
- `msa-shell.css` uses variables defined only in `ui/msa-tokens.css` (checked with grep):
  - `--accent-3`, `--primary`, `--space-1`, `--radius-lg`, `--shadow-card`, `--nav-height`, `--control-border`: defined in `ui/msa-tokens.css`, not in `msa-shell.css`.
  - `--msa-ink`, `--msa-canvas`: defined in `msa-shell.css`.
- Result: on the setup page, the `--accent-3`/`--primary`/spacing tokens are undefined, so the page falls back to browser defaults.

**Root cause**: The setup page does not load the token and component stylesheets that `msa-shell.css` depends on.

**Smallest fix**: Add two lines to `local-account-setup.html` `<head>`:
```html
<link rel="stylesheet" href="/ui/msa-tokens.css">
<link rel="stylesheet" href="/ui/msa-components.css">
```
No server change. Both files are already in the `admin-server.mjs:36` static map, and the CSP for these responses (`admin-server` non-portal) allows `'self'` styles.

**Risk**: Low. Display only. No auth, data or privacy change. Do not change `id`/`data-*` attributes.

**Size**: S (HTML only).

**Decision needed**: No.

**Tests**: `node --test tests/local-msa-setup.test.mjs` (passed, 3/3, before any change). Add a browser check at 360 px for the setup page (not run here).

---

## Proposed grouping into worker batches (disjoint file sets)

- **Batch A (Sonnet medium, UI, Claude):** Item 4 only: `local-account-setup.html`. Optional: close item 1 and 3 in the status doc (no code). Files: `local-account-setup.html`, status doc. Tests: `node --test tests/local-msa-setup.test.mjs`, `npm.cmd run check`.
- **Batch B (Codex, backend, after user decision):** Item 2 (ATT-2) only: `backend/attendance.mjs`, `mentor-attendance.js` (text), tests under `tests/emulator/attendance.test.mjs`. Do not start before the user answers the Q1 question. Item 3 (option B) only if chosen, `server.mjs:43`.

Items 1 and 3 need no code now.

## Kontrak yang berubah

None. This scan changes no contract. Item 4 changes only a page's stylesheet links; item 2 would change the attendance data contract (not started).

## Kebutuhan integrasi

- Item 4 (if approved): no `sw.js` cache bump needed for `local-account-setup.html` (not checked; verify whether `sw.js` precache lists it). No new module in `server.mjs`.
- Item 2 (if approved): data contract, export and history change, so the integrator must update `PROJECT_STATUS.md` after the Codex work.

## Serah terima

- Scan only. Nothing was edited except this report. No commit, stage or delegation.
- Local changes of other tasks (`.agents/hooks/collab-guard.mjs`, `.claude/settings.json`) were not touched.
- Not verified here: browser rendering of item 3 (other feedback states) and item 4 (setup page at 360 px). Emulator and stage3 tests were not run.
- Open question for the user: ATT-2 Q1 (unmarked becomes `Tidak Hadir` at finalize, and the note text).
