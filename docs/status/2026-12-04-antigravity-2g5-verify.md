# 2G-5: end-to-end verification of history import (Antigravity)

Date: 4 December 2026 · Scope: emulator HTTP + real portal Chrome verification (`--imports` in `tests/stage3.mjs`) and static asset allowlist fix in `admin-server.mjs`.

## Changes

- `admin-server.mjs`: added `msa-import.html`, `msa-import.js`, and `ui/msa-import.css` to the static asset allowlist (first `stage3 --imports` run caught the missing 404 on the real server).
- `tests/emulator/msa-imports.test.mjs`: real-server HTTP test against Firestore emulator (preview, contact separation, matrix refusal, idempotent commit, 409 replay mismatch, rollback keeping edited events, `history:import` role/org gates, portal module link, 503 flags-off gate).
- `tests/emulator/msa-import-ui.mjs`: Chrome e2e against the real portal server + Firestore emulator at 360, 768, and 1365 px (navigation via `#msa-navigation`, XLSX upload, matrix refusal, mapping, confirmation, commit, Firestore check without contact leak, rollback, and 403 denied view for `org-viewer`).
- `tests/stage3.mjs`: added `--imports` flag.

## Tests (4 December)

- `node tests/stage3.mjs --imports`: PASS
  - `tests/check.mjs`: 294 JS/MJS files PASS
  - Unit suite (`tests/*.test.mjs`): 422/422 PASS
  - `tests/emulator/msa-imports.test.mjs`: 1/1 PASS
  - `tests/emulator/msa-import-ui.mjs`: 1/1 PASS

## Kontrak yang berubah

- None beyond 2G-3/2G-4.

## Kebutuhan integrasi

- Ready to commit 2G-5, update `PROJECT_STATUS.md` / grand plan if requested, and proceed to 2H-c (history recap view).
- Still untested: real Google Sheets / workbook files, physical mobile devices, Safari/iOS, screen readers.

## Serah terima

- 2G-1..2G-5 complete (in `test-*` namespace behind `ABC_MSA_AUTHZ=1` and `ABC_MSA_AUTHZ_M3=1`). Production: NO-GO.
