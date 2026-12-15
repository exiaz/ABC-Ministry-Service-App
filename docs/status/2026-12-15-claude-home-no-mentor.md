# Home summary: "Kelompok tanpa Mentor" task

Agent: Claude (Opus); the Codex worker failed twice, so Claude took over · Branch: development · Base: 13fe31f · Date: 2026-12-15
Status: IMPLEMENTED · Production: NO-GO

## Summary
- This closes the R2 gap `group-no-mentor`. The Beranda "Perlu tindakan" list now shows "n Kelompok tanpa Mentor · Tetapkan Mentor tetap" and links to `/msa-assignments.html#mentor`.
- No new data model or query. The task reuses the existing `assignments.mentors(actor,org)`:
  - It counts the groups with `canChange===true` and no `mentor.mentorId` today.
  - `defaultMentorAt` always returns an object, so the check is on `mentorId`.
- The task needs the org-level permission `assignments:manage` (Admin/supervisor). Staff never get it.
- When `mentors()` answers 403 or 503 (for example, the feature gate is off), the task adds nothing. Other errors surface.
- Still not done: the per-card "Tim lengkap / Kelompok tanpa Mentor" chip on Pelayanan cards (R8). New services (`msaServiceEvents`) are not linked to Kelompok, so there is no data for it.

## Changes
- `backend/msa-home-summary.mjs`:
  - `assignments:manage` is added to `PERMISSIONS`.
  - New task block with a `shortcut:` comment: `mentors()` reads every group of the legacy source (pilot limit 200).
  - `bound` also binds `mentors` when the module has it.
- `msa-portal.js`: `TASKS['group-no-mentor']`.
- `tests/msa-home-summary.test.mjs`: new unit test. It covers the permission, changeable groups only, 403/503 ignored, and 500 rejected.
- `tests/emulator/msa-home-summary.test.mjs`: new emulator test. The supervisor's count equals the `mentors` API answer, and staff get no task.

## Kontrak yang berubah
- `GET /api/stage9a/organizations/:org/home` can now return the task kind `group-no-mentor`. The response shape is unchanged.

## Delegation note
- Codex `gpt-6.2-sol` write worker:
  - Run 0: `SCOPE_CONFLICT`. The delegate command shared a shell with other commands; it must run as one plain command.
  - Attempts 1 and 2: the Codex sandbox could not start PowerShell (`helper_unknown_error: setup refresh had errors`). No files changed.
  - Claude took over after the second failure.

## Actual verification
- `npm.cmd run check`: pass.
- `npm.cmd test`: 449/449 pass (1 new).
- Emulator `msa-home-summary.test.mjs` + `msa-assignments.test.mjs`: 7/7 pass (1 new).
- Not run: the portal browser test. The new kind is text only in the existing card renderer.
