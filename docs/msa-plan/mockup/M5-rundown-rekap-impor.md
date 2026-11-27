# Mockup brief M5 — Rundown (Master/Field), history recap, Sheets import

From: Claude (orchestrator) · For: an Artifact mockup session (the user brings this file) · Date: 22 November 2026 · Packages: 2F, 2G, 2H-c
Status: MOCKUP DRAFT 2 made 22 November 2026, aligned with the user's MASTER and FIELD sheets (private canvas: https://claude.ai/artifact/AR96tcUg6BFHqbf88j8Nus), no variant chosen. This brief does not give permission to implement.
Sources: `MSA_PRODUCT_VISION.md` §5 and §8, grand plan §4 (2F, 2G, 2H), `schema-sheets-v1.md` (MASTER/FIELD profile), ADR-001, `docs/ui-overhaul/BRIEF.md` §3.

This file is in English (project language rule). All text inside the mockup is **Indonesian**. Strings in quotation marks below are the proposed UI text.

## 1. General rules

- Use fictional data only: "Yayasan Contoh", "ABC Contoh", "SD Contoh Satu", "GBI Contoh". No child data. No real names, phone numbers, schools, dates or themes from the source workbooks.
- Required widths: **360 px** and **1365 px** (768 optional). No horizontal page overflow. Only the wide recap table may scroll, inside its own labelled container.
- Touch targets ≥48 px, WCAG AA contrast, visible focus ring (blue with a white gap), labels always visible, one primary action per screen, `prefers-reduced-motion`. Status is icon + text, never color only.
- The mockup must not imply a permission or data that the server does not send.
- Required states per screen: empty, loading, error, denied, success, and the special states listed below. "Saved" appears only after the server confirms.
- Make 2–3 variants for screens B and E. One variant is enough for the others.
- Words to keep apart: a **butir** (rundown item) is not a "sesi absensi". Moving an item never creates or moves an attendance session.

### Visual system (Pil)

White canvas, capsule shapes, one red focus card per screen, readable type.

| Token | Value | Use |
|---|---|---|
| primary / hover | `#c81e1e` / `#a31717` | Main action, focus card |
| ink / muted | `#231f20` / `#5c5350` | Text |
| surface soft | `#f6f6f6` | Cards, rows, inputs |
| yellow | `#f8ed32` | Active tab, highlight; ink text on top, never a text color |
| blue / blue text | `#64a4d9` / `#1d5f99` | "Terbit" badge, focus ring; only the second value may be text |
| blue pale / line / control border | `#dae9f6` / `#e8eaec` / `#857a76` | Badge fill, divider, control edge |

Fonts: Baloo 2 (headings) and Nunito Sans (text). Sizes: 48, 32, 28, 24, 20, 16, 14, 12 only. Radius: 999 controls, 32 tiles, 40 large cards and sheet tops. Spacing: multiples of 4, 24 px screen side. No cream background. Mobile navigation: floating white pill, center button "Buat pelayanan"; on an editor screen the bottom action bar replaces the navigation.

## 2. Facts that limit the design

### 2.1 The user's flow (read from the workbook on 22 November 2026, read only)

Source: "Bible Max ABC Goes to School", MASTER tab gid `906308228` and FIELD tab gid `1511138191`. Only structure and formulas are recorded here; people, school names and themes are not copied.

1. **Master** is written in the team meeting. **Field** is the short version that is shared in the team group (user statement, 22 November 2026).
2. **Start:** duplicate the previous Master, then Field. Field reads one Master (cell J2) and follows it.
3. **Header:** date, school, document status (DRAFT/FINAL), theme, verse, service start, departure, PIC, timekeeper, documentation, team members, and a "Perhatikan" note.
4. **Two clocks.** "Prepare sampai" (S3) names one agenda item. Items up to and including it run from the departure time. Items after it run from the service start. Total and end time count only the second block. In the sample, Welcoming is the last preparation item.
5. **Item columns:** number (automatic), agenda, breakdown, PIC, support, minutes, needs, field cue, start and end (automatic), session brief, automatic check, meeting status.
6. **Automatic check (per item):** "OK", "Durasi kosong", "PIC belum diisi", "Dilewati", "Cek batas prepare". A separate line warns when preparation ends after the service start.
7. **Meeting status (per item):** Approved, Skip or empty. It is separate from the automatic check. The meeting panel shows the count to check, total and end, and "Belum disetujui: N".
8. **FINAL does not need zero open items:** the sample is FINAL with one item not approved. MSA warns and does not block.
9. **Field columns:** start, end, minutes, agenda, session brief, PIC, cue. Breakdown, support, needs, check and status stay in Master. Items with status Skip are absent.
10. **Mentoring brief** is composed from the "Kelompok & Mentor" list, two pairs per line.
11. **More sections below the Master table:** item preparation (item, prepared by, ready, brought by), groups and mentors, and an evaluation table (aspect, evaluation, follow-up) for the whole service.
12. **PIC is free text with roles and several people** (for example a worship leader and a guitar player), also "all team" and "all mentors".
13. **Share:** a screenshot or A4 landscape print of the Field columns.

### 2.2 Limits

- **Event fields that exist already (2B):** partner, theme, stories, activity type, targets, actual counts, event evaluation, follow-up, notes, documentation URL, team size. The rundown reads them. It does not store a second copy.
- **Event time:** an event has a start and no end. The end is always an estimate.
- In MSA the preparation boundary is an **item ID**, not a name, so a duplicate or renamed agenda cannot break it.
- Move and skip recalculate numbers and times. Parallel classes in Mentoring count once.
- **Document status:** "Draf" and "Terbit (versi N)". A published version is frozen; the next edit makes a new draft. The sheet Field follows drafts live. In MSA an editor can preview the draft Field, and only a published Field can be shared.
- A shared image does not change after a new version. The UI says so.
- **BibleMax:** the official template content must come from the methodology owner. No required order or duration.
- The group and mentor list in the rundown never changes the fixed Mentor, the substitute per session or attendance.
- Field and shared output contain no contact data and no child data. Free text can contain names, so the person who shares confirms it.
- **Permissions (planned, not active):** `rundown:read`, `rundown:edit`, `rundown:publish`. By plan (ADR) the event PIC has `rundown:edit` but not publish. Team and division members read the published version only. **No role holds `rundown:publish` yet** (question 1).
- MSA does not send messages. No Google connection exists. Import starts from an uploaded XLSX file.

### Sample data (arithmetic is correct; use it as is)

"Goes to School — SD Contoh Satu", service start 11.00, departure 10.30 from "Kantor Contoh", preparation until Welcoming.

| Block | Butir | Menit | Waktu |
|---|---|---|---|
| Persiapan | Persiapan Tim | 15 | 10.30–10.45 |
| Persiapan | Welcoming | 15 | 10.45–11.00 |
| Pelayanan | Ice Breaker | 10 | 11.00–11.10 |
| Pelayanan | PAW | 10 | 11.10–11.20 |
| Pelayanan | Firman Tuhan | 20 | 11.20–11.40 |
| Pelayanan | Activity | 15 | 11.40–11.55 |
| Pelayanan | Mentoring | 15 | 11.55–12.10 |
| Pelayanan | Ayat Hafalan | 10 | 12.10–12.20 |
| Pelayanan | Birthday Party | 5 | 12.20–12.25 |
| Pelayanan | Penutup | 5 | 12.25–12.30 |

Service total 90 minutes, end 12.30. If PAW is skipped: 80 minutes, end 12.20. Conflict: departure 10.45 → preparation ends 11.15, after the 11.00 start. Two items have no PIC; three are not approved.

## 3. Screens

### A — Rundown entry on the event detail
Who: users who can open the event. A card shows the state and one action:
- No rundown, editor: "Buat rundown" → choose template or "Mulai kosong". No rundown, reader: "Rundown belum diterbitkan".
- Draft never published: editor sees "Draf · revisi 3"; a reader sees nothing about the draft.
- Published with a newer draft: "Terbit versi 2 · ada draf baru" (editor only).

### B — Master (meeting)
- **B1 item list** (phone and desktop): tabs "Rundown", "Kelompok & mentor", "Barang", "Evaluasi", "Pratinjau Field". Meeting panel: total, end, count to check, "Belum disetujui". Two blocks, "Persiapan" and "Pelayanan", with the control "Persiapan sampai". Row actions: drag, "Naik"/"Turun", approve, skip, edit.
- **B2 meeting table** (wide screen, projector): all columns visible; columns that go to Field are marked.
- **B3** groups and mentors, items to bring, evaluation per aspect.
- Special states: unsaved, saving, **conflict** with no silent overwrite, connection lost, preparation passes the start, delete confirmation, cancelled event (read-only), empty, loading, denied.

### C — Item sheet
Two groups: "Masuk Field" (PIC, session brief, cue) and "Hanya untuk rapat" (breakdown, support, needs, meeting status). Agenda and minutes on top. Several PIC entries. Mentoring shows the composed brief and can override it. "Sisipkan butir di bawah", "Hapus butir".

### D — Review, publish and version history
Changes against the published version, count to check and not approved (warning only), reason, "Terbitkan versi N"; variant without permission. History, view, "Pulihkan versi ini" (makes a new draft). After publish: "Bagikan Field ke grup".

### E — Field
- **E1** short version with the same header and columns as the sheet. States: published, newer version, draft preview (not shareable), not published, error.
- **E2** now and next, "menurut jam perangkat". It does not change data.
- **E3** "Bagikan ke grup": image (device share menu), download image or PDF, copy text. The user picks the group on their own device. Confirmation that the brief has no child name is required.
- **Image** A4 landscape with the Field columns.

### F — Create Master and templates
First choice: "Salin dari pelayanan sebelumnya" (approvals go back to not approved; PIC, support, groups and mentors are optional). Then templates and "Mulai kosong". "Simpan sebagai template" removes people, notes, contacts, groups, mentors and evaluation.

### G — History recap
One row per service. Columns: Tahun, Tanggal, Hari, Jam, Organisasi, Program, Mitra, Lokasi, Tema, Cerita boneka, Jenis kegiatan, PIC, Tim, Anak, Dewasa, Dokumentasi, Catatan. "Kontak mitra" only in the variant with contact permission.
- Filters: year, period (for example "Natal 2026"), program, partner, organization. Totals follow the filter.
- A blank count is not zero: show "—" and "Anak: 412 (dari 6 pelayanan yang tercatat; 2 belum diisi)".
- Rows from import carry the badge "Hasil impor". 360 px: cards with year groups. Action "Ekspor XLSX" states that contacts are left out.

### H — Import wizard (2G)
Five steps with a visible progress label. Nothing is written before step 4.
1. **Berkas:** XLSX upload, list of tabs. Hidden tabs are "Dilewati" by default and can be included by hand.
2. **Pemetaan kolom:** source column → MSA field, sample values, required fields, "Abaikan". Contact columns need the contact permission; without it they are locked as "Diabaikan".
3. **Pratinjau:** per row "Siap", "Perlu diperiksa", "Duplikat", "Galat" with the reason. Examples: range "30–50" stays as a note and is not added up; text date; blank time; partner with a similar name (a person decides, no automatic match); duplicate key = year + date + place.
4. **Konfirmasi:** counts per status, what will be created, a reason. Rows with "Galat" are never written.
5. **Hasil:** created / skipped / failed, error report download, "Batalkan impor ini" with its limit: rows edited after the import are kept and listed. Retry does not make duplicates.
- Attendance and child data are out of scope. A tab that looks like an attendance matrix is refused: "Tab ini berisi daftar kehadiran anak dan tidak dapat diimpor."

## 4. Open questions for the user (the mockup uses the proposed default)

1. **Who may publish a rundown?** Proposed: supervisor and org-manager. The event PIC edits but does not publish.
2. **Item PIC:** proposed: several entries, each from the event team or free text that is not linked to an account.
3. **May staff (not the PIC) edit a rundown?** Proposed: yes when they can edit the event.
4. **Document words:** proposed: Draf/Terbit in MSA; FINAL only in the XLSX output.
5. **Who may import and who may open the recap?** No permission exists. Proposed: import for org-manager and Superadmin; recap for users with event read access, contacts still behind `partner-contact:read`.
6. **Share to the group:** proposed: only a published Field, as image, PDF or text through the user's own device. Opening Field in MSA still needs sign-in; no guest link.
7. **Who may approve an item in the meeting?** Proposed: everyone who can edit the rundown; the approver is recorded.
8. **Groups and mentors:** proposed: typed labels for the first version. Reading them from the Mentor assignments is a later decision because it touches the attendance domain.
9. **Evaluation:** the sheet has several aspects per service and 2B has one evaluation and one follow-up text. Proposed: aspects are stored in the rundown; the 2B fields stay as the summary for the recap.
10. **Copy from a previous service:** proposed: copy PIC and groups by default, reset all approvals. The sheet keeps approvals when it is duplicated.
11. The workbook questions recorded as open in grand plan §7 stay open and block 2G code, not this mockup. The BibleMax template content blocks the official template, not the editor.

## 5. Out of scope

Needs/inventory stock (phase 3), budget (phase 4), live Google Sheets projection (phase 5), automatic messages, attendance, child data, any code or permission change.

## 6. What the mockup session returns

One HTML mockup file (screens A–H, both widths, states as switchable views) plus short notes: design choice and weakness per variant. The orchestrator audits it against this brief, then writes the UI specification.

## Design notes, draft 2 (22 November 2026)

- **B1 item list:** works on a phone; reorder, approve, skip and the preparation boundary recalculate times and counts. Weakness: long on 360 px (ten items, about 3.900 px).
- **B2 meeting table:** closest to the user's Master and fits a projector. Weakness: wide screens only (1.284 px table); a phone uses B1.
- **E1 short Field:** same content as the sheet. **E2 now/next:** readable from a distance, depends on the device clock. **E3 share:** replaces the screenshot.
- Orchestrator recommendation: B2 for the meeting on a wide screen with B1 on phones; E1 + E3 for the group, E2 for the service day.
- The draft 1 timeline variant and the per-item evaluation are removed: the current Master has neither.
- Difference from the sheet, on purpose: boundary by item ID, approvals reset on copy, sharing only after publish.
- Not drawn: drag motion, inline edit in B2, 768 px, loading/error/denied states for B3, C, E3, F and H.
- Checks: draft 1 (B, 360 px) and draft 2 (B1, B2 at 1365 px) were seen on the real canvas; the other draft 2 screens were not. All draft 2 screens were measured with a shim renderer in Chrome: no overflow and no target below 48 px at 360 and 1365 px, the same schedule in B1, B2, E1, the image and the share text, and no name from the source workbook. Contrast uses the approved Pil pairs only; not measured again.

## Varian terpilih
27 November 2026 (user): B2 meeting table on wide screens + B1 item list on phones; Field E1 + share E3 + now/next E2. Publish: supervisor and org-manager. Approve: every editor. All other defaults of section 4 accepted. Specification: [SPEC-2F-rundown.md](../SPEC-2F-rundown.md). Screens G and H (recap, import) stay for 2G/2H-c.
