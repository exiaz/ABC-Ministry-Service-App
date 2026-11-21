# Scan 2B "Event diperluas" (read-only) — Claude Haiku

Agent: Claude Haiku 5.5 (scan worker) · Branch: development · Date: 2026-11-21 · Status: SCAN DONE; no code changed; no tests run (read-only scan, no test needed).

Scope: requirements and code map for package 2B (`docs/msa-plan/SPEC-fase2.md` §3 2B, §5 row 4). Citations are `file:line`.

## 1. Requirements

**Spec 2B** (`docs/msa-plan/SPEC-fase2.md:64-68`): event form gets Mitra (pick from directory or "Tanpa mitra"), Kontak mitra (only if permitted), Tema, Cerita panggung boneka (many, from catalogue), Jenis kegiatan, Target peserta; after service: peserta anak/dewasa aktual, Evaluasi, Tindak lanjut, Dokumentasi. Team size is read-only from assignments (2C), not typed. Catalogue page `msa-stories.html`: list, add, archive. "Field baru opsional dan aditif."

**Event fields** (`SPEC-fase2.md:43`): `partnerId?`, `partnerContactId?` (reference only), `partnerSnapshot{name}`, `theme?`, `storyIds[]`, `activityType?`, `targetChildren?`, `targetAdults?`, `childrenServed?`, `adultsServed?` (empty ≠ zero), `teamSize` (computed), `notes?`, `evaluation?`, `followUp?`, `documentationUrl?`, `timeNotes?`.

**Story catalogue** (`SPEC-fase2.md:42`): `msaStories/{storyId}`: `organizationId`, `title`, `theme?`, `audience: children|family|adult`, `language`, `durationMinutes?`, `format`, `equipmentNote?`, `status`, `revision`. Permission `stories:read`/`stories:write`, scope organization (`SPEC-fase2.md:23`).

**Rules** (`SPEC-fase2.md:8-12, 51-54`): new checks go through `msa-authz` (`evaluate` + `loadSnapshot`); partner snapshot name stored, contacts not snapshotted; IDs stable, archive not delete; no child identity data (aggregate counts only); mutation pattern: `expectedRevision`, `requestId`, audit.

**Mockup M2** (`docs/msa-plan/mockup/M2-mitra-event.md:18-22`): Layar C (event form extension) and Layar D (stories catalogue). Chips for stories; "Tim: 6 orang dari penugasan" read-only.

**UI spec mapping** (`docs/ui-overhaul/SPEC-M2-M3.md:24-25`): M2C = event form (`msa-events`) additive sections; M2D = `msa-stories.html`. Also `SPEC-M2-M3.md:43` says the M2C/M2D fields are additive.

**Sheets schema** (`docs/msa-plan/schema-sheets-v1.md:26-31, 35-41, 56-58`): `partner_name` (non-private), `partner_contact` = **text privat**, `location`, `theme`, `puppet_story`, `activity_type`, `children_count`/`adults_count` (actual, blank ≠ 0), `documentation_url`, `notes`, `time_notes`, `target_children`/`target_adults`, `evaluation`.

**Mockup decision status**: `docs/msa-plan/mockup/M2-mitra-event.md:31` still says `Varian terpilih: _(belum)_`. The only recorded choice is M2A variant 1 (kartu): `docs/ui-overhaul/PLAN-M2-M3-ATT.md:38` and `SPEC-M2-M3.md:7`. **No recorded user choice for M2C/M2D variants found.** The UI spec treats them as the baseline.

## 2. Current code: what exists vs missing

Event module (`backend/msa-events.mjs`, 144 lines; last touched `872f5b0` for PIC program access, `7c3848b` for PIC name):

| Item | Status | Where |
|---|---|---|
| Input allowlist | only `name,startDate,startTime,timezone,venue,picMembershipId,programId` | `msa-events.mjs:17` |
| Validation | `clean()` for strings, timezone list, programId id regex | `:9-10, :18` |
| Stored fields returned from `eventInput` | only the 8 above + `startAt` | `:20` |
| Public view | fixed list; no 2B fields | `:24` (`view`) |
| Save | `next={...old,...fields}` → only allowlisted fields change; old extra fields survive by spread | `:137` |
| Audit | full `previous`/`next` written to `msaEventAudit` | `:140` |
| `partnerId` | **read but never written**: `msa-partners.mjs:29` (contact access check), `:75`, `:84` (history). The 2B writer is missing. | `backend/msa-partners.mjs` |
| `partnerSnapshot`, `theme`, `storyIds`, `activityType`, targets, served counts, `evaluation`, `followUp`, `notes`, `documentationUrl`, `timeNotes`, `teamSize` | **missing** in `eventInput`, `view`, form | — |

Partners (2A, `backend/msa-partners.mjs`, commit `82a9929`):
- Kinds: `:7` (5 fixed IDs, labels Gereja/Sekolah/Yayasan/Komunitas/Lainnya).
- Partner view: `:13`. Contact view includes `whatsapp`/`email`: `:14`.
- Contact access with event scope: `:22-33` (`eventId`+`partnerId`, `event.partnerId===partnerId` required).
- Partner history from `msaServiceEvents` by `partnerId`: `:75-84` (event view = id/name/startDate/status only: `:15`).

Calendar and export:
- `backend/msa-calendar.mjs:70` re-validates through `eventInput` with a fixed key list (truncated in the grep; re-check the list before adding fields). Publish path: `:57+`.
- `backend/msa-calendar-export.mjs:15` `manualCalendarExport` (ICS): not read in full; **must not** include partner contact, evaluation, notes, or counts.
- Sheet templates: `backend/msa-sheet-templates.mjs:5` `historyHeaders` **already** lists 2B columns (`Mitra / yang mengundang`, `PIC mitra (kontak)`, `Tema`, `Cerita panggung boneka`, `Jenis kegiatan`, `Tim`, `Jumlah tim`, `Peserta anak`, `Peserta dewasa`, `Dokumentasi`, `Catatan`, `ID event MSA`, `Keterangan jam`). Export side is ready; the data model is not.
- `backend/msa-xlsx.mjs`: not checked in detail.

Authz (`backend/msa-authz.mjs`):
- `partners:*`, `partner-contact:read`, `team:read`, `divisions:manage` are in the active catalogue (`:23-25`).
- `stories:*` is **absent** from both the active and planned lists (grep: no hit). Needs an entry (`SPEC-fase2.md:23` says it is new in 2B).
- Roles: `org-manager` `:41`, `supervisor` `:43`, `staff` `:44` have partner and team permissions. **Stories permissions are not granted to any role.** Volunteer gets none (correct per SPEC §1).

UI:
- `msa-events.js:46-49` fills the form from the row. `:57` renders detail. `:102` calendar detail. No partner, theme, story or evaluation fields.
- `msa-events.html` is a 27-line shell. No `msa-stories.*` exists.

Tests present: `tests/msa-events.test.mjs` (26 lines, thin), `tests/msa-partners.test.mjs` (127 lines; event fixtures with `partnerId` at `:40, :99-100`), `tests/msa-sheet-templates.test.mjs`, `tests/msa-calendar.test.mjs`, `tests/msa-calendar-export.test.mjs`.

## 3. Privacy and authz

- **Partner contact** (`whatsapp`, `email`, name, role): private (`schema-sheets-v1.md:27`; `SPEC-fase2.md:11, 22`). Readable only with `partner-contact:read`; `event-pic` only for its own event's partner (`msa-partners.mjs:22-33`). The 2B event form must send only `partnerContactId` (a reference). Contact details must not be stored in the event or snapshotted.
- **Partner name** (`partnerSnapshot.name`): organization data, not private. Written at save time.
- **Children/adult counts**: aggregate, not identity (`SPEC-fase2.md:12`). Blank ≠ 0 must survive the write path.
- **Evaluation, follow-up, notes, documentation URL**: not classified private in the spec. Treat as internal to editors (`events:edit`) and assume **not** visible to calendar-only readers (`events:calendar:read`, `msa-events.mjs:7`) until the user decides.
- **Calendar-only readers**: `view()` is a shared projection (`msa-events.mjs:24`) used by `detail` and `list` (`:117, :122`). Adding 2B fields to `view()` would expose them to every reader of `list`/`detail`. Needs a separate projection or a permission check per field group. `calendar.mjs` reads from the same events; check whether it uses `view()`.
- **PIC program path** (commit `872f5b0`): `access()` `:68-84`, `programAccess` `:48-55`, `save` `:124-140`, `list` scope `:115-117`. 2B must add fields only inside `eventInput`/`view`/`save` and must not change the `ctx`/`eventResource`/`moved` flow.
- **Team size**: computed from `msaAssignments` (2C) with the same `team:read` gate (`msa-authz.mjs:25`). Do not let event readers infer assignment names.

## 4. Dependencies, decisions, infrastructure

Not built (2B depends on these):
1. **Story catalogue**: `msaStories` collection, `stories:*` permissions, role grants, route, page. Nothing exists.
2. **Partner directory selection**: 2A exists (`msa-partners.mjs`, route `msa-route.mjs:16`). The event form needs a partner list endpoint (may reuse `list`).
3. **Event fields**: writers and view for `partnerId` and all 2B fields.

Infrastructure: **none new needed.** `documentationUrl` is a URL string (no upload; `schema-sheets-v1.md:37`). No Storage, billing, or new service. Stays inside the Firestore emulator model.

Product questions for the user before code:
1. **M2C/M2D variant**: no recorded choice (`M2-mitra-event.md:31` = `_(belum)_`). Confirm the baseline in `SPEC-M2-M3.md:24-25`.
2. **Visibility** of `evaluation`, `followUp`, `notes`, `documentationUrl` for calendar-only readers and volunteers.
3. **Who may read/write stories**: `stories:read` for staff only, or also supervisor and org-manager (SPEC §1 says `org-manager`, `supervisor`, `staff` get read+write; confirm).
4. **Partner rename**: keep old `partnerSnapshot.name` on existing events (SPEC says yes; confirm no re-snapshot on edit).
5. **Story reference integrity**: must `storyIds` point to active stories only, or may archived stories stay on old events? (SPEC §2 "arsip, bukan hapus" implies archived stays.)
6. **Teams before 2C team data**: `teamSize` = 0 when no assignments, or hidden? (SPEC "kosong ≠ nol" applies to served counts only.)

## 5. Proposed split (disjoint files)

| Batch | Scope | Files | Size | Tests |
|---|---|---|---|---|
| B1 backend fields | `eventInput` (allowlist + validation + nullable counts), `partnerSnapshot` from `msaPartners` on save, `partnerId`/`partnerContactId` checks (contact must belong to the partner), `view` split into editor vs calendar projection | `backend/msa-events.mjs`, `backend/msa-calendar.mjs` (only if it uses `view`/`eventInput` keys) | M | extend `tests/msa-events.test.mjs`; `node --test tests/msa-partners.test.mjs tests/msa-calendar.test.mjs tests/msa-calendar-export.test.mjs` |
| B2 story catalogue | `msaStories` module + route + authz entries (`stories:read/write` in `msa-authz.mjs`, role grants) | new `backend/msa-stories.mjs`, route in `backend/msa-route.mjs`, `backend/msa-authz.mjs` (shared, high-risk; check owner) | M–L | new `tests/msa-stories.test.mjs`; authz catalogue tests; `node --test` on authz suites |
| B3 UI | Event form sections (Mitra, Kontak, Tema, Cerita chips, Jenis, Target, Setelah pelayanan, Tim read-only); `msa-stories.html/js` | `msa-events.js`, `msa-events.html`, new `msa-stories.html/js`, CSS only in existing shell files | M | no unit test for DOM; browser test needs user approval (out of scope here) |

Sequencing: B1 and B2 can run in parallel (B1 touches events only; B2 touches authz and roles; `storyIds` shape check in B1 can use a string-array rule; existence check after B2). B3 after both. Do not start B3 before the API contracts are final.

Sibling overlap: `docs/status/2026-11-21-claude-haiku-scan-2d.md` also lists 2B overlap (its item 4). The orchestrator should reconcile before briefing workers.

Verification proposed for the whole package: flag off/on (`ABC_MSA_STAGE9A`, `ABC_MSA_AUTHZ`, `ABC_MSA_AUTHZ_M3`) per SPEC §4; emulator and browser tests are not run by this scan.

## Kontrak yang berubah

None. This is a scan; no code, schema, route or contract was changed.

## Kebutuhan integrasi

- Orchestrator decides the M2C/M2D baseline and the visibility questions in §4 before B1/B2 briefs.
- B2 changes `backend/msa-authz.mjs` (shared authz): integrator must check file ownership (`docs/agents/KOLABORASI.md`).
- Sibling 2D scan overlap (see §5).

## Serah terima

- Report only. Next: orchestrator picks questions (§4), then the three batches (§5).
- Not verified: `msa-calendar.mjs` key list at `:70` (truncated in grep), `msa-calendar-export.mjs` full body, `msa-xlsx.mjs`, `msa-core.mjs` `coreMutationInput` behavior on unknown keys. Re-check these before writing B1.
