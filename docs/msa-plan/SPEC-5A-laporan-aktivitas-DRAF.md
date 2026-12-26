# Specification 5A: organization activity report (DRAFT)

Date: 16 December 2026 · Status (updated 18 December 2026): **BUILT behind flags, test scope only** (`test-*` namespace, `ABC_MSA_ORG_REPORTS` off by default). §1–§7 are the original draft; §8–§13 describe what was built. The file name keeps `DRAF` so existing links stay valid.

Sources: `docs/msa-plan/BRIEF.md` §7 (Supervisor/Manager "Organizational activity reports"; Leader/Advisor "Service statistics", "Volunteer participation", "Operational summary", "Approved financial reporting"), §2 ("Consolidated reporting for authorized leadership"), office attendance "Monthly reports", inventory "Monthly donation and usage reports".

## 1. Goal and limits

A monthly report for one organization with counts only. Each section reuses data that a module already stores; there is no new event or ledger model.

- **Read only.** The report writes nothing and needs no migration.
- **Aggregates only.** The report shows no names, contacts, dates of birth, addresses or locations of children, volunteers or staff. It shows counts and totals only.
- **Each section has its own permission.** A section that the actor cannot read is left out of the response (`sections` lists only the sections that are present). The UI does not show an empty section as "0".
- **Flag:** `ABC_MSA_ORG_REPORTS`, off by default. Flag off → 503. Scope: `test-*` namespace, like the other phase 3/4 modules.
- **Month:** `?month=YYYY-MM` (same regex and Asia/Jakarta month bounds as the inventory monthly report, K58).

## 2. Sections and sources

| Section | Source (existing) | Content | Permission to read the section |
| --- | --- | --- | --- |
| `services` | `msaServiceEvents` (same read scope as `recap`, 2H-c) | Number of services held, by program; children and adults served (blank ≠ zero, like 2H-c §1); imported vs live | `events:read` at organization scope |
| `volunteers` | Event team assignments (`event-team`, `event-division`) | Number of distinct volunteers who served in the month; number of service slots filled. **No names.** | See decision D2 |
| `office` | Office attendance records (4D) | Working days with check-in, number of corrections and leave requests by status. **No coordinates, no per-person rows.** | `office:attendance:review`; see decision D3 |
| `inventory` | Ledger movements (3C), loans (3G), counts (3E) | Received (purchased/donated/transferred), issued (distribute/dispose/transfer), number of loans opened and closed, lost/damaged units, stocktake variances approved | `inventory:stock:read` |
| `finance` | Receipts (4A), petty cash (4B) | Approved receipts: count and total; receipts still waiting; petty cash in/out. Only `approved` amounts count as reported money (brief: "Approved financial reporting"). | `finance:receipts:read` (+ `finance:cash:read` for petty cash) |

Shortcut for the first version: each section reads at most 2000 source rows for the month. More rows → 409 "Data terlalu banyak untuk satu bulan" (same pattern as the inventory monthly report). The upgrade is a monthly projection document, when an organization goes past that.

## 3. API

`GET /api/stage9a/organizations/:org/reports?month=YYYY-MM`

```
{report:{organizationId,month,generatedAt,sections:['services','inventory',...],
  services:{held,byProgram:[{programId,name,held}],children:{total,recorded,blank},adults:{total,recorded,blank},imported},
  volunteers:{distinct,slots},
  office:{daysWithCheckIn,corrections:{submitted,approved,rejected},leave:{submitted,approved,rejected}},
  inventory:{received:{purchased,donated,transferred,other},issued:{distribute,dispose,transfer,other},loans:{opened,closed,overdue},units:{lost,damaged},counts:{approved,variances}},
  finance:{receipts:{approved,approvedTotal,waiting},cash:{in,out}}}}
```

- Amounts are integers in rupiah, the same unit as 4A/4B.
- The `inventory` section sums movements across all items and locations in the organization, by movement type. It does not add up quantities of different units (for example kg + pieces): each type gives the number of movements and, per item unit, the quantity (`[{unit,quantity}]`).

## 4. UI

`msa-reports.html` (new page, the same shell as the other `msa-*` pages): a month picker, then one card per section in `sections`. 360 px first, no charts in the first version (numbers and short labels). A "Cetak" button with print CSS, like the unit labels (K70). There is no XLSX export in the first version (see D5).

## 5. Work packages

| Package | Content |
| --- | --- |
| 5A-1 | `backend/msa-org-reports.mjs` (sections `services`, `inventory`, `finance`), route and wiring, unit and emulator tests |
| 5A-2 | Sections `office` and `volunteers` after D2/D3 |
| 5A-3 | `msa-reports.html` + Chrome test at 360/768 px |
| 5A-4 | Consolidated report across organizations after D1 |

## 6. Acceptance criteria

- Flag off → 503; invalid month (`2026-13`) → 400; an actor without any section permission → 403.
- An actor with only `inventory:stock:read` gets only `sections:['inventory']`.
- Services with blank child counts are counted under `blank`, not as zero.
- Only approved receipts add to `approvedTotal`.
- No response field contains a person's name, contact, date of birth, address or coordinates (test: a deep scan of the JSON for fixture names and coordinates).

## 7. Decisions that wait for the user (P8)

| ID | Question | Proposal |
| --- | --- | --- |
| D1 | Consolidated report across ABC Movement and the Yayasan: who may read it? | A new permission `reports:consolidated:read`, given only to roles that the user names. Not in 5A-1. |
| D2 | Volunteer participation counts (no names): which role may see them? This is volunteer data (personal-data decision). | `volunteers:read` at organization scope; counts only. |
| D3 | Office attendance in the report: counts only, without per-person rows. Is that enough, or does the supervisor need rows per staff member? Staff data (personal-data decision). | Counts only. Per-person rows stay in `msa-office.html#tinjau`. |
| D4 | Should the `leader` role get a new permission `reports:organization:read` that opens every section as counts only? | Yes, because the brief gives the leader "Operational summary" and "Approved financial reporting". |
| D5 | XLSX export of the report. | Later, after the JSON/UI version is used. |

## 8. 5A-1 as built (16 December 2026)

- `GET /api/stage9a/organizations/:org/reports?month=YYYY-MM`, module `backend/msa-org-reports.mjs`, flag `ABC_MSA_ORG_REPORTS`.
- Built sections: `services` (from the 2H-c recap rows of that month: `{count,imported,byProgram:[{name,count}],children,adults}`), `receipts` (`{approved,approvedTotal,waiting,rejected}` by `purchaseDate`), `cash` (`{funds,in,out}`: ledger entries in the month with an amount above 0). The finance section of §3 is split into `receipts` and `cash` because they have different permissions.
- K76: the source module has the last word. When its `list()` refuses with 403 (for example `events:read` without a core membership), the section is left out; any other error fails the report. A switched-off module (503) is also left out. An actor with none of the section permissions gets 403.
- Finding: the `org-manager` role has no `events:read`, so its report has no `services` section; supervisors and staff with a core membership read it. This follows the existing role catalog; no role was changed.
- 5A-1b `inventory` (built): `{pairs,movements,byUnit:[{unit,received{purchased,donated,transferred,other},issued{distribute,dispose,transfer,loan,other},adjustments{in,out},loanReturns}]}`. Source: new stock filter `GET inventory-stock?month=YYYY-MM` alone → `{organizationReport}`, org-level `inventory:stock:read` (a custodian with location scope gets 403, so the section is left out), behind `ABC_MSA_INVENTORY_REPORTS`. It reads each item-location pair's movements with a range on `at` inside that pair's collection, so it needs no collection-group index (production indexes unchanged). Limits: 1000 pairs and 2000 movements per report (409 past that). The movement classification is shared with the per-pair report (`movementKind`).
- K77: a 503 from a source module (a report flag is off) also leaves the section out.
- Not in this version: loans opened/closed, lost/damaged units and approved stocktakes as separate counts (their movements already show in `issued.loan`, `loanReturns` and `adjustments`); `volunteers`/`office` (P8 D2/D3); UI (5A-3).
- 5A-3 UI (built): `msa-reports.html`/`msa-reports.js`/`ui/msa-reports.css`. Month picker (`#rp-month`, `#rp-form`), one card per returned section (`[data-section]`), label/value rows, a "Cetak" button (`[data-act=print]`) with print CSS that hides the form and navigation. Menu entry "Laporan" in the Kantor group, only with `ABC_MSA_ORG_REPORTS` and one of the section permissions (K78). Blank child/adult counts show "(n pelayanan belum diisi)".

## 9. Design for the user's answers of 16 December (D2, D3, D4), not built yet

**D4: `reports:organization:read` for the leader role.** This is a high-risk change to the authorization catalog. Before the merge, a read-only collaborator from another provider reviews the plan and the diff (AGENTS.md, "Collaborator rules").
- `backend/msa-authz.mjs`: add `'reports:organization:read':['organization']` to the active permission list, and add it to the `leader` role. Do not give it to any other built-in role.
- The report must not reuse the modules' `list()` for a leader: `list()` returns rows (names, vendors, borrowers), and a leader may get counts only. Each source module gets a new `aggregate(actor,org,{month})` function. It returns the same counts as the report section today. It is allowed when the actor holds the module's own read permission (as today) **or** `reports:organization:read`. It never returns rows.
- `backend/msa-org-reports.mjs` calls `aggregate()` instead of `list()` and adds `reports:organization:read` to the section permission check (any section permission, or the new one, opens the report).
- Modules: recap (services), finance receipts, finance cash, inventory stock (`orgMonth` already returns counts only), office attendance (D3), volunteers (D2).
- Tests: a leader account gets every section and no field that holds a name; a leader still gets 403 from each module's `list()`; the other roles behave as today.

**D2: `volunteers` section.** Source: `msaAssignments` of type `event-team` and `event-division` whose event starts in the month, at organization scope. Counts: `distinct` (distinct uids) and `slots` (assignments). Read permission: `volunteers:read` (or `reports:organization:read`). No names, no uids in the response.

**D3: `office` section.** Source: office attendance records of the month (4D). Counts: `daysWithCheckIn` (distinct date values with a check-in, all staff together), `corrections` and `leave` by status (`submitted/approved/rejected`). Read permission: `office:attendance:review` (or `reports:organization:read`). No coordinates, no uids, no per-person rows.

**Order of work:** D2 and D3 first (each a new aggregate in its module plus the section; low risk), then D4 (catalog change, collaborator review of the plan and the diff, then the `aggregate()` switch for every module).

## 10. D2/D3 as built (16 December 2026)

- `volunteers` section: `msa-volunteers.mjs` `aggregate(actor,org,{month})` with `volunteers:read`. Counts `event-team` and `event-division` assignments (not `revoked`) whose event `startDate` falls in the month: `{distinct,slots,events}`. Limits (26 December 2026): 200 assignments per service and 5,000 services per organization (409 past it); no limit on assignments per organization.
- `office` section: `msa-office-attendance.mjs` `attendance.aggregate(actor,org,{month})` with `office:attendance:review`, range on `date` (single field, no new index), limit 5000. Returns `{daysWithCheckIn,checkIns,present,review,corrections,leave}`; the last three are `{review,accepted,rejected}` (the module's own status names, not the "submitted/approved" wording of §3).
- Neither returns a uid, name or coordinate (emulator test scans the JSON for them). The menu entry "Laporan" also opens for `volunteers:read` and `office:attendance:review`.
- Test change (old → new): older section assertions compare the list without `volunteers`, because `org-manager` now also gets that section; the Chrome card order is `['volunteers','cash','inventory']`.

## 11. D4 as built (16 December 2026)

- `reports:organization:read` (organization scope) is active and given to the built-in `leader` role only; the platform superadmin holds it like every active permission. Label and custom-role hint added.
- Every report section now reads through a module `aggregate(actor,org,{month})` that returns counts only. Each accepts the module's own read permission or `reports:organization:read`; no module `list()`/export accepts the new permission.
  - `recap.aggregate`: ordinary readers keep the `readableRows()` scope (re-checked after reads); the report permission counts every event of the organization.
  - `financeReceipts.aggregate`: range on `purchaseDate`, limit 2000, `stored()` validation. `financeCash.aggregate`: at most 2000 funds (`storedFund()` validation) and 2000 entries in the Jakarta month bounds.
  - `inventoryStock.aggregate`: separate entry, behind `ABC_MSA_INVENTORY_REPORTS`; `list({month})` still needs `inventory:stock:read`.
  - Volunteers and office aggregates accept the report permission too; office re-checks permission after reads.
- `msa-org-reports.mjs` no longer reads through `list()`; the old counting code moved into the modules.
- Review: a read-only Codex collaborator checked the plan and the diff. Plan findings (separate inventory entry, recap scope, menu and admission) and diff findings (re-check after reads in recap and office, stored-row validation in finance, fund limit back to 2000) are handled.
- Leader view: services (with program names), receipts (approved count and total), cash in/out, inventory totals, volunteers and office counts. No vendor, purchaser, event, person or location rows (emulator test scans the JSON). Leaders still get 403 from receipts, cash, recap, volunteers and stock lists, and from another organization's report.

## 12. D1 and D5 as built (user decision 17 December 2026)

- **D1, decision:** no new permission. The report page offers "Gabungan semua organisasi" when the account lists two or more active organizations that show the Laporan module. The page reads each organization's report with that organization's header (`msaFetch(...,{organization})`; the portal and the report route check it as before), and leaves out, by name, an organization that answers 403.
  - Added together: services (counts, children/adults, per program by name) and inventory (per unit; different units are never added).
  - Per organization: receipts and cash (separate legal entities, so money is never added across organizations), volunteers and office attendance (one person can serve in both, so distinct counts do not add).
- **D5, decision: now.** "Unduh XLSX" builds the workbook in the browser from the rows on screen (`buildWorkbook` from `xlsx.js`, now served as a static file; no new dependency and no new endpoint). Same permission as the report, nothing extra is fetched. Numbers are numeric cells; mixed values stay text.

## 13. Single organization and new breakdowns (user decision 18 December 2026)

Source: [rencana satu organisasi](../status/2026-12-18-claude-rencana-satu-organisasi.md). The office works as one organization: services, inventory and staff are shared. Money stays separate per legal entity (ABC Movement, Yayasan ABC).

- **One organization in the pilot.** The D1 combined view (§12) appears only when an account lists two or more organizations. With one organization it is not shown. D1 stays in the code for data that still has two organizations; mapping two organizations into one is a data migration and waits for the user (decision O4).
- **Finance per legal entity** (Paket 2, flag `ABC_MSA_FINANCE_ENTITIES`, off). When the flag is on, `receipts` and `cash` carry `byEntity:{'abc-movement'|'yayasan-abc'|'unrecorded':{...}}` with the same counts as the section totals. The page then shows one block per legal entity and no sum across entities. Rows from before the flag count as `unrecorded` ("Badan hukum belum dicatat").
- **Services per content type** (Paket 4, flag `ABC_MSA_EVENT_CONTENT_TYPE`, off). When the flag is on, `services` carries `byContentType:{kristen,umum,unrecorded}` (service counts; keys with 0 are left out). Imported rows and services without a content type count as `unrecorded` ("Belum dipilih").
- **Purchases per funding source** (Paket 3, flag `ABC_MSA_INVENTORY_FUNDING`, off). When the flag is on, `inventory.byUnit[].funding:{hibah,operasional,donasi,unrecorded}` gives the purchased quantity per funding source.
- **Combined view and XLSX.** `plus()` in `msa-reports.js` adds nested objects key by key, so `byContentType` and `funding` add up across organizations like the other counts. `byEntity` belongs to the finance sections, which are never added across organizations. The XLSX export reads the rows on screen, so the new blocks are in the file too.
- **Privacy.** The new fields are fixed enum keys with counts or quantities. They hold no names, vendors, grant documents or people.
- **Turning on in the pilot** waits for the user (decision O2). Recommendation: turn on the three flags together, then check one sample month by hand.
- **Tests:** `msa-finance-cash` (`byEntity` for receipts and cash), `msa-org-reports` (`byContentType` with the flag on, absent with the flag off), `msa-inventory-stock` (`funding` per unit).
