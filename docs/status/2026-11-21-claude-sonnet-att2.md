# ATT-2: unmarked students become Tidak Hadir at finalize

Agent: Claude (Sonnet 5.5, worker) · Branch: development · Base: development @ 39b888a · Date: 2026-11-21
Status: IMPLEMENTED (stage3 result: see "Actual verification") · Production: NO-GO

## Summary
Sesuai keputusan user 21 November 2026: saat finalisasi, siswa `unmarked` dicatat `absent` (Tidak Hadir). Dialog Mentor menyebut jumlahnya; Batal mempertahankan draf. Roster kosong tetap ditolak (409). Tidak ada field record baru.

## Changes
- `backend/attendance.mjs`: finalize branch keeps the empty-session rejection; `unmarked` records are mapped to `{...r,status:'absent',updatedAt:at}` after the idempotency/receipt checks. The finalize history entry gets `autoAbsentStudentIds` (finalize only). The draft revision entry keeps its `unmarked` snapshot (unchanged).
- `backend/repository-contracts.mjs`: contract comment updated to the new rule.
- `secure-mentor.js`: review dialog text states the count (`N siswa Belum Diabsen akan dicatat Tidak Hadir saat absensi diselesaikan. Batal mempertahankan draf.`); the confirm button is disabled only for a future service date (no client block for unmarked).
- `backend/attendance.mjs` empty-session message: 'Tandai seluruh siswa secara eksplisit sebelum menyelesaikan absensi.' → 'Sesi tanpa siswa tidak dapat diselesaikan.' (no test asserted the old text). README API table row for finalize updated to the ATT-2 rule.
- `tests/emulator/msa-a2-3-ui.mjs:37` (outside the listed scope, needed): confirm button with unmarked students was asserted disabled → now `isDisabled()===false`; the Batal-keeps-revision assertion stays.
- `README.md`: rule at the API status paragraph rewritten. Also three sentences that stated the opposite rule were updated (Mentor note about retry, the "Tinjau & selesaikan" description, the manual check step 4). This goes slightly beyond "only the rule near line 528"; otherwise the README would contradict itself.
- `tests/emulator/attendance.test.mjs`: old 409-on-unmarked assertions removed/flipped (draft test keeps the `confirm:false` 400 and now asserts the batch stays `draft`; receipts test finalizes directly with an unmarked student → 200). New test "ATT-2 …" covers: 200, records `['present','absent']`, `autoAbsentStudentIds`, previous revision snapshot still `unmarked`, no `autoAbsentStudentIds` on the draft entry, empty-session finalize still 409.

## Kontrak yang berubah (mandatory, for other agents)
- `POST /api/attendance/finalize`: no longer 409 when students are `unmarked`; they become `absent` (200). Empty session still 409. Request/response shape unchanged.
- New field `autoAbsentStudentIds: string[]` in the `attendanceHistory` entry of action `finalize` (not in the record contract, not in API responses).
- README rule changed: "never converts unmarked to absent" → "finalize converts unmarked to absent (ATT-2)".
- Test assertion: `msa-a2-3-ui.mjs:37` confirm disabled (true) → enabled (false) with unmarked students.
- UI text: "Masih ada siswa Belum Diabsen. … Tidak ada perubahan otomatis menjadi Tidak Hadir." → "N siswa Belum Diabsen akan dicatat Tidak Hadir saat absensi diselesaikan. Batal mempertahankan draf." No test asserted the old text (grep of `tests/`).

## Kebutuhan integrasi (for the integrator)
- `sw.js` cache version: no (the old PWA is removed; no service-worker change in this task).
- New modules in `server.mjs`: no.
- Proposed `PROJECT_STATUS.md` index line: ATT-2 implemented: finalize records remaining `unmarked` as `absent`, with `autoAbsentStudentIds` in the finalize history entry; see `docs/status/2026-11-21-claude-sonnet-att2.md`.

## Actual verification
- `node --test tests/attendance.test.mjs`: 1/1 pass.
- `npm.cmd run check`: 280 files pass.
- `npm.cmd test`: 418/418 pass (unit only; does not include `tests/emulator/*`).
- `node tests/stage3.mjs` (full runner: unit, emulator `tests/emulator/*.test.mjs` incl. attendance, browser): first full run: unit 418/418, emulator 184/185 (my test read the wrong scope: `f.read()` instead of `f.read(nextFriday)`; fixed), then Chrome A2.3 failed on the old assertion. Second full run: unit 418/418, emulator integration 185/185, then Chrome A2.3 failed once on a logout focus assertion (`msa-a2-3-ui.mjs:66`, unrelated to finalize; passed in the same code before and after). Full runner aborts at the first failure, so the browser suites were then run one by one: `--a2-3`, `--a2-4a`, `--a2-4b`, `--a2-4c`, `--stage8`, `--stage9a`, `--stage9b1`, `--stage9b2` all exit 0. The A2.3 focus failure did not repeat (looks flaky; not confirmed on baseline).
- Not run: `msa-a1-ui`, `msa-a2-2-ui`, `mentor-attendance-72`, `msa-worst-data-ui` (they only exist in the unfiltered `--from-browser` chain that stopped at the flaky A2.3 test).
- After the final two text fixes (empty-session message, README table row) only `node --test tests/attendance.test.mjs` (1/1) and `npm.cmd run check` (280 files) were re-run, as agreed; the browser suites above ran after them for the test edit below, with the message change included.
- Orchestrator re-run (21 Nov, after the text fixes): `node tests/stage3.mjs --from-browser` exit 0, Chrome regression 13/13 (incl. `mentor-attendance-72`, `msa-worst-data-ui`, `msa-a1-ui`, `msa-a2-2-ui`), portal 2/2, cold lifecycle 2/2. The A2.3 focus flake did not repeat.
- Not tested: manual visual check of the dialog on a real device at 360 px; Excel exports.

## Risks and open questions
- Exports show the former `unmarked` as plain `absent` with no note column; summary absent counts rise. The marker exists only in `attendanceHistory.autoAbsentStudentIds`.
- Old finalized batches are unchanged (no migration).
- A correction after finalize works on the already-`absent` records; the history trail still lists the auto-absent ids of the original finalize.

## Serah terima
- Task author and turn status: Claude worker, handed back to the orchestrator.
- Baseline commit: 39b888a; scope: `backend/attendance.mjs`, `backend/repository-contracts.mjs`, `README.md`, `secure-mentor.js`, `tests/emulator/attendance.test.mjs`, this report.
- Local changes of other tasks that are kept: `.agents/hooks/collab-guard.mjs`, `.claude/settings.json`.
- Remaining work: none known. Nothing staged or committed.

## For the reviewer
- Focus: finalize branch order (receipt check before conversion), history entry content, no change to prior history entries.
- Diff: `git diff -- backend/attendance.mjs backend/repository-contracts.mjs README.md secure-mentor.js tests/emulator/attendance.test.mjs`.

## Commit proposal
Summary: feat(attendance): record unmarked students as absent at finalize (ATT-2)
Description:
Finalize no longer rejects sessions with unmarked students. Remaining `unmarked` records become `absent`, and the finalize history entry lists them in `autoAbsentStudentIds`; the previous revision snapshot keeps the `unmarked` state. Empty sessions are still rejected. The Mentor review dialog states how many students will be recorded as Tidak Hadir; Batal keeps the draft. README and contract comment updated; emulator tests flipped and extended.
