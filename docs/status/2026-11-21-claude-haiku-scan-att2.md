# ATT-2 scan: auto-absent (unmarked → absent) at finalize

Date: 2026-11-21. Role: read-only scan worker. Only this report was written. No source edits, no commit, no emulator/browser run.
Decision (user, 21 Nov 2026): ATT-2 Q1 = YES. On finalize, `unmarked` students become `absent` (Tidak Hadir), after a confirmation that shows how many will change.

## 1. Backend finalize path (`backend/attendance.mjs`)

- `attendance.mjs:8` status vocabulary: `const statuses=new Set(['present','excused','absent','unmarked']);`
- `attendance.mjs:20-22` finalize accepts only `{expectedRevision, idempotencyKey, confirm:true}`; no record patch.
- `attendance.mjs:76-81` new batch: roster built from active students, every record `status:'unmarked'`.
- `attendance.mjs:109-113` gate:
  ```js
  if(action==='finalize'){
    ...
    if(!batch||!records.length||records.some(r=>r.status==='unmarked'))conflict('Tandai seluruh siswa secara eksplisit sebelum menyelesaikan absensi.');
  ```
- `attendance.mjs:119-120` the write: `records` is the in-memory array; `next={...batch,...,records,state:'completed',revision:revision+1,finalizedAt:at}` and `tx.set(stored.ref, next)`. Records are overwritten in place (current batch doc is the live version; history is separate).
- `attendance.mjs:121-123` history: `tx.create(history(next.revision),{batchId,revision,action,at,deviceId,credentialId,reason:command.reason??null,...})`. Doc id = `hash([batchId, revision])`. Immutable (`create`, not `set`). Baseline snapshot at rev 0 (`history(0)`, `snapshot:batch`). Emulator test `tests/emulator/attendance.test.mjs:86` reads `h.snapshot.records`, so the per-revision entries carry a snapshot (the full line is truncated in grep; verify when implementing).
- `attendance.mjs:124` `tx.create(receiptRef,...)` idempotency receipt.

**Where to change**: inside the `if(action==='finalize')` branch, replace the reject with a mapping, before `next` is built (`attendance.mjs:113-119`):
```js
const autoAbsent=records.filter(r=>r.status==='unmarked').map(r=>r.studentId);
records=records.map(r=>r.status==='unmarked'?{...r,status:'absent',updatedAt:at}:r);
```
The previous draft state is preserved because `history(revision)` for the draft version (rev N-1) already holds the snapshot, and the finalize history entry (rev N+1) gets the list of auto-absent IDs. Note: `let records` is declared at `attendance.mjs:65`, so reassignment is allowed.

**Confirmation count**: the server must reject finalize when `confirm` is missing (already `attendance.mjs:21`). The count the user saw comes from the client (`GET` read returns `unmarked` counts). Server should return the number changed in the response, or the client compares before/after.

## 2. Status vocabulary and marker

- No existing per-record note or marker for system-set values. Searched `auto|marker|reason|note|keterangan` in `backend/`: only `reason` exists, on history entries (`attendance.mjs:121`, correction reason, max 500 chars, `attendance.mjs:27-28`) and backup-assignment/accounts events. Record shape is strictly `{studentId, status, updatedAt}` (`attendance.mjs:35-37` response allowlist; `attendanceCommand` rejects extra record keys at `attendance.mjs:24`, `Object.keys(r).length!==2`).
- **Proposed marker (minimal)**: no new record field. Store the auto-absent IDs on the finalize history entry only: `autoAbsentStudentIds: [...]` (or `autoAbsentCount`). This keeps the public record contract and avoids touching `attendanceCommand`'s strict key check. If the UI must show a per-row "keterangan", add an optional `autoAbsent:true` on the stored record and extend `response()` (`attendance.mjs:35-37`) and the export; that is a bigger change (see Risks).

## 3. Consumers of finalized records

- `backend/msa-attendance-summary.mjs:113-114` counts `present/excused/absent/unmarked`. After the change, finalized batches have `unmarked:0`, so counts change (absent rises). Behaviour is correct; no code change needed unless a note is wanted. `:123` small-cell suppression deletes `excused/absent/unmarked` for PIC when total < 3 (unchanged).
- `backend/msa-xlsx.mjs`: no status mapping; raw `r.status` is written (`attendance.mjs:~140` export branch, `includeStatus` → `r.status`). Exported `absent` will now appear for former unmarked. Export code: no change required; any note column would be new work.
- `secure-mentor.js:86-87` admin/mentor tabs use `['unmarked','present','excused','absent']`: no change needed.
- `msa-dashboard.js:53-59` tiles include "Belum ditandai" (`unmarked`). It will show 0 for completed sessions; expected.
- `firestore.rules:5` `allow read, write: if false;`: all client access denied; no field constraints on records. No rules change needed for the marker if it is on `attendanceHistory` (server-only).
- Legacy prototype `scheduling.js:93` already converts `unmarked→absent` on submit (not in the active path). Use it only as a reference; do not copy its no-history write.

## 4. Mentor UI (active path: `secure-mentor.js`)

- `secure-mentor.js:99` `const incomplete=s.students.some(r=>r.status==='unmarked')`.
- `secure-mentor.js:100` `body` shows `counts` (`confirmation-counts`).
- `secure-mentor.js:108-111` dialog (current text, quoted):
  - `openModal('Tinjau dan selesaikan absensi', ...)`
  - warning when incomplete: `'Masih ada siswa Belum Diabsen. Pilih status setiap siswa secara eksplisit sebelum menyelesaikan. Tidak ada perubahan otomatis menjadi Tidak Hadir.'` ← **contradicts ATT-2 Q1 and MASTER_BRIEF item 4**; must change.
  - finalize call: `secure-mentor.js:111` `attendance.mutate('finalize',{confirm:true},s.data.revision)`.
- The "finalize is blocked" wording is the same string above; the count is already computed (`counts`) so the dialog can say "N siswa akan menjadi Tidak Hadir" from `counts.unmarked`.
- Legacy `mentor-attendance.js:64` (`state.students.some(s=>s.status==='unmarked')`) blocks finalize; it is a prototype, not the active page. Confirm it is out of scope before editing.

## 5. Requirements text

`MASTER_BRIEF.md:140` (item 4 of the Stage-1 list), quoted:
> "Penyelesaian selalu memerlukan konfirmasi. Dialog menyebut jumlah siswa tersisa dan menjelaskan perubahan menjadi **Tidak Hadir**. Batal tidak mengubah status. Sesi kosong tidak bisa diselesaikan."

`MASTER_BRIEF.md:220` (acceptance checklist), quoted:
> "Roster tidak lengkap menyebut jumlah belum diabsen sebelum konfirmasi Tidak Hadir; Batal mempertahankan draf."

`MASTER_BRIEF.md:138` item 2: "Status awal **Belum Diabsen**." `MASTER_BRIEF.md:139` item 3: progress counts every status except Belum Diabsen.

**Conflicting older rule** (must be updated with the decision):
- `README.md:528`: "**Tidak pernah mengubah `unmarked` menjadi `absent` otomatis**, termasuk saat finalisasi. Ini aturan API M2B.4A…"
- `backend/repository-contracts.mjs:61`: "unmarked is never converted to absent."
- `docs/status/2026-11-17-claude-m2-m3-audit.md:20` and `docs/ui-overhaul/C10-ADDENDUM.md:32` record the rejection as current behaviour.

## 6. Tests

Asserting the current rejection / no-conversion:
- `tests/emulator/attendance.test.mjs:54` title: "finalization requires confirmation, all explicit marks…"
- `tests/emulator/attendance.test.mjs:185` `assert.equal(... '/finalize' ...).status,409); // still unmarked`. **Must flip** to 200 and assert `absent`.
- `tests/emulator/attendance.test.mjs:186-198` follow-up writes after finalize (verify after flip).
- `tests/emulator/flexible-calendar.test.mjs:39` finalize with `confirm:true` (expects 200; unaffected if all marked, recheck).
- `tests/emulator/mentor-attendance-72.mjs:40` tab list includes `unmarked` (UI tab stays; no change expected).
- Unit: `tests/attendance.test.mjs:6-7` checks status vocabulary only (no finalize rejection) → no change; add a unit test for the mapping helper if one is extracted.
- Rejection message string `Tandai seluruh siswa secara eksplisit` is not asserted by any test (grep: only `attendance.mjs:113`). Safe to remove.

Unit test run: `node --test tests/attendance.test.mjs` → 1/1 pass (not a proof of finalize behaviour; emulator tests cover it).

Tests to add:
- Unit: pure helper `applyFinalizeAutoAbsent(records, at)` → returns new records and IDs (no emulator).
- Emulator: finalize with mixed present/unmarked → 200, unmarked become `absent`, history rev N+1 has `autoAbsentStudentIds`, rev N snapshot still shows `unmarked`; correct flow still works.
- UI: `secure-mentor.js` dialog shows count and new text; Batal keeps draft (existing flow).

## Proposed minimal design

- **Data**: no new record field. Finalize history entry gets `autoAbsentStudentIds` (server-set). Batch `records` change `unmarked→absent` with `updatedAt`. Previous draft stays in the rev N history snapshot.
- **API**: finalize contract unchanged (`confirm:true`). Response adds `autoAbsentCount` (optional; the client may also compute it from the read before finalize). Remove the 409 for unmarked.
- **UI**: `secure-mentor.js:108-111` text: replace the "Tidak ada perubahan otomatis" sentence with "N siswa Belum Diabsen akan menjadi Tidak Hadir." Keep the confirm/Batal behaviour.
- **Docs**: update `README.md:528`, `backend/repository-contracts.mjs:61`, and the status docs with the decision.
- **Tests**: flip `tests/emulator/attendance.test.mjs:185`, add one emulator case for history/marker, one UI text check.

## Risks

- **History integrity**: `attendanceHistory` entries are `create`-only (immutable). The new marker must go on the new revision entry, not on the batch, so the draft version stays readable. Do not rewrite rev N.
- **Contract conflict**: README and repository-contracts say the opposite of ATT-2 Q1. Update them in the same change, or the next audit will flag it.
- **Exports**: `msa-xlsx` writes raw status; exported Tidak Hadir will include former unmarked with no note column. Users may be confused unless the export carries the marker (not proposed here; add only if asked).
- **Summary counts**: absent counts rise for finalized sessions. Dashboards compare history; check `msa-attendance-summary` tests if any.
- **Idempotency**: the receipt fingerprint (`attendance.mjs:~100`) is built from `command` only; the change is server-side, so retries stay consistent. Keep the mapping after the receipt check.
- **Legacy**: `scheduling.js:93` and `mentor-attendance.js:64` are prototypes; do not treat as template.

## Size estimate

- Backend: about 10 changed lines in `backend/attendance.mjs` + 1 comment in `backend/repository-contracts.mjs` + README line.
- Tests: ~3 emulator assertions flipped, ~2 new cases.
- UI: 1 dialog string + count (~5 lines) in `secure-mentor.js`.
- Total: small, ~40 lines including tests and docs.

## Proposed split (2 worker batches, disjoint files)

- **Batch A (backend, Codex scope per AGENTS.md)**: `backend/attendance.mjs`, `backend/repository-contracts.mjs`, `README.md` (section 528 only), `tests/emulator/attendance.test.mjs`, `tests/attendance.test.mjs` (if helper added).
- **Batch B (UI, Claude scope)**: `secure-mentor.js` (lines 99-111), `tests/emulator/mentor-attendance-72.mjs` only if the text is asserted (not found by grep; likely none).

No file overlap. Batch B needs the response field name from Batch A only if the UI reads `autoAbsentCount`; otherwise it can compute the count from `counts.unmarked`.

## Kontrak yang berubah

- Finalize no longer returns 409 for `unmarked`; it converts them to `absent` (server-side, history-recorded). Record shape unchanged.
- Proposed history field `autoAbsentStudentIds` on finalize revision entries (new, server-only).
- README/API contract text at `README.md:528` changes from "never auto-absent" to "auto-absent at finalize per user decision 21 Nov 2026".

## Kebutuhan integrasi

- Batch A and B must agree on whether the finalize response carries a count. Default: UI uses the pre-finalize `counts.unmarked`, so no new response field is strictly needed.
- Status docs (`PROJECT_STATUS.md`) and the orchestrator must record the superseded M2B.4A rule (integrator-only file).

## Serah terima

- Scan complete. No source edited. Report is the only file written.
- Open for the implementer: confirm exact history line in `attendance.mjs` (~121-122, truncated in grep) includes `snapshot` before relying on rev N snapshot.
- Not verified: emulator suite (not run per scope). Unit test `tests/attendance.test.mjs` passes (1/1).
