# Worker brief: reconcile stale statements in docs/ui-overhaul/BRIEF.md (DOCS ONLY)

Worker: Antigravity gemini-4-hydrogen-medium. Mode: write. Repo: D:\Work\ABC Ministry Service App\abc-ministry-service-app (branch `development`, base `368247c`).

## 1. Goal and why

`docs/ui-overhaul/BRIEF.md` still says phases P1–P6 are PLANNED, P6 is blocked, the hero/subtitle tokens do not exist, and the legacy admin page is still present. `PROJECT_STATUS.md` and the code show that this is no longer true. Agents read BRIEF.md as the UI reference, so the stale lines give wrong instructions. You replace only the stale lines with facts. You do not change code, tests or any other document.

## 2. Write scope (exact files)

1. `docs/ui-overhaul/BRIEF.md` (existing; edit only the lines in section 3 below).
2. `docs/status/2026-12-01-antigravity-hydrogen-brief-reconcile.md` (new; content in Edit 11).

## 3. Edits

Rules for every edit: find the OLD text exactly (character for character, including backticks, `–` en dash and `**`). Replace it with the NEW text exactly. Keep all other lines unchanged. If OLD does not match exactly, do NOT edit that item; record the edit number in your report and continue with the next edit.

### Edit 1 — file `docs/ui-overhaul/BRIEF.md`, line 3 (anchor: `Keputusan pengguna (6 November 2026): **Pil satu-satunya ar`)
Evidence: `PROJECT_STATUS.md:79`, `PROJECT_STATUS.md:107`.
OLD:
```
Keputusan pengguna (6 November 2026): **Pil satu-satunya arah visual; C10 historis.** P0 menyelaraskan acuan. P1–P6 berstatus **PLANNED / NOT IMPLEMENTED** dan tiap fase memerlukan penugasan terpisah. Prototipe tidak membuktikan halaman operasional sudah dimigrasi.
```
NEW:
```
Keputusan pengguna (6 November 2026): **Pil satu-satunya arah visual; C10 historis.** P0 menyelaraskan acuan. Status fase di bagian 1 diringkas dari `PROJECT_STATUS.md` per 1 Desember 2026; bila berbeda, `PROJECT_STATUS.md` yang berlaku. Pekerjaan baru tetap memerlukan penugasan terpisah. Prototipe tidak membuktikan halaman operasional sudah dimigrasi.
```

### Edit 2 — same file, section `## 1. Tahapan dan acuan`, lines 7–15 (the first table; anchor first line: `| Fase | Hasil yang dituju |`)
Evidence: `PROJECT_STATUS.md:5`, `:36`, `:48`, `:77`, `:79`, `:81`, `:87`, `:89`, `:107`.
OLD (9 lines):
```
| Fase | Hasil yang dituju |
|---|---|
| P0 | Acuan Pil diselaraskan, C10 historis, temuan terbuka dicatat (dokumen ini). |
| P1 | Pustaka komponen Pil bersama `ui/msa-*`, galeri seluruh keadaan, satu modul grafik, audit 4–5 diperbaiki. |
| P2 | Jalur Mentor: beranda dan absensi, controller dan kontrak tetap. |
| P3 | Masuk, daftar, dan pemulihan lewat handler yang ada. |
| P4 | Portal Admin: beranda, Pelayanan, Kalender. |
| P5 | Migrasi Admin B/C/E sesuai `PLAN-migrasi-admin.md`; cutover server oleh penanggung jawabnya. |
| P6 | Dasbor Anak/Volunteer: **terblokir** API agregat berizin dan keputusan Fase D. Fixture bukan data operasional. |
```
NEW (11 lines):
```
| Fase | Hasil yang dituju | Status (sumber `PROJECT_STATUS.md`) |
|---|---|---|
| P0 | Acuan Pil diselaraskan, C10 historis, temuan terbuka dicatat (dokumen ini). | IMPLEMENTED (entri 10 November 2026) |
| P1 | Pustaka komponen Pil bersama `ui/msa-*`, galeri seluruh keadaan, satu modul grafik, audit 4–5 diperbaiki. | IMPLEMENTED (entri 10 November 2026); audit 4–5 ditutup untuk halaman aktif (bagian 5) |
| P2 | Jalur Mentor: beranda dan absensi, controller dan kontrak tetap. | IMPLEMENTED, termasuk P2b (entri 10 November 2026) |
| P3 | Masuk, daftar, dan pemulihan lewat handler yang ada. | P3 PARTIAL; sisanya dikerjakan P3c: IMPLEMENTED (entri 19 November 2026) |
| P4 | Portal Admin: beranda, Pelayanan, Kalender. | P4a–P4c IMPLEMENTED; P4d PARTIAL, `local-account-setup` ditunda (entri 19 November 2026) |
| P5 | Migrasi Admin B/C/E sesuai `PLAN-migrasi-admin.md`; cutover server oleh penanggung jawabnya. | P5-B/C menyajikan `/msa-devices.html` dan `/msa-accounts.html`; cutover penuh ditunda; pensiun admin lama PARTIAL (entri 19 November 2026) |
| P6 | Dasbor Anak/Volunteer dari API agregat berizin. Fixture bukan data operasional. | P6b, P6b2 (akses Mentor dan Admin/PIC) dan P6c dasbor kehadiran IMPLEMENTED (entri 19 November 2026) |
| P7–P10 | Audit akhir, kosmetik sisa, tindak lanjut, penutupan. | Audit P7 PARTIAL; P8a–P8c IMPLEMENTED; P9 IMPLEMENTED (S5 diagnosis); P10 IMPLEMENTED, regresi 7/7 setelah perbaikan 21 November 2026 |
| Tahap S1–S4 | Halo fokus, markup `.ui-state`, cakupan 768 px dan data terburuk. | IMPLEMENTED; verifikasi manual belum (entri 29 November 2026 (2)) |
```

### Edit 3 — same file, acuan table: INSERT one new line directly AFTER the line that starts with `| Tiga PDF layar lain di `mockup ui_ux/` | Komposisi layar D1`
Evidence: `docs/ui-overhaul/PLAN-M2-M3-ATT.md:4`, `docs/status/2026-11-16-claude-m1-spesifikasi-ui.md:6`; the three files exist in `mockup ui_ux/`. Do not change the anchor line. New line to insert:
```
| `mockup ui_ux/Mockup Akses Organisasi.html`, `mockup ui_ux/MSA UI UX overhaul · Mockup M2 dan M3.html`, `mockup ui_ux/MSA UI UX Overhaul Audit Final dan Spesifikasi Perbaikan.pdf` | Masukan layar M1–M3 dan ATT (lihat `docs/status/2026-11-16-claude-m1-spesifikasi-ui.md` dan `PLAN-M2-M3-ATT.md`). |
```

### Edit 4 — same file, acuan table row (anchor: `| `INVENTORY.md`, `docs/status/2026-11-06-claude-rencana-ui`)
Evidence: `docs/status/2026-11-10-claude-grand-plan-ui.md:1` exists.
OLD:
```
| `INVENTORY.md`, `docs/status/2026-11-06-claude-rencana-ui-ux.md` | Peta hook/teks tes historis dan rencana P0–P6. |
```
NEW:
```
| `INVENTORY.md`, `docs/status/2026-11-06-claude-rencana-ui-ux.md`, `docs/status/2026-11-10-claude-grand-plan-ui.md` | Peta hook/teks tes historis, rencana P0–P6, dan grand plan P3c–P7 (historis). |
```

### Edit 5 — same file, section `## 2. Batas lingkup (wajib)`, item 6 (anchor: `6. **Halaman legacy** (`admin.html`, `styles.css`) di luar`)
Evidence: `PROJECT_STATUS.md:87` (files deleted; verified absent in repo); `AGENTS.md` architecture section ("legacy pages ... out of scope unless named explicitly").
OLD:
```
6. **Halaman legacy** (`admin.html`, `styles.css`) di luar lingkup kecuali dalam P2 (lepas `styles.css` dari jalur Mentor) dan P5.
```
NEW:
```
6. **Halaman legacy:** `admin.html` dan `styles.css` sudah dihapus (pensiun admin lama, entri `PROJECT_STATUS.md` 19 November 2026). Halaman legacy lain di luar lingkup kecuali disebut eksplisit.
```

### Edit 6 — same file, section `### 3.2 Tipografi`, Hero row
Evidence: `ui/msa-tokens.css:25` (`--type-hero:800 48px/52px`).
OLD:
```
| Hero | Baloo 2 800 48/52 | Satu angka utama di kartu merah | **belum ada** |
```
NEW:
```
| Hero | Baloo 2 800 48/52 | Satu angka utama di kartu merah | `--type-hero` |
```

### Edit 7 — same file, section `### 3.2 Tipografi`, Subjudul row
Evidence: `ui/msa-tokens.css:26` (`--type-subtitle:700 24px/28px`). Do NOT change the `Isi` row (the `--type-body` value is an open user decision).
OLD:
```
| Subjudul | Baloo 2 700 24/28 | Angka ubin, judul panel | **belum ada** |
```
NEW:
```
| Subjudul | Baloo 2 700 24/28 | Angka ubin, judul panel | `--type-subtitle` |
```

### Edit 8 — same file, section `### 3.7 Visualisasi` (anchor: `Cincin untuk proporsi (mis. 18/24 hadir: cincin kuning di a`)
Evidence: `msa-dashboard.js:2` (`import {ringChart,barChart} from '/ui/msa-charts.js'`); `docs/status/2026-11-14-claude-p6c-dasbor-kehadiran.md:10`.
OLD:
```
Cincin untuk proporsi (mis. 18/24 hadir: cincin kuning di atas hitam), batang kapsul untuk tren; periode terakhir kuning bertepi tinta, lainnya biru; angka di dalam atau di bawah. Nilai selalu ditulis sebagai angka. Grafik fixture diberi label contoh; grafik operasional menunggu P6.
```
NEW:
```
Cincin untuk proporsi (mis. 18/24 hadir: cincin kuning di atas hitam), batang kapsul untuk tren; periode terakhir kuning bertepi tinta, lainnya biru; angka di dalam atau di bawah. Nilai selalu ditulis sebagai angka. Grafik fixture diberi label contoh. Grafik operasional dasbor kehadiran (P6c) memakai `ui/msa-charts.js` dengan data API berizin dan tabel `sr-only` sebagai alternatif teks.
```

### Edit 9 — same file, section `## 6. Prototipe lain` (anchor: `` `ui-absen.html` (Geist, krem) dan `ui-review.html` **bukan``)
Evidence: SHA-256 of the three files is equal (orchestrator checked 1 Dec 2026: `9d2f929f…`); `msa-dashboard.js:2` imports `ui/msa-charts.js`. Do NOT change the first sentence (retiring the prototypes is an open user decision).
OLD:
```
`ui-absen.html` (Geist, krem) dan `ui-review.html` **bukan acuan**; status **menunggu keputusan pengguna (pensiun/arsip)**, tidak dihapus. `ui/pil-charts.js`, `ui/absen-charts.js`, `ui/review-charts.js` identik (SHA-256 sama); konsolidasi di P1.
```
NEW:
```
`ui-absen.html` (Geist, krem) dan `ui-review.html` **bukan acuan**; status **menunggu keputusan pengguna (pensiun/arsip)**, tidak dihapus. `ui/pil-charts.js`, `ui/absen-charts.js`, `ui/review-charts.js` masih identik (SHA-256 sama, diperiksa 1 Desember 2026); konsolidasi ketiganya belum dilakukan. Halaman operasional memakai modul terpisah `ui/msa-charts.js` (P6c).
```

### Edit 10 — same file, section `## 7. Verifikasi per fase` (anchor: `- Tes gagal tidak diatasi dengan menambah timeout atau melem`)
Evidence: `PROJECT_STATUS.md:11` (`sw.js` is not in the repo; the old PWA was removed).
OLD:
```
- Tes gagal tidak diatasi dengan menambah timeout atau melemahkan assertion. Catat yang belum diuji: perangkat fisik, Safari/iOS, screen reader, emulator, cache PWA.
```
NEW:
```
- Tes gagal tidak diatasi dengan menambah timeout atau melemahkan assertion. Catat yang belum diuji: perangkat fisik, Safari/iOS, screen reader, emulator.
```

### Edit 11 — create `docs/status/2026-12-01-antigravity-hydrogen-brief-reconcile.md`
Write this content. Replace `<...>` placeholders only with facts from your own run (edit numbers applied / skipped). Do not add test results: you cannot run tests.
```
# Rekonsiliasi pernyataan usang di docs/ui-overhaul/BRIEF.md

Agent: Antigravity (gemini-4-hydrogen-medium) · Branch: development · Base: development @ 368247c · Date: 2026-12-01
Status: <IMPLEMENTED | PARTIAL> · Production: NO-GO

## Summary
Baris usang di `docs/ui-overhaul/BRIEF.md` diselaraskan dengan `PROJECT_STATUS.md` dan kode: status fase P0–P10 dan tahap S1–S4, token `--type-hero`/`--type-subtitle`, halaman legacy yang sudah dihapus, modul grafik operasional, dan rujukan mockup M1–M3. Hanya dokumen; tidak ada kode atau tes yang diubah.

## Changes
- `docs/ui-overhaul/BRIEF.md`: edit yang diterapkan: <daftar nomor>; edit yang dilewati karena anchor tidak cocok: <daftar nomor atau "tidak ada">.

## Kontrak yang berubah (mandatory, for other agents)
Tidak ada.

## Kebutuhan integrasi (for the integrator)
- `sw.js` cache version: tidak (berkas tidak ada di repo)
- New modules in `server.mjs`: tidak
- Proposed `PROJECT_STATUS.md` index line: "1 Desember 2026 — `docs/ui-overhaul/BRIEF.md` diselaraskan dengan status P0–P10 dan S1–S4 (dokumen saja)."

## Actual verification
- Worker tidak menjalankan perintah (kanal tanpa shell). Orkestrator menjalankan `git diff --check`, `npm.cmd run check` dan `npm.cmd test`.

## Risks and open questions
- Keputusan pengguna yang sengaja tidak diubah: nilai `--type-body`, pensiun `ui-absen.html`/`ui-review.html`.

## Serah terima
- Diserahkan ke orkestrator Claude. Baseline 368247c; paths: `docs/ui-overhaul/BRIEF.md`, berkas laporan ini. Perubahan lokal tugas lain: tidak ada.
- Remaining work: <edit yang dilewati atau "tidak ada">.

## Commit proposal
Summary: docs(ui): reconcile stale phase and token statements in UI overhaul brief
Description: Update docs/ui-overhaul/BRIEF.md to match PROJECT_STATUS.md and code: phase status P0-P10 and S1-S4, existing hero/subtitle tokens, deleted legacy admin page, msa-charts module for the operational dashboard, M1-M3 mockup references. Docs only.
```

## 4. Do not

- Do not run git, commit, push, stash, or any shell command. You have no shell.
- Do not edit any file outside the two files in section 2.
- Do not change any line of BRIEF.md that is not named in Edits 1–10. Do not reflow, re-wrap or reformat other lines. Keep the existing line endings.
- Do not invent facts, dates, test counts or commit hashes. Use only the NEW text given.
- Do not touch these open user decisions: `--type-body` value, retiring `ui-absen.html`/`ui-review.html`, `.taste/brief.json` vs BRIEF.md as direction source, ATT-2 wording, workbook questions, H2, 2G/2H-c, AUTHZ flags.
- If an anchor or OLD text does not match exactly, STOP for that edit: do not guess or edit a similar line. Report it.

## 5. Acceptance checks (the orchestrator runs these)

- `git diff --stat` lists only `docs/ui-overhaul/BRIEF.md`; `git status --short` adds only `docs/status/2026-12-01-antigravity-hydrogen-brief-reconcile.md` as untracked.
- In `docs/ui-overhaul/BRIEF.md`, each grep count must be 0: `PLANNED / NOT IMPLEMENTED`, `terblokir`, `\*\*belum ada\*\*`, `menunggu P6`, `cache PWA`, `konsolidasi di P1`, `kecuali dalam P2`.
- Each grep count must be 1: `| Status (sumber`, `| P7–P10 |`, `| Tahap S1–S4 |`, `Mockup Akses Organisasi.html`, `` `--type-hero` | ``, `` `--type-subtitle` | ``, `ui/msa-charts.js\` dengan data API`.
- Unchanged: the `| Isi |` row and the first sentence of section 6 (`git diff` shows no change there).
- `git diff --check` clean; `npm.cmd run check` PASS; `npm.cmd test` count unchanged from baseline (orchestrator baseline 411, 0 failed).

## 6. Report format (≤200 words)

Give: edits applied (numbers); edits skipped, each with the exact anchor text you could not match; files written (exact paths); any deviation from this brief, with the reason.

SCOPE=docs/ui-overhaul/BRIEF.md,docs/status/2026-12-01-antigravity-hydrogen-brief-reconcile.md
CMD=node "C:/Users/HYPE AMD/.agent-collab/runtime/delegate.mjs" --to antigravity --mode write --scope "docs/ui-overhaul/BRIEF.md,docs/status/2026-12-01-antigravity-hydrogen-brief-reconcile.md" --prompt-file "C:/Users/HYPEAM~1/AppData/Local/Temp/claude/348ea0ffe859730f/bfd55f83-9bc3-45d7-bee0-c1f39751a3ea/scratchpad/agy-brief.md" --cwd "D:/Work/ABC Ministry Service App/abc-ministry-service-app" --model gemini-4-hydrogen-medium
