# Package 2C: catalogue for program-only supervisors and per-group Mentor canChange

Agent: Claude (Sonnet) · Branch: development · Base: development @ bc2950d · Date: 2026-11-21
Status: IMPLEMENTED · Production: NO-GO

## Summary
Closed the two gaps from `2026-11-21-claude-haiku-scan-2c.md`: `catalog()` no longer requires organisation scope when `programId` is absent, and `mentors()` evaluates `assignments:manage` per group and returns `groups[i].canChange` instead of a hard-coded `true`.

## Changes
- `backend/msa-assignments.mjs`
  - `catalog()`: the organisation-scope check runs only when `programId` is present. Without it, the per-program and per-event loops are the only filter; if both come back empty the organisation-scope `assignments:manage` check decides: an org-scope supervisor of an empty org gets 200 with empty lists, a program-only supervisor with nothing accessible gets 403. The membership/enablement checks inside `access()`/`context()` are unchanged.
  - `mentorSource(..., soft)`: with `soft` a group-level denial returns `{...group, canChange:false}` instead of throwing. `changeMentor()` still calls it without `soft`, so it still throws 403 per group.
  - `mentors()`: keeps the organisation-scope gate (program-only supervisors stay denied), adds `groups[].canChange`, and sets top-level `canChange` to "any group allowed".
- `msa-assignments.js`: each group's change buttons use `can = canChange && g.canChange!==false`. The global flag still drives the header and read-only pill. I used `!==false` (not `===true`) so the existing browser-test mock, which has no per-group field, keeps working; the server always sends a boolean and re-checks anyway.
- `tests/msa-assignments.test.mjs`: new tests (a) program-only supervisor sees only its program/events, other program is 403, (b) no program/event access gives 403 (unknown program scope; revoked grant), (c) a `msaRestrictions` row on one group gives 200 with that group `canChange:false`, the other true, `changeMentor` on the denied group 403, and top-level `canChange:false` when all groups are restricted. Existing `canChange` assertions gained the per-group form.
- `tests/emulator/msa-assignments.test.mjs`: asserts `groups[].canChange===true` for the primary group.

## Kontrak yang berubah (mandatory, for other agents)
- `GET /assignments/catalog` without `programId`: was 403 for supervisors scoped only to a program; now allowed and returns only the programs/events they can manage. Still 403 when they manage none; org-scope supervisors of an empty org still get 200 with empty lists. With `programId` nothing changed.
- `GET /assignments/mentors`: additive `groups[].canChange` (boolean). Top-level `canChange` is now "any group allowed" (was always `true`). A group-level denial no longer fails the whole response.
- No change to ids, routes, ARIA attributes or UI text.

## Kebutuhan integrasi (for the integrator)
- `sw.js` cache version: no. New modules in `server.mjs`: no.
- `AGENTS.md` K2 wording and `PROJECT_STATUS.md` 2C lines (gap closed, Kelompok-to-program link still open) are integrator items; not edited here.

## Actual verification
- `node --test tests/msa-assignments.test.mjs` 10/10 (includes org-scope actor, empty org: 200 with empty lists).
- `npm.cmd run check`: 280 files passed.
- `npm.cmd test` 420/420.
- `ABC_MSA_AUTHZ=1 ABC_MSA_AUTHZ_M3=1 node tests/stage3.mjs --assignments`: unit regression PASS, emulator API suite 4/4 PASS (includes the updated emulator test).
- `node --test tests/msa-assignments-browser.mjs` (mocked-route Chrome test of the assignments page) 1/1.
- Not run: `stage3.mjs --assignments` without the flags (the suite sets/needs them; not run), full `stage3.mjs` browser regression, real-device or screen-reader checks.

## Risks and open questions
- Open user decision: for program-only supervisors the Mentor tab stays denied (fail closed), because the Kelompok-to-program link is not defined. Granting it needs a decision on how a group maps to a program.
- A supervisor with organisation scope but a restriction on every group now gets 200 with a read-only Mentor view instead of 403.

## Serah terima
- Baseline commit: bc2950d; paths: `backend/msa-assignments.mjs`, `msa-assignments.js`, the two test files, this report.
- Local changes of other tasks kept: `.agents/hooks/collab-guard.mjs`, `.claude/settings.json`, `docs/status/2026-11-21-claude-haiku-scan-2c.md`.
- Remaining: none in scope. Nothing staged or committed.

## For the reviewer
- Focus: authorization (fail-closed catalogue, `changeMentor` still re-checks per group, soft path only used by `mentors()`).
- Diff: `git diff bc2950d -- backend/msa-assignments.mjs msa-assignments.js tests/msa-assignments.test.mjs tests/emulator/msa-assignments.test.mjs`; untracked: this report.

## Commit message
Summary: `fix(assignments): catalogue for program supervisors and per-group Mentor canChange`

Description:
Allow `GET catalog` without `programId` for supervisors scoped only to a program, filtering by per-program and per-event checks and failing closed with 403 when none is allowed. Return `groups[].canChange` from the Mentor tab by evaluating `assignments:manage` per group instead of a hard-coded true; `changeMentor` still re-checks each group on the server. UI uses the per-group flag for change buttons.
