# R2 — Home summary endpoint ("Perlu tindakan" + actions)

Agent: Claude (Opus; the user asked the orchestrator to do R2 instead of Codex) · Branch: development · Base: 6488de3 (R1) · Date: 2026-12-15
Status: IMPLEMENTED · Production: NO-GO

## Summary
New read-only endpoint `GET /api/stage9a/organizations/:org/home`. It returns `{organizationId, tasks, actions}` for the signed-in account. Every count comes from the module's own `list()` call, so the existing per-item authorization of that module applies; the summary adds no new authorization logic and stores nothing.

## Changes
- `backend/msa-home-summary.mjs` (new): `buildHomeSummary()` (pure, unit-tested) and `createMsaHomeSummary()` (loads the same permission snapshot as the office module: `loadSnapshot` + `evaluate`).
- `backend/msa-auth.mjs`: `api.homeSummary` in the M3 test block, lazily loaded like the other modules.
- `backend/msa-route.mjs`: `homeRoute` (GET only, no query parameters, admin origin, `X-MSA-Organization` must match).
- `tests/msa-home-summary.test.mjs` (4 unit tests), `tests/emulator/msa-home-summary.test.mjs` (1 emulator test).

## Response
```json
{"organizationId":"…",
 "tasks":[{"kind":"office-review","count":1,"more":false,"href":"/msa-office.html#tinjau"}],
 "actions":[{"kind":"office-checkin","label":"Check-in","href":"/msa-office.html#saya","icon":"map-pin"}]}
```

| Task kind | Permission | Source | Excludes |
|---|---|---|---|
| `office-review` | `office:attendance:review` | `officeAttendance.list({status:'review'})` | the account's own records (reviewer must differ) |
| `receipts-waiting` | `finance:receipts:review` → `submitted`; `finance:receipts:approve` → `pending_verification` | `financeReceipts.list().followUp` (also needs `finance:receipts:read`) | — |
| `count-variance` | `inventory:counts:approve` | `inventoryCounts.list()` | not `submitted`, no variance, counted by the account |

| Action | Permission | Module must be on |
|---|---|---|
| `receipt-submit` "Ajukan nota" | `finance:receipts:submit` | financeReceipts |
| `office-checkin` "Check-in" | `office:attendance:record` | officeAttendance |
| `stock-record` "Catat barang" | `inventory:stock:record` | inventoryStock |
| `loan-request` "Pinjam barang" | `inventory:loans:request` | inventoryLoans |

## Deviations from the brief
- **Left out `group-no-mentor` and `invitations-open`:** the API has no "Kelompok without Mentor" query, and invitations are answered by staff for the volunteer (no "my open invitations" for the invitee). Per the brief, these are recorded, not invented.
- **Left out `event-create`:** event permissions come from the event-grant snapshot, not the organization snapshot used here. The portal already gets `canCreate` from the events API (`setMsaCreate`); R3 merges that with `actions`.
- **No `amount` on `receipts-waiting`:** `followUp` has counts only.
- **Organization-level permissions only:** an account with only a location-scoped grant (for example custodian) does not get the count task or a stock action. This can hide an item, never show a forbidden one.
- A module that answers 403, 404 or 503 adds nothing; other errors are not swallowed.

## Kontrak yang berubah
- New endpoint `GET /api/stage9a/organizations/:org/home` (read-only). No existing endpoint, data model or `firestore.rules` changed.

## Kebutuhan integrasi
- R3: call the endpoint for the active organization, render `tasks` as action cards, and pass `actions` (plus "Buat pelayanan" when `canCreate`) to `setMsaActions()`.
- `PROJECT_STATUS.md` line proposal: R2 selesai: endpoint ringkasan Beranda baca-saja.

## Actual verification
- `npm.cmd run check`: pass (341 files).
- `npm.cmd test`: 448/448 pass (4 new).
- Emulator (`firebase emulators:exec`, demo project, TCP socket fallback as in `tests/emulator/run.mjs`): `tests/emulator/msa-home-summary.test.mjs` pass and `tests/emulator/msa-office-attendance.test.mjs` pass.
  - Supervisor sees `office-review` count 1 after an outside check-in.
  - Staff sees no review task but gets the `office-checkin` action.
  - No account uid in the response.
  - Account without a role → 403; other organization → 403; query parameter → 400.
- Not run: the full emulator suite; finance and inventory counts are covered only by unit tests with fake modules.

## Risks and open questions
- `shortcut:` markers in the code: office review and stock counts read the first 100 rows (`more:true` when there are more). Switch to count aggregation when queues grow.
- Each call runs up to three module list transactions. This is fine for a pilot Beranda load; cache or aggregate if it becomes hot.

## Serah terima
- Committed by the orchestrator.
- Next: R3 (Beranda per peran) uses this endpoint.
