# Stage 4 — Cakupan data terburuk untuk halaman 2B dan 2F

Agent: Antigravity (Neon orchestrator; Hydrogen-medium/low workers) · Branch: development · Base: development @ fbda309 · Date: 2026-11-29
Status: IMPLEMENTED · Production: NO-GO

## Summary
Tes mock-API `tests/emulator/msa-worst-data-ui.mjs` diperluas ke `msa-stories.html`, `msa-rundown.html`, dan `msa-rundown-field.html` serta menambahkan lebar `768 px` (`[360, 768, 1365]`). Seluruh skenario data terburuk (daftar kosong, 50 baris, nama 40 karakter berspasi dan tanpa spasi, serta surel panjang) lulus tiga kali berturut-turut tanpa cacat overflow, wrap, atau target sentuh <48 px, sehingga tidak ada perubahan CSS yang diperlukan.

## Changes
- `tests/emulator/msa-worst-data-ui.mjs`: menambah `/msa-stories.html` dan `/msa-events.html` pada `HREFS`; menambah dataset mock `stories`, `event`, `rundown`, dan `rundownField` di `datasets(n)` dan rute `/api/stage9a/organizations/...` di `api()` sesuai bentuk respons backend; menambah entri `stories`, `rundown`, dan `rundown-field` pada `PAGES`; memperluas loop lebar ke `[360, 768, 1365]`; mengecualikan `.rdn-savebar` (`position:fixed`) saat menentukan elemen konten bergulir terakhir agar tidak salah terdeteksi tertutup `#msa-navigation`.

### Tabel bentuk respons backend 2B/2F (verifikasi baca-saja)
| Halaman | Endpoint `GET` | Field utama respons backend | Catatan kecocokan |
|---|---|---|---|
| `msa-stories.html` | `/api/stage9a/organizations/:org/stories` | `{stories: [{id, title, theme, audience, language, durationMinutes, format, equipmentNote, status, revision}]}` | `backend/msa-stories.mjs:28,60`; semua field yang dibaca `msa-stories.js` tersedia. |
| `msa-rundown.html` | `/api/stage9a/organizations/:org/events/:event` & `.../rundown` | `{event: {id, name, startDate, startTime, timezone, venue, status}}`; `{revision, publishedVersion, rundown: {header, prepUntilItemId, itemOrder, items, times, groups, supplies, evaluation}}` | `backend/msa-rundown.mjs:190,195`; semua field yang dibaca `msa-rundown.js` tersedia. |
| `msa-rundown-field.html` | `/api/stage9a/organizations/:org/events/:event/rundown/field` | `{version, publishedAt, header: {eventName, startDate, theme, verse, start, total, end, departure, picLabel, documentation, timekeeper}, items: [{id, start, end, minutes, agenda, brief, pics, cue}]}` | `backend/msa-rundown.mjs:132-138`; status `404` pada dataset kosong merender `.ui-state` "Belum ada versi terbit". |

## Kontrak yang berubah (mandatory, for other agents)
- `test coverage added`: `tests/emulator/msa-worst-data-ui.mjs` mencakup `msa-stories.html`, `msa-rundown.html`, dan `msa-rundown-field.html` pada `[360, 768, 1365]`. Tidak ada perubahan kontrak request/response, hook, teks UI, atau CSS.

## Kebutuhan integrasi (for the integrator)
- `sw.js` cache version: no (pada Stage 4 hanya berkas tes yang berubah; catatan bump `sw.js` dari Stage 1–2 tetap berlaku bila digabung).
- New modules in `server.mjs`: no
- Proposed `PROJECT_STATUS.md` index line: `- **UI Stage 4 (worst-data 2B/2F):** msa-worst-data-ui.mjs diperluas ke msa-stories, msa-rundown, msa-rundown-field pada 360/768/1365 px dengan bentuk respons backend terverifikasi dan lulus 3× berturut-turut ([laporan](docs/status/2026-11-29-antigravity-s4-worst-data-2b2f.md)).`

## Actual verification
- `node --test tests/emulator/msa-worst-data-ui.mjs` (3 kali berturut-turut): PASS 1/1 (59,57 dtk), PASS 1/1 (59,66 dtk), PASS 1/1 (56,97 dtk) — mencakup 9 halaman × 2 dataset (`kosong`, `50-baris`) × 3 lebar (`360`, `768`, `1365`).
- `git diff --check`: PASS (0 error)
- `node tests/stage3.mjs --rundown`: PASS (`check` 286 berkas, unit 410/410, 2F HTTP 1/1, 2F Chrome 1/1)
- `node tests/stage3.mjs --stories`: PASS (`check` 286 berkas, unit 410/410, 2B HTTP 2/2, 2B Chrome 1/1)
- Not tested: perangkat fisik, Safari/iOS, screen reader, Firebase produksi, cache PWA.

## Risks and open questions
- Tes data terburuk memakai mock API di browser dan bukan emulator langsung; kontrak server tetap diuji lewat `stage3 --rundown` dan `stage3 --stories`.

## Serah terima
- Task author and turn status: Antigravity (Stage 1–4 dari brief Opus selesai; berhenti dan menunggu keputusan commit/integrasi pengguna).
- Baseline commit: `fbda309`; task scope/paths: `tests/emulator/msa-worst-data-ui.mjs`, `docs/status/2026-11-29-antigravity-s4-worst-data-2b2f.md`.
- Local changes of other tasks that are kept: perubahan Stage 1–3 (`docs/ui-overhaul/BRIEF.md`, `msa-shell.css`, `ui/msa-rundown.css`, `ui/msa-admin.css`, `msa-accounts.js`, `msa-devices.js`, `msa-dashboard.js`, `tests/emulator/msa-rundown-ui.mjs`, `tests/emulator/msa-stories-ui.mjs`, laporan S1–S3).
- Remaining work, cross-area needs, or unresolved conflicts: menunggu keputusan pengguna untuk review/commit serta `sw.js` cache bump (untuk perubahan CSS/JS di Stage 1–2) oleh integrator.
- The receiving agent reads the status, the diff and the latest file content again, as `AGENTS.md` requires, before it starts to write.

## Commit proposal
Summary: Extend worst-data UI test to 2B/2F pages and 768px viewport
Description:
- Add msa-stories.html, msa-rundown.html, and msa-rundown-field.html mock datasets matching backend/msa-stories.mjs and backend/msa-rundown.mjs shapes to tests/emulator/msa-worst-data-ui.mjs.
- Expand viewport loop from [360, 1365] to [360, 768, 1365] and exclude fixed .rdn-savebar from the bottom-nav scrolling content overlap check.
- Add Stage 4 status report in docs/status/2026-11-29-antigravity-s4-worst-data-2b2f.md (3 consecutive passes, no CSS defects found).
