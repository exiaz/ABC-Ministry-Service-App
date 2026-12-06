# 2H-b: per-service planning workbook export

Date: 6 December 2026 · Orchestrator: Claude Opus · Workers: Claude `worker` subagent (Sonnet), 2H-b-1 and 2H-b-2 · Branch: `development`.

Spec: `docs/msa-plan/SPEC-2H-b-workbook.md` (user decision 6 Dec: workbook per service).

## Changes
- 2H-b-1 (commit `602a818`): `planningWorkbook(data)` in `backend/msa-sheet-templates.mjs` fills the planning template (RINGKASAN, RUNDOWN, KELOMPOK, TIM, KEBUTUHAN, REKAP), keeps formulas/validations, clears preset rows without MSA data; `rundown.workbook()`; route `GET …/events/:eventId/rundown/workbook`; `tests/msa-event-workbook.test.mjs`.
- 2H-b-2:
  - `msa-rundown.js` (Master): button "Unduh workbook (XLSX)" + note "Kontak mitra tidak ikut diekspor."; disabled with a hint while there are unsaved edits (export uses the stored draft).
  - `msa-rundown-field.js` (Field): same button; requests `?source=published`.
  - `ui/msa-rundown.css`, `ui/msa-rundown-field.css`: small blocks.
  - `backend/msa-auth.mjs`: **bug fix** — `workbook` was missing from the `api.rundown` method list, so the real route answered 500 (`api.workbook is not a function`). Unit tests call `createMsaRundown` directly and did not see the wrapper; the emulator run caught it.
  - Orchestrator: `source=published` option (route accepts only this one parameter for `workbook`; anything else 400) so an editor on the Field page exports the published version, not the draft. Unit + emulator assertions added.
  - `tests/emulator/msa-workbook.test.mjs`, `tests/emulator/msa-workbook-ui.mjs`, `--workbook` in `tests/stage3.mjs`.

## Kontrak yang berubah
- New: `GET /api/stage9a/organizations/:org/events/:eventId/rundown/workbook[?source=published]` → `perencanaan-<eventId>.xlsx`.
- `rundown.workbook(actor,org,eventId,{published})`.

## Validation
- `npm.cmd test`: 439/439.
- `node tests/stage3.mjs --workbook`: PASS (HTTP 1/1, Chrome 1/1).
- `node tests/stage3.mjs --rundown`: PASS (route change regression).

## Not covered
- 503 and download error states in the browser; opening the file in Excel / Google Sheets by hand (formulas recalc, dropdowns) — manual check by the user.
- Preparation block: the template computes it from agenda `Persiapan Tim`, MSA from `prepUntilItemId` (spec shortcut).

## Serah terima
- 2H-b complete in `test-*` behind AUTHZ + M3. Production: NO-GO.
- `PROJECT_STATUS.md` / grand plan queue update only on user request.
