# Specification 2F: Rundown (Master and Field)

From: Claude (orchestrator) · Date: 27 November 2026 · Status: **SPECIFICATION / PLANNED**. This is not permission to implement; each package still needs user approval and a worker choice.
Sources: `MSA_PRODUCT_VISION.md` §5; grand plan §4 (2F, 2H); mockup brief `docs/msa-plan/mockup/M5-rundown-rekap-impor.md` (section 2.1 records the user's sheet flow); ADR-001 §3, §6, §12; `SPEC-fase2.md` §0 (binding rules).
UI text below in quotation marks is Indonesian and final unless a mockup review changes it.

## 0. Decisions (user, 27 November 2026)

| # | Decision |
|---|---|
| D1 | **Publish:** supervisor and org-manager. The event PIC edits and does not publish. |
| D2 | **Approve an item in the meeting:** every user who can edit the rundown. The server records who approved and when. |
| D3 | **Variants:** B2 meeting table on wide screens and B1 item list on phones; Field E1, share screen E3, now/next E2. |
| D4 | **Other defaults from brief section 4 apply:** several PIC entries per item (team member or free label, never matched to an account by name); staff who can edit the event can edit the rundown; Draf/Terbit in MSA, FINAL only in XLSX; Field opens only after sign-in and only for an assigned event, no guest link; groups and mentors are typed labels; evaluation per aspect lives in the rundown and the 2B fields stay the recap summary; copy from a previous service keeps people by default and resets every approval; only a published Field can be shared. |

Orchestrator decisions (change them before 2F-2 if the user disagrees):
- Saving or changing a rundown template needs `rundown:publish` at organization scope (same people as D1). Using a template needs `rundown:edit` on the target event.
- Import (2G) and the history recap (2H-c) are not part of 2F.

## 1. Binding rules

- All rules of `SPEC-fase2.md` §0 apply: checks only through `msa-authz` (`evaluate` + `loadSnapshot`); new modules live only with `ABC_MSA_AUTHZ=1`, `ABC_MSA_AUTHZ_M3=1` and a `test-` root until Production Readiness; mutation pattern `expectedRevision` + `requestId` receipt + audit in the same transaction + authorization checked again right before the write.
- A rundown belongs to one event (`msaServiceEvents`). Theme, partner, PIC, start date and start time are read from the event; the rundown never stores a second copy.
- A rundown **item is not an attendance session**. No 2F path reads or writes `serviceSessions`, attendance batches, Mentor assignments or student data. Group and mentor names in the rundown are labels only.
- No child data. Brief, detail and notes are free text: the share screen asks the user to confirm that it holds no child name (D4); the server does not scan text.
- Free text limits: agenda 80, detail 1000, brief 500, cue 200, needs 300, support 200, PIC label 80, header notes 300. Control characters other than line breaks are rejected (same rule as `extraInput` in `backend/msa-events.mjs`).

## 2. Permissions (ADR §3)

Activate the planned entries in `backend/msa-authz.mjs` (`planned` → `active`, scope `event`; organization and program scope also allowed for role grants):

| Permission | Allows |
|---|---|
| `rundown:read` | Read the **published** version and the Field of that event. |
| `rundown:edit` | Read and save the **draft**, approve or skip items, use a template, copy from a previous service, restore a version into the draft. |
| `rundown:publish` | Publish a version. At organization scope: also save and change templates. |

Role and assignment grants:

| Holder | Grant |
|---|---|
| `org-manager` | `rundown:read`, `rundown:edit`, `rundown:publish` |
| `supervisor` | `rundown:read`, `rundown:edit`, `rundown:publish` |
| `staff` | `rundown:read`, `rundown:edit` |
| `event-pic` assignment | `rundown:read`, `rundown:edit` (ADR row already has edit; add read) |
| `event-team`, `event-division` assignments | `rundown:read` (already in the ADR) |
| `leader`, `org-viewer`, `volunteer` roles | none |

Add labels to `backend/msa-access.mjs` ("Baca susunan acara", "Sunting susunan acara", "Terbitkan susunan acara" already exist; check them). Tests that assert the permission catalogue change with the same package (old → new noted).

## 3. Data model (Firestore, same namespace)

| Collection | Content |
|---|---|
| `msaRundowns/{eventId}` | The draft. `organizationId`, `eventId`, `header{verse?, notice?, departureTime? "HH:MM", departurePlace?, timekeeper?, documentation?}`, `prepUntilItemId` (item ID or `null` = no preparation block), `itemOrder[]` (item IDs), `items{itemId:{agenda, detail?, pics[{label, membershipId?}], support?, minutes (int 0..600 or null), needs?, brief?, briefAuto (bool), cue?, approval: pending|approved|skipped, approvedBy?, approvedAt?}}`, `groups[{id, name, mentor}]`, `supplies[{id, item, preparedBy?, ready (bool), broughtBy?}]`, `evaluation[{id, aspect, note?, followUp?}]`, `basedOn{type: blank|template|event, id?, version?}`, `publishedVersion` (int or `null`), `revision`, `createdAt/By`, `updatedAt/By`. |
| `msaRundownVersions/{eventId}__v{n}` | Frozen published version, written once with `tx.create`: the draft content at publish time plus computed `times`, `totals`, `checks`, `version`, `reason`, `publishedAt/By`. Never updated or deleted. |
| `msaRundownAudit/{uuid}` | Every save, publish and restore: `eventId`, `organizationId`, `operation`, `previousRevision`, `revision`, `actorUid`, `at`, `reason?`. Content diffs are not copied for evaluation text. |
| `msaRundownReceipts/{hash}` | Idempotency receipts, same pattern as stories. |
| `msaRundownTemplates/{templateId}` | `organizationId`, `programId?`, `name`, `version`, `items[{agenda, minutes, detail?, needs?, brief?, cue?}]`, `prepUntilIndex?`, `status: active|archived`, `revision`. A change makes `version + 1`; rundowns keep `basedOn.version`. |

Limits: 60 items, 30 groups, 60 supplies, 30 evaluation rows per rundown (the user's sheet holds 61 rows); over the limit gives 409. Item IDs are server-generated (`item-` + 16 hex) and never reused; `itemOrder` holds every live item exactly once.

## 4. Time and check rules (server computes; the client only shows)

1. Active items = items with `approval !== 'skipped'`, in `itemOrder`.
2. Preparation block = items up to and including `prepUntilItemId` (by position in `itemOrder`). Its clock starts at `header.departureTime`. With no departure time the preparation items have no time.
3. Service block = every later item. Its clock starts at the event `startTime`. Times are cumulative minutes in each block; an item with `minutes = null` has no end and breaks the chain after it ("Durasi kosong").
4. `totals.serviceMinutes` and `totals.end` count only the service block. Parallel classes are one Mentoring item, so they count once by design.
5. Item checks, in this order: "Dilewati", "Durasi kosong", "PIC belum diisi", else "OK". Rundown warnings: "Persiapan selesai HH.MM, melewati jam mulai pelayanan HH.MM" when the preparation end is after the event start; "Belum disetujui: N" counts active items with `approval = pending`.
6. Checks and pending approvals never block a draft save or a publish (the user's sheet publishes FINAL with open items). Publish shows them in the review screen.
7. Fixture (must give exactly these numbers): departure 10.30, start 11.00, preparation until Welcoming; items Persiapan Tim 15, Welcoming 15, Ice Breaker 10, PAW 10, Firman Tuhan 20, Activity 15, Mentoring 15, Ayat Hafalan 10, Birthday Party 5, Penutup 5 → service 90 minutes, end 12.30, Ice Breaker 11.00–11.10. Skip PAW → 80 minutes, end 12.20. Departure 10.45 → warning "Persiapan selesai 11.15".

## 5. API (under the existing Stage 9A prefix, same auth and flag gating as stories)

| Method and path | Permission | Behaviour |
|---|---|---|
| `GET /api/stage9a/organizations/{org}/events/{eventId}/rundown` | `rundown:edit` | Draft + computed times, checks, totals, `publishedVersion`. 404 when no rundown exists. |
| `POST …/rundown/create` | `rundown:edit` (+ `rundown:read` on the source event for a copy) | Body `source: {type: blank} | {type: template, id} | {type: event, eventId}`, `keepPeople` (default true), `requestId`. 409 when a rundown exists. A copy resets every `approval` to `pending`, clears `evaluation`, sets every `supplies.ready` to false, and with `keepPeople=false` also clears `pics`, `support`, `groups` mentors and supply people. Source must be in the same organization. |
| `POST …/rundown` | `rundown:edit` | Full replace of the draft with `expectedRevision`, `requestId`. Server stamps `approvedBy/At` on items whose approval changed to `approved`; client values for these fields are rejected. Stale revision → 409 with the current revision; the client keeps the user's input (no silent overwrite). |
| `POST …/rundown/publish` | `rundown:publish` | `expectedRevision`, `reason` (5–300), `confirmed:true`, `requestId`. Writes version `n+1` and audit. Cancelled event → 409. |
| `GET …/rundown/versions`, `GET …/rundown/versions/{n}` | `rundown:edit` | Version list and one frozen version. |
| `POST …/rundown/restore` | `rundown:edit` | `version`, `expectedRevision`, `requestId`, `reason`. Copies that version into the draft as a new revision; history stays. |
| `GET …/rundown/field` | `rundown:read` | Latest **published** version, Field projection only: header (event name, date, theme, verse, start, total, end, departure, PIC label, documentation, team labels), items without `skipped` with start, end, minutes, agenda, brief, PIC labels, cue. Never detail, support, needs, checks, approvals, supplies, evaluation, contacts. 404 when nothing is published. |
| `GET /api/stage9a/organizations/{org}/rundown-templates` | `rundown:edit` | Active templates of the organization. |
| `POST /api/stage9a/organizations/{org}/rundown-templates[/{id}]` | `rundown:publish` (organization scope) | Create from a draft (`fromEventId`) or change; server sanitizes: only agenda, minutes, detail, needs, brief, cue and the preparation boundary position are kept. |

The Mentoring brief: when `briefAuto = true` the server composes the brief from `groups` as "Name (mentor) | Name (mentor)" with two pairs per line; a typed brief sets `briefAuto = false`.

## 6. UI (from mockup M5 draft 2, chosen variants D3)

- **A** event detail card: states by permission and publish state; actions "Lanjutkan Master", "Buka Field versi N", "Bagikan Field ke grup".
- **B2** Master meeting table (≥1100 px wide): all columns; Field columns marked. **B1** item list on narrower screens: blocks "Persiapan" and "Pelayanan", control "Persiapan sampai", row actions drag, "Naik", "Turun", approve, skip, edit. **B3** tabs "Kelompok & mentor", "Barang", "Evaluasi". Conflict, offline, cancelled and denied states as in the mockup.
- **C** item sheet: "Masuk Field" (PIC entries, brief, cue) and "Hanya untuk rapat" (detail, support, needs, status); "Sisipkan butir di bawah", "Hapus butir…".
- **D** review and publish: changes against the published version, checks and pending approvals as warnings, reason, "Terbitkan versi N"; users without `rundown:publish` see "Penerbitan hanya untuk pengguna berwenang". Version history with "Lihat" and "Pulihkan versi ini".
- **E1** Field, **E2** now/next ("menurut jam perangkat"; changes no data), **E3** share: "Bagikan gambar" (PNG drawn on a canvas element in the browser, shared through `navigator.share` with a file where supported), "Unduh gambar", "Unduh PDF" (print CSS for A4 landscape through the browser print dialog), "Salin teks". The share buttons stay disabled until the child-name confirmation is ticked. No new npm dependency, no CDN.
- **F** create: "Salin dari pelayanan sebelumnya" first (with "Bawa PIC, pendukung, kelompok dan mentor", default on), templates, "Mulai kosong"; "Simpan sebagai template" lists what is removed.
- Navigation: entry from the event detail only; no new module tile in 2F.
- Pil components, 360 px first, no horizontal page overflow (B2 scrolls inside its own labelled region), touch targets ≥48 px, status always icon + text.

## 7. Work packages

| Package | Scope | Files (expected) | Depends on |
|---|---|---|---|
| 2F-1 Backend core | Permission activation and grants, `msaRundowns` draft read/save, time and check rules (§4) as a pure function with unit tests, publish, versions, restore, Field projection, routes, auth wiring | new `backend/msa-rundown.mjs`, `backend/msa-route.mjs`, `backend/msa-auth.mjs`, `backend/msa-authz.mjs`, `backend/msa-access.mjs`, new `tests/msa-rundown.test.mjs`, catalogue tests | — |
| 2F-2 Create and templates | `create` (blank, template, copy), templates list/save, sanitizing | `backend/msa-rundown.mjs`, `backend/msa-route.mjs`, tests | 2F-1 |
| 2F-3 UI Master | A card, B1, B2, B3, C, D | new `msa-rundown.html/js`, `msa-events.js` (card only), `admin-server.mjs` allowlist, CSS in existing shell files | 2F-1, 2F-2 contracts final |
| 2F-4 UI Field and share | E1, E2, E3, image and print | new `msa-rundown-field.html/js`, allowlist | 2F-1 |
| 2F-5 Verification | Emulator HTTP test and 360 px Chrome test behind a `stage3 --rundown` flag | new `tests/emulator/msa-rundown*.mjs`, `tests/stage3.mjs` | all |

Process per package, as in 2B: Haiku scan (read-only) → Sonnet worker (or Codex if the user chooses) → orchestrator diff review and tests → Haiku commit-only worker → push on user approval.

## 8. Acceptance tests

1. Fixture of §4.7 gives the exact times and totals; boundary moves change both blocks; skip removes the item from Field and from totals.
2. Reorder, save, reload: the same order on another client; `itemOrder` holds each live item once.
3. Two editors: the second save with a stale revision gets 409 and the draft is unchanged.
4. Approval: an editor approves; `approvedBy` is the server actor, not the client value.
5. Publish: supervisor and org-manager allowed; event PIC and staff denied with 403; checks and pending approvals do not block.
6. Draft isolation: `rundown:read` holders and the Field endpoint see only the published version; a draft change after publish is not visible until the next publish.
7. Restore makes a new draft revision; versions and audit stay.
8. Copy from a previous service resets approvals and evaluation; `keepPeople=false` clears people; another organization's event is refused.
9. Template save keeps only the allowed fields; editing a rundown does not change the template; a template change does not change existing rundowns.
10. No 2F endpoint returns partner contacts or student data; no 2F write touches attendance, Mentor or student collections (assert on the emulator).
11. Flags off or a non-`test-` root → 503, as for stories.
12. UI: 360 px and 1365 px without page overflow, share buttons disabled until the confirmation is ticked, draft preview not shareable.

## Kontrak yang berubah

None yet (specification only). 2F-1 adds routes and collections listed in §3 and §5.

## Kebutuhan integrasi

- `SPEC-fase2.md` line 5 points to this file.
- Production use needs the same Production Readiness gate as the other Fase 2 modules.

## Serah terima

Next step: user approval of package 2F-1 and the worker choice. A Haiku scan of the 2F-1 file set comes first.
