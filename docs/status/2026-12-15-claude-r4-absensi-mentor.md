# R4 — Absensi Mentor: pick students, mark from the bottom bar

Agent: Claude (Opus) · Branch: development · Base: 538346a (R3) · Date: 2026-12-15
Status: IMPLEMENTED · Production: NO-GO

## Summary
On the personal Mentor page (`mentor-account.html`, `personal:true`):
- Each row has a pick circle (`data-action=roster-pick`), the name, and a status badge (text; Hadir also has a check icon).
- "Pilih semua" / "Batal pilih" picks the rows shown by the current tab and search.
- When students are picked, the bottom bar (`.mentor-cta`) shows "N dipilih · Lainnya · Hadir". "Lainnya" opens a sheet with Izin, Tidak Hadir and Belum Diabsen.
- With no pick, the bar shows "Tinjau & selesaikan" as before.
- The finalize review now lists the students who are not Hadir (Izin, Tidak Hadir, Belum Diabsen) before the Mentor confirms.

The legacy device path (`personal:false`) is unchanged.

## Attendance data (no change to the rules)
- Marking sends the same `save` command as before (`saveAttendance`, `expectedRevision`, new `idempotencyKey`), with all picked students as `records` in one request. The server already accepts 1–300 unique records per save.
- Finalize, correction, retry, conflict (409) and reload paths are unchanged.
- Picks live only in memory and are cleared on every roster load, after each mark, and for rows that a tab or search hides (so a hidden student is never saved).

## Changes
- `secure-mentor.js`: picks, `ctaView()`, `syncPicks()` (in-place update to keep focus), `pruneHidden()`, actions `roster-pick`, `roster-pick-all`, `roster-other`, `roster-mark`; review list of non-present students (personal only).
- `mentor-account.css`: pick circle reuses the old check style; bar, sheet and review list styles.

## Kontrak yang berubah
- Personal Mentor page: `[data-action=secure-present]` and `select[data-secure-status-id]` per row are replaced by `[data-action=roster-pick]` + `[data-action=roster-mark][data-id=<status>]`. The legacy device page keeps the old controls.
- Tests updated (old → new):
  - `tests/auth-pilot-browser.mjs`, `tests/emulator/msa-a2-3-ui.mjs`: click `secure-present` → click `roster-pick`, then `roster-mark[data-id=present]`; waits on `roster-pick`.
  - `tests/emulator/mentor-attendance-72.mjs`: `.present-btn` → `.mentor-pick` (48 px check unchanged); the per-row status menu size check (`.status-select` ≥ 48) → "Pilih semua" in view and ≥ 48 px.

## Not done
- Riwayat (past services with attendance summary): the Mentor API has no history read. Needs a backend package.

## Actual verification
- `npm.cmd run check`: pass.
- `npm.cmd test`: 448/448 pass.
- Emulator (`emulators:exec`, firestore+auth): `mentor-attendance-72.mjs` (72 students, 360/390 px: no overflow, pick circle ≥ 48 px, "Pilih semua" ≥ 48 px, CTA does not cover the last row), `msa-a2-3-ui.mjs` (mark via pick + Hadir, primary/backup, offline, re-login) and `msa-a2-4a-ui.mjs`: 3/3 pass.
- Built-in browser, picked state at 360 px: summary 81 px, Lainnya 110 px, Hadir 121 px in one row, no overflow (after a specificity fix to `.mentor-cta.mentor-cta--pick`, made after the emulator run; that rule affects only the picked state).
- Not run: `tests/auth-pilot-browser.mjs` (long pilot suite; its two selector updates are the same as in `msa-a2-3-ui.mjs`).

## Serah terima
- The plan asks for a read-only Codex review of this diff (attendance flow).
- Next: R5 (Inventaris).
