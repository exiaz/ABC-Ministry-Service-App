# 2H-c-1: history recap API (backend)

Date: 6 December 2026 · Orchestrator: Claude Opus · Worker: Claude `worker` subagent (Sonnet) · Branch: `development` · Not committed.

Spec: `docs/msa-plan/SPEC-2H-c-rekap.md` (still untracked; add it with this package).

## Changes
- `backend/msa-recap.mjs` (new): `createMsaRecap` → `list`, `exportXlsx`, `enabled`. Reads `msaServiceEvents` up to 5000 (409 above), live and imported rows. Filters `year`, `programId`, `period`, `partner`, `organization`. Totals keep blank ≠ zero (`sum/recorded/blank`). `partnerContact` only in JSON and only with `partner-contact:read` at organization scope (a program PIC never gets contacts). XLSX: one tab `Riwayat`, columns A:W = `historyHeaders`, column H always blank, text cells guarded against formula injection.
- `backend/msa-events.mjs`: new method `readableRows(tx,actor,org,rows)` (same read scope as `list`; `list` unchanged).
- `backend/msa-auth.mjs`: lazy `api.recap` when `api.events` and `api.imports` exist.
- `backend/msa-route.mjs`: `recapRoute` → `GET /api/stage9a/organizations/:org/recap` and `/recap/export` (`rekap-riwayat.xlsx`).
- `tests/msa-recap.test.mjs` (new): 7 tests.

## Kontrak yang berubah
- New endpoints above (GET only; other methods 405; unknown or repeated query keys 400).
- Response: `{rows, totals:{services, children:{sum,recorded,blank}, adults:{…}}, filters:{years, programs, periods, partners, organizations}, contactsIncluded}`.

## Validation
- `node --test tests/msa-recap.test.mjs tests/msa-events.test.mjs tests/msa-imports.test.mjs`: 16/16 pass.
- `npm.cmd run check`: 296 files pass.
- `npm.cmd test`: 429/429 pass.
- Not run: emulator HTTP / Chrome (that is 2H-c-3).

## Open issues
- Role `org-manager` holds `history:import` but not `events:read`, so an importer alone cannot open the recap (needs `staff`, `supervisor`, or another role with `events:read`). Decision for the user; not changed.
- `contactView` from `msa-partners.mjs` is not exported; its key list is copied in `msa-recap.mjs` (can drift).
- XLSX numeric cells (anak, dewasa, jumlah tim) are only checked through `Number()`; the reader returns strings.

## Kebutuhan integrasi / Serah terima
- Next: 2H-c-2 UI (`msa-recap.html/js`, `ui/msa-recap.css`, `msa-access.mjs` and `admin-server.mjs` wiring, browser test), then 2H-c-3 emulator verification.
