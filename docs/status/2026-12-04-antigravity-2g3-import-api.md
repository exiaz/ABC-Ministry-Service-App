# 2G-3: history import API, idempotency, audit and rollback (Antigravity)

Date: 4 December 2026 · Scope: backend, authz catalog, HTTP route, and unit/router tests only (namespace `test-*` + flags `ABC_MSA_AUTHZ=1` and `ABC_MSA_AUTHZ_M3=1`). Specification: [SPEC-2G-impor.md](../msa-plan/SPEC-2G-impor.md).

## Changes

- `backend/msa-imports.mjs`: `createMsaImports` (`preview`, `commit`, `rollback`, `list`).
  - Re-parses the uploaded XLSX on every `preview` and `commit` (never trusts client rows).
  - `commit`: idempotent via `requestId` + fingerprint (`org`, file hash, `fileName`, options), writes `msaImportBatches` and chunks event creation (`100` docs/tx) into `msaServiceEvents` with `msaEventAudit` + `msaImportAudit`.
  - Imported event fields: `startTime: null` when absent, `picMembershipId: null`, `venue` from `location` -> `partner_name` -> `service_name`, `partner_contact` never stored.
  - `rollback`: removes only unchanged imported events (`revision === 1 && status === 'draft'`); edited events are kept and listed in `kept`.
- `xlsx-reader.js` and `backend/msa-import-parser.mjs`: added `allowFormulas` option (used by `msa-imports.mjs` so `riwayat-v2` workbooks with cached formula values can be read without evaluating formulas) and aligned parser text limits/single-line rules with `eventInput`/`extraInput`.
- `backend/msa-events.mjs`: `picName` returns `null` when `picMembershipId` is `null` instead of querying `.doc(null)`.
- `backend/msa-authz.mjs` and `backend/msa-access.mjs`: added `history:import` (`organization` scope) to `permissionCatalog`, `org-manager`, and `platform-superadmin` (kept separate from `events:*` so `supervisor` does not inherit it).
- `backend/msa-auth.mjs` and `backend/msa-route.mjs`: wired `api.imports` and `importsRoute` (`/api/stage9a/organizations/:org/imports`, `/preview`, `/commit`, `/:batchId/rollback`) with 7.5 MB JSON body limit for base64 XLSX uploads.
- Tests: `tests/msa-imports.test.mjs` (4 tests) and `tests/msa-import-parser.test.mjs` (cached formula assertions).

## Tests (4 December)

- `node --test tests/msa-imports.test.mjs`: 4/4 PASS.
- `node --test tests/msa-import-parser.test.mjs`: 7/7 PASS.
- Full `npm.cmd run check` and `npm.cmd test`: see chat report.

## Kontrak yang berubah

- New permission `history:import` (instead of `events:import` in the initial draft of `SPEC-2G-impor.md` §5, so `supervisor` does not auto-inherit it).
- New routes under `/api/stage9a/organizations/:org/imports` (local + `test-*` + AUTHZ+M3 only).
- `picName(tx, root, null)` now returns `null`.

## Kebutuhan integrasi

- 2G-4 (UI wizard, screen H of M5) can call `GET .../imports`, `POST .../imports/preview`, `POST .../imports/commit`, and `POST .../imports/:batchId/rollback`.
- Not yet tested against live Firebase emulator (`tests/emulator/`) or real workbook files.

## Serah terima

- Next: 2G-4 (UI wizard) after user approval.
