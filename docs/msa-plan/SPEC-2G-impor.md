# Specification 2G: history import from XLSX (Claude orchestrator draft)

Date: 4 December 2026 · Status: **SPECIFICATION / PLANNED**, not implemented. The user approved "next package" on 4 December 2026; this document is the first step (as 2F did). Each work package below still needs its own go-ahead and worker choice.

Sources: grand plan §4 (2G, "Struktur sumber 2G"), `KEPUTUSAN.md` (B1–B6, C1–C3), `schema-sheets-v1.md` (columns A:W, `riwayat-v2`), mockup `mockup/M5-rundown-rekap-impor.md` (screen H), `SPEC-fase2.md` §0 (rules), `backend/msa-events.mjs` (event model and validators).

## 1. Scope and hard limits

- Input: an uploaded XLSX file (no Google connection, no Drive API). Format `riwayat-v2` (columns A:W, one row per service) as the primary format. Legacy Natal tabs (v1 headers) are mapped with the column table of grand plan §4.
- Output: `msaServiceEvents` documents, flagged as imported (`importBatchId`, badge "Hasil impor"). No second event model.
- **Out of scope:** attendance and child data. A tab that looks like an attendance matrix (Name × date) is refused with: "Tab ini berisi daftar kehadiran anak dan tidak dapat diimpor." Real child data waits for the Production Readiness gate. Tests use fictional fixtures only.
- Namespace `test-*` and flags `ABC_MSA_AUTHZ=1` + `ABC_MSA_AUTHZ_M3=1` only, as every Phase 2 module (SPEC-fase2 §0). No production path.
- No new npm dependency. XLSX reading uses Node `zlib` plus a small ZIP/XML reader in `backend/` (the writer `backend/msa-xlsx.mjs` is write-only).
- Contact data (`partner_contact`, "CP Gereja") is imported only for a user holding `partner-contact:read`/write; it is never in logs, audit values or the error report.

## 2. Flow (three steps, nothing is written before step 3)

1. **Upload and parse** (`POST .../imports/preview`): size limit (proposed 5 MB), max 40 tabs, max 2000 rows per import. Output: tab list (name, hidden or not, detected kind, row count). Hidden tabs are "dilewati" by default and can be included manually. A tab is `riwayat`, `legacy-natal`, `matrix` (refused) or `unknown` (refused).
2. **Mapping and preview:** the user fixes organization and program once per tab (never inferred from the tab name; B3: Paskah may be its own program). Each row gets a status: `baru`, `duplikat`, `perlu-ditinjau`, `galat`. Partner name is matched against the directory 2A with a suggestion that a human confirms (no automatic match). PIC, Team and Mover stay as historical text until linked manually.
3. **Commit** (`POST .../imports/commit`): idempotent with `requestId` and the batch ID. Creates events for `baru` rows and for confirmed `perlu-ditinjau` rows. Writes one `msaImportBatches` document and one audit entry per batch (facts and counts, not row values).

## 3. Row rules

- Dates `dd/mm/yyyy` (text dates are previewed; an invalid or day-of-week mismatch is `perlu-ditinjau`). Empty date: row imported only as `perlu-ditinjau` with empty period (schema rule "tanggal belum pasti"). Estimated dates (B1, Bulak Oct 2025) carry a `dateEstimated` note.
- Period: derived with the schema-sheets rules (Natal `Natal YYYY`, Goes to School school year July–June (B4), others calendar year). The importer never repairs v1 periods silently.
- Participants: empty stays `null` (empty ≠ 0). Integers only, ≥0, ≤100000 (same validator as `eventInput`).
- Documentation URL: http/https only, ≤500 chars, no credentials (same validator). Stored as a link, never downloaded.
- Pojok Ceria monthly tabs split into two events per B5 (Taman Suroboyo, Taman Flora/Kebun Bibit); the split is a mapping option, not a guess.
- **Duplicate key** (grand plan): year + date + place, plus `event_id` when the file has one. A duplicate is shown in the preview and skipped by default; retry never creates a duplicate. Possible student duplicates (B6) are not relevant here (no child data).

## 4. Error report and rollback

- Error report: downloadable CSV of row number, tab, column, reason code. It contains no contact values and no names of children.
- **Rollback ("Batalkan impor ini"):** removes only events with the batch ID that are still unchanged (`revision` equals the import revision). Events edited after the import stay and are listed in the result. Rollback is itself audited. Event IDs are never reused.

## 5. Permissions (proposed; no permission exists yet, see M5 open question 5)

- Import and rollback: org-manager and Superadmin. Add `events:import` to the catalog of `msa-authz` through ADR-001's process; do not check roles inside the importer.
- Contact import additionally needs `partner-contact:write`.
- Preview shows only rows of organizations the actor may manage. Server rechecks authorization right before the write.

## 6. Work packages (proposed order, one writer per package)

| Package | Content | Owner (proposal) | Depends on |
|---|---|---|---|
| 2G-1 | XLSX reader (ZIP + sharedStrings + sheet XML, hidden-tab flag), unit tests with fictional fixtures built by `msa-xlsx.mjs` | Codex (backend) | — |
| 2G-2 | Parser and mapper: tab kinds, column mapping v2 + legacy Natal, row validation, period, duplicate key; pure functions plus tests | Codex | 2G-1 |
| 2G-3 | Preview and commit API, `msaImportBatches`, idempotency, audit, rollback, permission `events:import`, Firestore rules and emulator tests | Codex | 2G-2, ADR-001 permission note |
| 2G-4 | UI wizard (screen H of M5): upload, tab list, mapping, preview, result, error report; 360 px | Claude worker | 2G-3 |
| 2G-5 | Verification: `stage3`-style test (API + Chrome 360/1365), report with limits | Orchestrator | 2G-4 |

2H-c (recap view) starts after 2G-3.

## 7. Questions for the user before 2G-1

1. **C1 source:** the workbook "MSA – Riwayat Pelayanan" (21 columns) from C1 differs from the template `riwayat-v2` (23 columns, A:W). Which one is the real input? Proposal: accept `riwayat-v2` as the contract and treat the 21-column workbook as a mapping preset after the user shares its header row (headers only).
2. Is `events:import` for org-manager and Superadmin acceptable (section 5)?
3. Hidden tab "pelayanan 2023": skipped by default; do you know if it is a duplicate? (Open since 14 November.)
4. Limits (5 MB, 40 tabs, 2000 rows): acceptable?
5. Start 2G-1 now with Codex, or do you prefer another worker?

Production: NO-GO. This specification grants no implementation permission beyond the package the user names.
