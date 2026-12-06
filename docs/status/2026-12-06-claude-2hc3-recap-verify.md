# 2H-c-3: end-to-end verification of the history recap

Date: 6 December 2026 · Orchestrator: Claude Opus · Worker: Claude `worker` subagent (Sonnet) · Branch: `development`.

## Changes
- `tests/emulator/msa-recap.test.mjs` (new): real server + Firestore emulator. Fixture: 2 imported events through the real `/imports/commit`, 2 live events seeded directly (one with partner + contact, one with `childrenServed` null). Checks: staff reader gets 4 rows, `imported`, totals blank ≠ zero (`{sum:35,recorded:2,blank:2}`), contact present; custom role with `events:read` only gets no contact; `year`/`programId` filters; 400 on bad filter, 405 on POST; export 200 + xlsx type + `rekap-riwayat.xlsx`, header = `historyHeaders`, column H blank, contact string absent; program PIC sees own program only and no contact; org-viewer and other org 403; profile module `/msa-recap.html` for reader and PIC, not for org-viewer; `ABC_MSA_AUTHZ_M3=0` → 503.
- `tests/emulator/msa-recap-ui.mjs` (new): real portal Chrome at 360/768/1365 px: navigation via `#msa-navigation`, totals text, "Hasil impor", "—", filter reload, XLSX download, contact column only for `partner-contact:read`, no overflow, no pageerror, denied view for org-viewer.
- `tests/stage3.mjs`: `--recap` flag (same places as `--imports`).

No production code changed; no bug found.

## Validation (orchestrator re-run)
- `node tests/stage3.mjs --recap`: PASS (check, unit 429/429, emulator HTTP 1/1, Chrome 1/1).

## Not covered
- Live events seeded directly (partner contact validation of the save API not exercised here; covered by 2B tests).
- Non-`test-` namespace and other flag combinations on the real server (unit tests cover the namespace gate).
- Real workbook files, physical phones, Safari/iOS, screen readers.

## Serah terima
- 2H-c (2H-c-1..3) complete in `test-*` behind `ABC_MSA_AUTHZ=1`, `ABC_MSA_AUTHZ_M3=1`, `ABC_MSA_STAGE9A=1`. Production: NO-GO.
- Integrator: `PROJECT_STATUS.md` / grand plan queue update only on user request. Next queue item per grand plan §6 / KEPUTUSAN C3: 2H-b (multi-tab XLSX export).

## Follow-up: recap access for importers (user decision, 6 December 2026)
- User: "Ya, beri akses" — `org-manager` may open the recap.
- `backend/msa-recap.mjs`: when the event read scope denies (403), an actor holding `history:import` at organization scope reads the whole organization (re-checks `actor.check()`). Contacts still follow `partner-contact:read`; XLSX never has contacts. `org-manager` did not get `events:read`, so the events module is unchanged.
- `backend/msa-access.mjs`: module `/msa-recap.html` also for `history:import`.
- Tests: new unit test (org-manager reads the same rows as a staff reader, export without contact); emulator test asserts manager 200 on `/recap` and `/recap/export` and the portal module.
- Validation: `npm.cmd test` 430/430; `node tests/stage3.mjs --recap` PASS.
