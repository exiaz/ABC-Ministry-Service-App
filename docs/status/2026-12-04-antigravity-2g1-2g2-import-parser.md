# 2G-1 and 2G-2: XLSX tab reader and history import parser (Antigravity)

Date: 4 December 2026 · Scope: backend and tests only, no route, no Firestore write, no UI. Specification: [SPEC-2G-impor.md](../msa-plan/SPEC-2G-impor.md).

## Changes

- 2G-1 (`bbf870c`): `xlsx-reader.js` option `allSheets` (tab list, hidden flag; 5 MB, 40 tabs, 2000 rows; the whole file is rejected, never truncated). Single-sheet student import unchanged. Test: `tests/xlsx-reader-sheets.test.mjs`.
- 2G-2: `backend/msa-import-parser.mjs` (pure functions) and `tests/msa-import-parser.test.mjs`.
  - Tab kinds: `riwayat` (exact 23-column `riwayat-v2` header), `matrix` (refused: attendance), `unknown` (refused, including legacy v1 Natal tabs). Hidden tabs are skipped unless named in `includeHidden`.
  - Row status: `baru`, `perlu-ditinjau` (missing date, period mismatch, Natal month outside Dec/Jan), `duplikat` (date + place; in tab, across tabs, against `existingKeys`), `galat` (invalid date, time, count, URL, id, text too long, missing name).
  - `partner_contact` is returned as separate `contact`, never in `event`, errors or the CSV report. The CSV report has only tab, row, column and code, and neutralises leading `= + - @`.
  - Period derived with schema-sheets-v1 rules (Natal season, school year, calendar year); a period given in the file is kept and flagged if it differs.

## Tests (run by the author, 4 December)

- `node --test tests/msa-import-parser.test.mjs`: 7/7 PASS. `tests/xlsx-reader-sheets.test.mjs`: 3/3 PASS.
- Full `npm.cmd run check` and `npm.cmd test`: see the integration result in the chat report.

## Kontrak yang berubah

- `readWorkbook` has new options (`allSheets`, `maxRows`, `maxSheets`, `maxBytes`); defaults keep the old behaviour.

## Kebutuhan integrasi

- 2G-3 maps `organization_name`/`program_name` per tab to ids, and must supply `existingKeys` from stored events.
- Gap for 2G-3: the event model (`eventInput`) requires `startTime`, `venue` and `picMembershipId`. History rows may have no time, location or linked PIC. 2G-3 needs a decision (import-specific relaxed fields, e.g. `time` null, venue from partner, PIC as historical text) before commit.
- Legacy v1 Natal tabs are not parsed (user decision: `riwayat-v2` only).

## Serah terima

- Next: 2G-3 after the decision on the gap above. Not tested: real workbook files, formulas in source (rejected by the reader), very large files.
