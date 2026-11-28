# 2F-5: rundown verification (emulator HTTP + Chrome UI), brief for Codex Sol

You are a delegated write worker. You have no shell: write the files only. The orchestrator (Claude Opus) runs the tests, reviews the diff and commits. Do not commit. Read `AGENTS.md` first and follow it. Use only fictional data (`test-*` namespace, invented names). Never use real names.

## Context

Package 2F (rundown) of `docs/msa-plan/SPEC-2F-rundown.md` is implemented:
- Backend: `backend/msa-rundown.mjs` (`createMsaRundown`, `computeRundown`, `fieldView`), routes `rundownRoute` and `rundownTemplatesRoute` in `backend/msa-route.mjs`, wiring in `backend/msa-auth.mjs`, permissions `rundown:read|edit|publish` in `backend/msa-authz.mjs`. Unit tests: `tests/msa-rundown.test.mjs` (read it for request bodies and expected responses).
- UI: `msa-rundown.html/js` (Master), `msa-rundown-field.html/js` (Field and share), card `rundownCard` in `msa-events.js`. Sub-page rule in `msa-session.js` (`subPages`).

## Time limit (important)

The run stops after 900 seconds. A previous run spent all its time reading and wrote nothing. Read ONLY: `tests/emulator/msa-stories.test.mjs`, `tests/emulator/msa-authz-fixture.mjs`, `tests/emulator/msa-stories-ui.mjs`, `tests/msa-rundown.test.mjs`, and the ids in `msa-rundown.js` / `msa-rundown-field.js` (search, do not read in full). Do not read other fixtures or tests. Write `tests/emulator/msa-rundown.test.mjs` first (within about 6 minutes), then `tests/stage3.mjs`, then the UI test, then the status file. A smaller complete file is better than nothing.

## Task

Write the real-server evidence for SPEC-2F §8, like the 2B stories package did.

Write ONLY these files:
1. New `tests/emulator/msa-rundown.test.mjs`: HTTP tests against the Firestore emulator. Copy the setup pattern of `tests/emulator/msa-stories.test.mjs` (`authzFixture`, `coreOrgA`, `coreOrgB`, `f.account`, `f.putGrant`, `f.signIn`, `f.request`). Create the events the same way the stories/events emulator tests do. Cover SPEC-2F §8 items 1–11:
   - §4.7 fixture numbers over HTTP (90 minutes, end 12.30, Ice Breaker 11.00–11.10; skip PAW → 80 minutes, 12.20; departure 10.45 → warning "Persiapan selesai 11.15").
   - Reorder + save + reload; stale `expectedRevision` → 409 and the draft unchanged; `approvedBy` is the server actor.
   - Publish allowed for supervisor and org-manager; event PIC and staff get 403; checks and pending approvals do not block.
   - Draft isolation: the Field endpoint shows only the published version; a later draft change is not visible until the next publish.
   - Restore makes a new draft revision; versions and audit stay.
   - Copy from a previous service resets approvals and evaluation; `keepPeople:false` clears people; an event of another organization is refused.
   - Template save keeps only the allowed fields; later edits do not cross between template and rundown.
   - No 2F response contains partner contacts or student data; after the whole flow, the attendance, Mentor and student collections the other emulator tests check are unchanged (count documents before and after).
   - Flags off (`ABC_MSA_AUTHZ`, `ABC_MSA_AUTHZ_M3`) → 503; restore the env in `t.after`.
2. New `tests/emulator/msa-rundown-ui.mjs`: Chrome test with the same launcher and Playwright pattern as `tests/emulator/msa-stories-ui.mjs`. Cover §8 item 12 and the main flow:
   - Open the event detail, follow the card to `/msa-rundown.html?org=…&event=…`, "Mulai kosong", add items, save, publish with a reason.
   - Open `/msa-rundown-field.html?org=…&event=…`: the published items show; the share buttons (`[data-share]`) are disabled until the confirmation checkbox is ticked, then enabled (except "Bagikan gambar" where `navigator.canShare` is false).
   - At 360 px and 1365 px wide: `document.documentElement.scrollWidth <= innerWidth` on Master and Field.
   - A draft change after publish does not appear on the Field page.
   - Save screenshots the way `msa-stories-ui.mjs` does.
   Read `msa-rundown.js` and `msa-rundown-field.js` for the real ids (`#rundown-root`, `#rdn-*`, `[data-act]`, `[data-share]`, `#event-rundown`).
3. `tests/stage3.mjs`: add the flag `--rundown` in the same way as `--stories`: `rundownOnly`, the allowed-argument list on line 46, the `full` condition on line 69, the integration filter (`msa-rundown.test.mjs`), the browser list (`msa-rundown-ui.mjs`), and the labels "2F susunan acara" in the run/PASS strings. Change nothing else in this file.
4. New status `docs/status/2026-11-28-codex-sol-2f-5.md` from `docs/status/_TEMPLATE.md`, in Indonesian, with sections "Kontrak yang berubah", "Kebutuhan integrasi", "Serah terima". State clearly that you could not run the tests (no shell).

Rules:
- Do not change any app or backend file. If a test shows an app bug, do not fix it: write the test that shows the expected behaviour and describe the bug in the status file.
- Do not weaken assertions or add long timeouts. Use the waits the existing UI tests use.
- Do not touch `.agents/*`, `tests/collab-hooks.test.mjs`, or other status files.

Final report (≤300 words): files written, what each test covers, assumptions you could not verify without running the tests.
