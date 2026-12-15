# R3 — Beranda: "Hari ini" + "Perlu tindakan"

Agent: Claude (Opus) · Branch: development · Base: 4a36681 (R2) · Date: 2026-12-15
Status: IMPLEMENTED · Production: NO-GO

## Summary
The portal Beranda now calls the R2 endpoint for the active organization and shows, above the service schedule:
- **Hari ini:** an "Absensi kantor" card with a "Check-in" button, only when the server returns the `office-checkin` action.
- **Perlu tindakan:** a section head with a count badge and one action card per task kind ("3 absensi kantor · Perlu ditinjau · Tinjau", "2 nota …", "1 opname …").
The center button now receives "Buat pelayanan" (from the events dashboard `canCreate`, as before) plus the actions from R2, through `setMsaActions()`.

## Changes
- `msa-portal.html`: two empty sections `#portal-today` and `#portal-tasks` before `#portal-services`.
- `msa-portal.js`:
  - `renderHome()`: `GET /api/stage9a/organizations/:org/home` through `msaFetch`.
    - Only for an active organization.
    - A failed or refused call leaves the Beranda as before.
    - A response for another organization is ignored.
    - Unknown task kinds, non-positive counts and links outside `/msa-*` are dropped.
  - `setMsaCreate` is replaced by `setCreate` + `applyActions` (create action + server actions). Same result as before when there are no server actions.
  - `clear()` resets both sections and the action state.
- `msa-shell.css`: spacing for the two sections.
- `tests/msa-portal-focus.test.mjs`: stub renamed (see verification).
- Uses the R0 components (`ui-section-head`, `ui-count`, `ui-action-card`, `ui-disc`).

## Kontrak yang berubah
None. The portal reads the new R2 endpoint; existing ids (`#portal-new`, `#portal-stats`, `#portal-service-state`, …) are unchanged.

## Kebutuhan integrasi
- `PROJECT_STATUS.md` line proposal: R3 selesai: Beranda menampilkan Perlu tindakan dan kartu check-in.

## Actual verification
- `npm.cmd run check`: pass.
- `npm.cmd test`: 448/448 pass after updating the stub in `tests/msa-portal-focus.test.mjs` (`setMsaCreate(){}` → `setMsaActions(){}`; the test ran the portal with the old stub and failed with true !== false). No assertion changed.
- `node --test tests/msa-portal-browser.mjs` (emulator, 360/390/768/1365 px): 1/1 pass, 694 s.
- Manual check in the built-in browser (static server, mocked API responses, fictional supervisor with 4 modules):
  - 360 px: Check-in card, "Perlu tindakan" with badge 6 and 3 cards; an unknown task kind is ignored; center sheet shows the 2 server actions; no horizontal overflow.
  - 1365 px: cards with the button on the right; with one action the sidebar pill becomes the direct "Check-in" link.

## Risks and open questions
- The check-in card does not show whether the person already checked in today. That needs the person's own record for today; the office list has no date filter. The card always offers "Check-in", and the office page shows the real state.
- At 360 px the "Tinjau" button wraps below the text in each card (R0 card rule: text is never cut). This matches the mockup's staff cards.
- "Kelompok tanpa Mentor" and open invitations are not shown (no data in R2).
- The organization card ("Organisasi aktif", modules list) below the tasks still repeats the Kelola links; remove or shrink it in a later package if the user wants.

## Serah terima
- Committed by the orchestrator.
- Next: R4 (Absensi Mentor).
