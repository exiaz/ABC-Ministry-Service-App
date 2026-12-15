# R2 — Home summary endpoint: "Perlu tindakan" + actions (size M, backend)

Recommended worker: Codex Sol, effort high (backend and authorization). This package can run in parallel with R0–R1: it touches no UI file. Paste the block from `R-aturan-bersama.md` first; for this package `backend/` and its tests ARE in scope.

## Goal

Add one read-only endpoint that the new Beranda (R3) calls for the active organization. It returns:
1. `tasks`: the "Perlu tindakan" items that the signed-in account may act on.
2. `actions`: the create/record actions that the account may start (they fill the center button sheet from R1).

The response contains **only** items and actions for which the account has the permission. The server checks this per item. The client never filters for security.

## Write scope

- `backend/` (a new module, for example `backend/msa-home-summary.mjs`, plus its route registration)
- new tests in `tests/` (unit/contract) and, if needed, `tests/emulator/`
- `tests/contracts/` if the project records contracts there
- status report `docs/status/<date>-codex-r2-ringkasan-beranda.md`

Do not change existing endpoints, data models, `firestore.rules` or Absensi data.

## Known facts

- Routing: `backend/msa-http.mjs` (`msaRoute`) dispatches by path prefix (`/api/a1/`, `/api/stage8/`, `/api/stage9a/`, …); `backend/msa-route.mjs` and the module files handle the rest. Choose a path that fits the existing scheme and record it.
- Modules for the navigation are built in `backend/msa-access.mjs` (near line 146) and `backend/msa-portal-session.mjs` (`probe`). Reuse the same actor/organization resolution.
- Permission strings exist, for example:
  - `office:attendance:record`, `office:attendance:review`
  - `finance:receipts:submit`, `finance:receipts:review`, `finance:receipts:approve`, `finance:cash:manage`
  - `inventory:stock:record`, `inventory:counts:record`, `inventory:counts:approve`, `inventory:transfers:manage`, `inventory:loans:request`, `inventory:loans:approve`
  - `events:create`, `events:edit`, `invitations:send`, `assignments:manage`
  - and the custodian role `inventory-custodian`.
- Existing store modules: `msa-office-attendance.mjs`, `msa-finance-receipts.mjs`, `msa-finance-cash.mjs`, `msa-inventory-*.mjs`, `msa-invitations.mjs`, `msa-assignments.mjs`, `msa-events.mjs`.

## Response shape (proposal; you may adjust and record it)

```json
{
  "organizationId": "…",
  "tasks": [
    { "kind": "office-review", "count": 3, "href": "/msa-office.html#tinjauan" },
    { "kind": "receipts-waiting", "count": 2, "amount": 1120000, "href": "/msa-finance.html#…" }
  ],
  "actions": [
    { "kind": "receipt-submit", "label": "Ajukan nota", "href": "/msa-finance.html#…", "icon": "receipt" }
  ]
}
```

Use existing hash routes for `href`. If a target screen has no hash route yet, use the page URL and record it.

## Task kinds (decision K-R3: only these five)

| kind | Meaning | Permission needed |
|---|---|---|
| `office-review` | office attendance records that need review | `office:attendance:review` |
| `receipts-waiting` | receipts that wait for this account's step (review or approve), with the total amount | `finance:receipts:review` or `finance:receipts:approve` (count only the step the account can do) |
| `count-variance` | stock counts with a variance that wait for approval | `inventory:counts:approve` |
| `group-no-mentor` | upcoming sessions of a Kelompok with no Mentor and no substitute | `assignments:manage` or the event edit permission that the substitute screen uses today |
| `invitations-open` | the account's own invitations that wait for an answer | the account is the invitee |

If the data for a kind does not exist in the current API, do not invent it: leave the kind out and record it in the report.

## Action kinds

Return an action only when the account has the permission to complete it:
- `event-create` "Buat pelayanan" (`events:create`)
- `receipt-submit` "Ajukan nota" (`finance:receipts:submit`)
- `office-checkin` "Check-in" (`office:attendance:record`)
- `stock-record` "Catat barang" (`inventory:stock:record`)
- `loan-request` "Pinjam barang" (`inventory:loans:request`)

The labels are UI text and stay in Indonesian.

## Rules

- Read-only (GET). No writes, no side effects, no new stored fields.
- Use the same authentication and organization checks as the existing module endpoints. An account that is not a member of the organization gets the same error as those endpoints.
- Count with the existing store functions or cheap queries. Do not load every record of a large collection when a count or filtered query exists. Record the query cost per kind.
- Do not return personal data: counts, amounts and links only. No student or child data.

## Tests

- One test per kind: an account WITH the permission sees the item; an account WITHOUT it does not.
- Per action: present only with the permission.
- Not a member of the organization → rejected.
- An empty organization → `tasks: []`, `actions` according to permissions, no error.
- Run `npm.cmd run check`, `npm.cmd test`, and the relevant emulator suites. Fictional data, `test-*` namespace.

## Out of scope

The Beranda UI (R3), the center button UI (R1), new task kinds, notifications.
