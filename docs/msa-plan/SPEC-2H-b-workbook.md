# Specification 2H-b: per-service planning workbook export (Claude orchestrator)

Date: 6 December 2026 · Status: **SPECIFICATION / PLANNED**, not implemented.

User decision (6 December 2026): 2H-b = one filled planning workbook per service, exported from MSA. The multi-tab writer (`xlsx.js`) and the empty template (`templateSheets('planning')` in `backend/msa-sheet-templates.mjs`, commit `04a2fb7`) already exist. Sources: grand plan §2H, `docs/msa-plan/schema-sheets-v1.md`, `SPEC-2F-rundown.md` (D4: Draf/Terbit in MSA, FINAL only in XLSX), `KEPUTUSAN.md` C2 (MSA is the source of data; the workbook is output only; no import back in this package).

## 1. Rules

- Same gates as 2F rundown: `m3Enabled(root)` (AUTHZ + M3, `test-*`), `assertLocal()`.
- Source of the rundown: an actor with `rundown:edit` on the event gets the current **draft**; an actor with only `rundown:read` gets the latest **published version** (404 `Susunan acara belum terbit.` if none). An editor without any rundown yet still gets the workbook with event fields and an empty RUNDOWN.
- Status cell RINGKASAN B25 is always `DRAF` (FINAL is set by people in the XLSX only, D4).
- **Contacts never exported:** RINGKASAN B12 (`PIC mitra (kontak)`) stays blank. No phone numbers anywhere.
- TIM is filled only when the actor holds `team:read` on the event; otherwise TIM stays empty.
- The workbook keeps every template formula, validation and hidden DAFTAR tab, so it stays usable as the interim Sheets template. Template preset formulas in rows that hold no MSA data must be cleared where they would invent data (RUNDOWN B/F/N preset agendas, KELOMPOK preset class names).
- Read only. No write, no audit entry.

## 2. Cell mapping (template row/column numbers)

RINGKASAN (column B): 5 organization name · 6 program name · 8 event name · 9 date (date cell) · 10 start time (time cell) · 11 partner (`partnerSnapshot.name`) · 12 blank · 13 venue · 14 PIC (`picName`) · 15 timekeeper (rundown header) · 16 documentation person (rundown header; the documentation link is only in REKAP B13) · 17 theme · 19 verse (rundown header) · 21 departure place · 22 departure time (time cell) · 23/24 target children/adults · 25 `DRAF` · 26 event ID · 42 time zone (`event.timezone`) · 37 story names (active or archived `msaStories` of `storyIds`, joined `, `) · 38 activity type · 40 time notes. Rows 7, 29–34, 42–44 keep their formulas.

RUNDOWN (row 9 + index, in `itemOrder`): A order number · B agenda · C detail · D PIC labels joined `, ` · E support · F minutes · G needs · H cue · K brief · N status (`pending`→`Draf`, `approved`→`Disetujui`, `skipped`→`Dilewati`) · O item ID. I, J, M, R keep formulas. Rows after the last item: clear the preset formulas in A, B, F and N.
- Column S `PERSIAPAN` decides whether an item counts from B22 (departure) or B10 (service start). The template fills it with a formula (`Ya` for agenda `Persiapan Tim`, else `Tidak`). The export writes `Ya` or `Tidak` only where `prepUntilItemId` says something else than that formula, so the XLSX times agree with MSA and a later edit in the sheet still counts. `rundown-sheet.js` reads the column back (26 December 2026).

KELOMPOK (row 4 + index): B group name · C mentor. Rows 4–7 without a group: clear the Pojok Ceria preset formula in B.

TIM (row 4 + index, only with `team:read`): B name (account `fullName`, else username, else `Anggota` + 8 chars) · C assignment type label · E blank · F assignment ID. Active event-level assignments only (same rule as `teamSizes` in `msa-events.mjs`).

KEBUTUHAN (row 4 + index, rundown `supplies`): B item · F `preparedBy` · G `Disiapkan` when `ready`, else `Belum` · H supply ID · I `broughtBy`. C, D, E blank.

REKAP (column B): 5 children served · 6 adults served · 11 general evaluation (`event.evaluation`, then rundown `evaluation` lines `aspect: note`) · 12 follow-up (`event.followUp`, then rundown `followUp` lines) · 13 documentation URL. Blank stays blank (never 0).

ANGGARAN, SESI-related cells, sub-theme (B18) and objective (B20): blank.

## 3. API

`GET /api/stage9a/organizations/:org/events/:eventId/rundown/workbook` → `perencanaan-<eventId>.xlsx` via `sendWorkbook`. 403 without `rundown:read`; 404 unknown event; 503 gate off. No query parameters.

## 4. Work packages

| Package | Content | Owner |
|---|---|---|
| 2H-b-1 | Pure builder `planningWorkbook(data)` in `backend/msa-sheet-templates.mjs`; `workbook(actor,org,eventId)` in `createMsaRundown`; route action `workbook`; `tests/msa-event-workbook.test.mjs` | Claude worker |
| 2H-b-2 | Button "Unduh workbook (XLSX)" on the rundown Master page with the note "Kontak mitra tidak ikut diekspor."; browser smoke; emulator HTTP + Chrome; `--workbook` in `tests/stage3.mjs` | Claude worker |

## 5. Acceptance

- Editor: draft items, groups, supplies and event fields appear in the right cells; status `DRAF`; B12 blank; no contact string or phone in the file.
- Reader (`rundown:read` only): published version; draft-only changes absent; no TIM without `team:read`.
- No invented preset agendas or class names in rows without MSA data.
- Formulas kept: RINGKASAN B29 and RUNDOWN I9 still hold formulas.
- 403 / 404 / 503 paths.
