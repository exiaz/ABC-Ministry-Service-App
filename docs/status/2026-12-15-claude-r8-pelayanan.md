# R8 — Pelayanan: status chips on the list (gap review)

Agent: Claude (Opus) · Branch: development · Base: bf77796 (R7) · Date: 2026-12-15
Status: IMPLEMENTED (small; most screens already exist) · Production: NO-GO

## Gap review against `mockup ui_ux/redesign/04-pelayanan.html`
| Mockup screen | Current app | R8 |
| --- | --- | --- |
| 1 List | Date-stub service cards (`serviceCardHtml`), program/date filters | **Added status chips** |
| 2 Calendar | Week/calendar view with filters | — |
| 3 Detail | Detail with invitations and rundown cards | — |
| 4 Create | Event form, draft/publish, recurrence | — |
| 5 Substitute Mentor | `msa-assignments` (Admin) | — |
| 6 Invitations | `msa-invitations` | — |
| 7 Rundown Master/Field | `msa-rundown`, `msa-rundown-field` | — |
| 8 Partners | `msa-partners` | — |

Not done (needs data the list API does not return): the "Tim lengkap / 1 Kelompok tanpa Mentor" chip on each card. The events list has no group/mentor assignment per session. This needs a read API (same gap as R2 `group-no-mentor`).

## Change
- `msa-events.html`: `#event-status` chip row above `#event-list`.
- `msa-events.js`:
  - `renderList()` filters the loaded rows by status on the client: Semua, Draf (with count), Terbit, Dibatalkan.
  - Server filters (program, from, to) are unchanged.
  - The chips hide when the list is empty and reset when the organization changes.

## Kontrak yang berubah
None. New element `#event-status` with `data-list-status` buttons.

## Actual verification
- `npm.cmd run check`: pass.
- `npm.cmd test`: 448/448 pass.
- Emulator: `msa-stage9a-ui.mjs`, `msa-stage9b1-ui.mjs` (2 tests), `msa-stage9b2-ui.mjs`, `msa-worst-data-ui.mjs`: 5/5 pass.
- Screenshot `msa-stage9a-reader-360.png`: chips show above the list ("Semua", "Draf · 1", "Terbit", …). At 360 px the last chip is cut at the edge, and the row scrolls horizontally (existing `ui-chip-row` pattern).

## Serah terima
- Next: R9 (Masuk & akun).
