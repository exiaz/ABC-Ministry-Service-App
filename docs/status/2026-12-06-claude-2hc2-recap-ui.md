# 2H-c-2: history recap UI

Date: 6 December 2026 · Orchestrator: Claude Opus · Worker: Claude `worker` subagent (Sonnet) · Branch: `development`.

## Changes
- `msa-recap.html`, `msa-recap.js`, `ui/msa-recap.css` (new): page "Rekap riwayat". Filters Tahun/Program (incl. "Tanpa program")/Periode/Mitra/Organisasi reload from the API. Totals show blank ≠ zero ("Anak: 412 (dari 6 pelayanan yang tercatat; 2 belum diisi)"). Blank counts show "—" with a screen-reader label. Badges "Hasil impor" and "Dibatalkan" (icon + text). Below 1024 px: cards grouped by year with a "Detail" disclosure; from 1024 px: 17-column table in its own scroll wrapper, plus "Kontak mitra" only when `contactsIncluded`. "Ekspor XLSX" with the note "Kontak mitra tidak ikut diekspor." States: loading, empty, filtered-empty, error + retry, 403.
- `admin-server.mjs`: static assets registered.
- `backend/msa-access.mjs`: nav module `/msa-recap.html` ("Rekap riwayat") when events are on, M3 is on, and the actor has `events:read` or is a program PIC.
- `tests/msa-recap-browser.mjs` (new): Playwright smoke with stubbed API.

## Kontrak yang berubah
- Profile modules: new `/msa-recap.html`. `tests/msa-authz-store.test.mjs` line 421: `['/msa-events.html']` → `['/msa-events.html','/msa-recap.html']` (program PIC profile).

## Validation
- `node tests/msa-recap-browser.mjs`: OK (totals text, blank "—", badges, filter query strings, export URL + filename, contact column toggle, empty/403 states, no pageerror, no overflow and no control <48 px at 360/768/1365 px).
- `npm.cmd run check`: 298 files pass. `npm.cmd test`: 429/429 pass.
- Not run: emulator HTTP / Chrome against the real backend (2H-c-3).

## Open issues
- Same as 2H-c-1: `org-manager` alone has no `events:read`, so no recap link for a pure importer.

## Serah terima
- Next: 2H-c-3 (`tests/emulator/msa-recap.test.mjs`, `tests/emulator/msa-recap-ui.mjs`, `--recap` in `tests/stage3.mjs`).
