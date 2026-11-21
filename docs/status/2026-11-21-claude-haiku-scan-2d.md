# Scan 2D: mutasi Mentor and PIC program (read-only)

Agent: Claude Haiku 5.5 scan worker · Branch: development · HEAD basis: 95c6f7b · Date: 2026-11-21
Scope: read-only. Only this report was written. Not run: emulator, browser, stage3, npm test. Fast unit tests only.

## Verified facts (commits)

- `309262a` (2D, 17 Nov): Mentor mutation through original `assignments.js` functions inside a transaction; PIC program package `program-pic` (`programs:read` + `events:read|create|edit`, max 365 days). Codex report marks PARTIAL.
- `872f5b0` (2E, 18 Nov): HTTP access for program PIC to events. Closes the 2D "Belum" blocker in code. Gated by `ABC_MSA_AUTHZ=1`, `ABC_MSA_AUTHZ_M3=1` and `root.id` starting with `test-` (`programAuthz()` in `backend/msa-events.mjs`).
- `ee3e882` (2C, 21 Nov): per-group `canChange` in `mentors()`; Mentor tab no longer hard-codes true.
- `95c6f7b` (21 Nov): Kelompok to program link (`POST .../assignments/groups/{groupId}/program`, append-only `msaGroupProgramLinks`). Program supervisors now see and change mapped groups only.

## Item 1: Can a PIC program create and edit events over HTTP?

**Answer: yes, in code, but only under the test gate. Blocker from 2D is resolved by `872f5b0`.**

- Route: `backend/msa-route.mjs` to `msa-events.mjs`. `access(tx,actor,org,action,ctx)` runs the unchanged organisation path first; on 403 it falls back to `programAccess` only if `programAuthz()` is true (`msa-events.mjs`, `access` and `programAccess`).
- `programAccess` loads the authoritative `programId` from the stored event row (§12.4), or uses `fields.programId` for create. It evaluates `event` resource with `viaProgramPic`, which accepts a grant only when the reason starts with `Penugasan: ` and the assignment type is `program-pic`.
- `save` checks `events:create` or `events:edit` with `ctx`, re-checks the old program and the new program when moved (`moved`), and re-checks at the end before write. Publish and cancel stay denied (`events:publish` path unchanged; `events:pic` is filtered out).
- Authz match: `backend/msa-authz.mjs:128` maps a `program-pic` assignment onto an event whose `programId` matches.
- Access profile: `backend/msa-access.mjs` shows `events` module only for an active program PIC (`programPic` flag, M3 on).
- Tests: `tests/msa-authz-store.test.mjs` (2E cases, 22 pass in worker report), `tests/msa-events.test.mjs`, `tests/emulator/msa-program-pic.test.mjs` (4 HTTP cases: create/edit own program, deny publish/cancel/assign, expiry/revocation, no assignment, M3 off).
- Unit run in this scan: `node --test tests/msa-assignments.test.mjs tests/msa-events.test.mjs tests/msa-authz-store.test.mjs` → 36/36 pass.
- Emulator `msa-program-pic.test.mjs` was **not run** in this scan (no emulator per scope). Status of its last run: unverified here.

**Gap:** no production path. The `test-` prefix gate and flags mean PIC program access over HTTP is test-only. Per the 2D report, production stays NO-GO. Decision needed (user): when, if ever, to lift the `test-` gate. This is an authz change; keep it out of scope until approved.

**Gap (minor):** calendar and scheduling (`msa-calendar.mjs`, `msa-scheduling.mjs`) still call `access` without `ctx`, so a PIC program cannot use dashboard/agenda. This is intended by the 2E brief ("dashboard dan agenda … belum didukung"). Not a 2D gap.

**Gap (minor, unchecked):** in `save`, the receipt replay branch (`oldReceipt`) re-checks `action` with `ctx` but does not re-run `moved(old)`. Probably harmless because the replay returns the stored result, but it is not covered by a test I read. Worth one line in the emulator test if the orchestrator runs it.

## Item 2: Is the PIC program dialog in `msa-assignments.js` complete?

**Answer: yes for create, end and swap; list present. No separate "program-pic" dialog code path is needed.**

- Tab Program (`msa-assignments.js:115-133`): list per program, button "Tugaskan PIC Program" (`add-program-pic`), per-program "Tugaskan PIC" or "Ganti PIC" (`swap-pic`, `:411-415`), reassign after stale (`reassign-program`, `:410`).
- Create: `assignDialog({type:'program-pic', resourceType:'program', ...})` (`:409`, uses the generic dialog at `:284+`). Candidate search, preview from server (`impact`, `maxValidUntil`), reason required. Impact text is server-side (`backend/msa-assignments.mjs:87`).
- End: `endDialog` (`:335-338`) via `data-end` (`:394-395`) works for program assignments (`reloadProgram`).
- Swap: ends the old PIC after the new one is created; on failure shows "PIC baru ditugaskan, tetapi PIC lama belum diakhiri" (`:414`). Partial failure is reported honestly, but the user must act on it.
- Indonesian errors: errors come from the server via `errText(res)`. Server text in `msa-assignments.mjs` is Indonesian (e.g. line 83 "Batas akhir jenis penugasan belum ditetapkan…").
- Mentor-tab dialog (`programDialog`, `:189-201`) is the Kelompok to program link from `95c6f7b`, not the PIC dialog.

**Gaps (small, UI only):**
- The 2D integration report (`2026-11-17-claude-2d-integrasi.md`, "Belum") says "dialog PIC program menunggu paket UI". This is stale: the dialog exists since 2C. The doc needs an update, not code.
- No browser test for program-pic dialog was run in this scan. `tests/msa-assignments-browser.mjs` was touched in `95c6f7b`; check whether it covers `add-program-pic`/`swap-pic` before claiming UI coverage.

## Item 3: Other "Belum" items in the 2D/2E reports

| Item | Source | Status now |
|---|---|---|
| PIC program event HTTP create/edit | 2D integrasi "Belum" bullet 1; Codex 2D blocker B | **Closed in code** by `872f5b0`, test gate only (item 1) |
| Mentor tab read-only, PIC dialog waits for UI | 2D integrasi "Belum" bullet 2 | **Stale.** Mentor tab changes work (`309262a`, `ee3e882`, `95c6f7b`); PIC dialog exists (item 2) |
| `msa-portal-browser` overflow on Pengguna page | 2D integrasi "Belum" bullet 3 | Not in 2D scope; caused by other session's `msa-shell.css`. Still open as a separate item (not checked here) |
| Program-only supervisors denied in Mentor tab | `ee3e882` message | **Closed** by `95c6f7b` (link per group) |
| Dashboard / agenda / recurring schedule for PIC | 2E report, "Belum didukung" | Still open, out of 2D brief. Needs a decision before 2B/2D-next |
| `npm test` full run, emulator `--program-pic` | 2E report "Belum dijalankan" | Still open (verification) |

## Item 4: Overlap with 2B (Event diperluas, SPEC-fase2 §3 and §5)

2B adds fields to `msaServiceEvents` (partner, story IDs, theme, target, evaluation etc.) and a stories catalogue (`msa-stories.html`, new). Likely file touch set:

- `backend/msa-events.mjs` (`eventInput`, `view`, `save`): **also touched by 2E `872f5b0`**. High overlap risk.
- `backend/msa-calendar.mjs`, `backend/msa-calendar-export.mjs` (new fields in calendar view).
- `msa-events.js`, `msa-events.html` (form sections).
- `tests/msa-events.test.mjs`, `tests/fixtures/msa-events.mjs`, `tests/emulator/msa-stage9a*.mjs`.
- New: `backend/msa-stories.mjs`, `msa-stories.js/html` (not present yet).

So any 2D follow-up that edits `backend/msa-events.mjs` collides with 2B. Keep 2D follow-up off that file.

## Proposed split (max two batches, disjoint)

**Batch A (docs, no code):** `docs/status/2026-11-17-claude-2d-integrasi.md` (correct stale "Belum"), `PROJECT_STATUS.md` line only via integrator. Files: docs only. Tests: none.

**Batch B (verification, no edits):** run emulator `--program-pic`, `--assignments`, Stage 8/9 with flags off and `ABC_MSA_AUTHZ=1 ABC_MSA_AUTHZ_M3=1`. Files: none. Needs the emulator (orchestrator). Output: status file.

Code work for 2D is not needed unless the user decides to lift the `test-` gate (authz change, separate package, not in this split). If the replay-branch gap above is confirmed, that is a one-line fix in `backend/msa-events.mjs`; **do not run it in parallel with 2B**.

## Kontrak yang berubah

None (scan only).

## Kebutuhan integrasi

- Orchestrator decision: lift `test-` gate for PIC program HTTP access, or keep it test-only until production authz is approved.
- Orchestrator decision: whether PIC program needs dashboard/agenda before 2B. Current answer in code: no.
- Batch B needs the emulator to confirm `msa-program-pic.test.mjs` passes. Not verified here.
- Sequence 2B after the 2D follow-up if the replay-branch fix is taken, because both touch `backend/msa-events.mjs`.

## Serah terima

- Report only. No file changed except this report. No stage, commit, push or delegation.
- Local changes of other tasks untouched: `.agents/hooks/collab-guard.mjs`, `.claude/settings.json`.
- Fast unit tests run: 36/36 pass (`msa-assignments`, `msa-events`, `msa-authz-store`).
- Not run: emulator, browser, stage3, full `npm test`.

## Summary

1. Item 1: PIC program can create/edit events over HTTP in code (`872f5b0`), but only under flags plus `test-` namespace. The 2D blocker is closed in test scope.
2. Item 2: PIC program dialog (create, end, swap) and list are present in `msa-assignments.js`; the 2D "Belum" note is stale.
3. Open: production gate decision, dashboard/agenda for PIC, emulator verification of `--program-pic`, and docs refresh.
4. 2B overlaps 2D on `backend/msa-events.mjs`; keep the 2D follow-up off that file.
