# Fase 6 — riwayat lengkap tindak lanjut undangan dan guard server pengingat usang

Agent: Antigravity · Branch: development · Base: development @ 6ee61de · Date: 2026-12-29
Status: IMPLEMENTED · Production: NO-GO

## Summary
Atas persetujuan pengguna untuk perubahan backend, API dan UI undangan Volunteer kini menampilkan riwayat lengkap tindak lanjut secara kronologis (WIB) tanpa mengekspos kontak, tautan pesan, alasan bebas, atau identitas staf. Guard pengingat usang yang sebelumnya hanya di UI kini juga ditegakkan di server (`409`) baik pada permintaan baru maupun replay, dan catatan jawaban (`rsvp.note`) ditampilkan di kartu/tabel.

## Changes
- `backend/msa-invitations.mjs`: mencatat metadata non-PII (`channel`, `messageKind`, `reminderCount`) pada setiap entri baru `inv.history`; memproyeksikan array `history` tersanitasi lewat allowlist pada respons `GET .../invitations` (maksimal 50 entri, tanpa `by`, `eventRevision`, kontak, URL, teks pesan, atau alasan bebas; tetap kompatibel dengan entri lama); menegakkan penolakan `409` pada `POST .../open` (termasuk jalur replay) saat pengingat sudah usang karena jawaban final (`accepted`/`declined`) dan memeriksa `writable(event, at)` pada replay `open`.
- `msa-invitations.js`: merender disclosure native `<details class="inv-history">` berisi daftar kronologis terbaru-di-atas (`Riwayat tindak lanjut (N)`) dengan label per aksi (`Undangan dibuat`, `Pesan/Pengingat ke-N dibuka staf`, `Pesan/Pengingat ke-N ditandai terkirim/gagal`, `Pengingat ke-N disiapkan`, `Jawaban dicatat: <status>`) dan waktu WIB (`<time>`); menampilkan `Catatan jawaban` bila `row.rsvp.note` terisi.
- `ui/msa-invitations.css`: menata `.inv-note` dan `.inv-history` (target sentuh `<summary>` ≥48 px, fokus dua warna `:focus-visible`, chevron sebelum teks yang berputar saat `[open]` sesuai `prefers-reduced-motion`, `font-weight: 400` di dalam `th` tabel desktop, dan wrapping aman untuk lebar 360 px serta skala teks 200%).
- `tests/msa-invitations.test.mjs`, `tests/emulator/msa-invitations.test.mjs`, `tests/msa-invitations-browser.mjs`, `tests/emulator/msa-invitations-ui.mjs`: menambah pengujian kontrak `history`, sanitasi entri lama, privasi bebas kontak/identitas staf, guard server `409` pada pengingat usang (baru dan replay), target sentuh `<summary>` ≥48 px, serta tampilan riwayat dan catatan jawaban di Chrome + Firestore Emulator.

## Kontrak yang berubah (mandatory, for other agents)
- `GET /api/stage9a/organizations/:org/events/:eventId/invitations`: setiap item pada `invitations` menambah field `history` (array objek `{action, messageStatus, invitationStatus, at, channel?, messageKind?, reminderCount?}`, urutan lama → baru, tanpa `by` atau `eventRevision`).
- `POST /api/stage9a/organizations/:org/events/:eventId/invitations/:uid/open`: kini menolak `409` untuk pengingat (`messageKind === 'reminder'`) bila `invitationStatus` bukan `pending`/`tentative` (juga pada replay), serta menolak replay bila pelayanan sudah ditutup.
- DOM `msa-invitations.html`: menambah `<details class="inv-history">` (dengan `<summary>` dan `.inv-history__action`/`.inv-history__time`) saat `history` tidak kosong, serta `.inv-note` saat `rsvp.note` terisi.
- Tidak ada perubahan izin, hash route, URL halaman, atau teks yang melanggar asersi uji lama.

## Kebutuhan integrasi (for the integrator)
- `sw.js` cache version: no
- New modules in `server.mjs`: no
- Proposed `PROJECT_STATUS.md` index line: `29 Desember 2026 — Fase 6 riwayat lengkap tindak lanjut undangan (backend tersanitasi, guard server 409 pengingat usang, UI disclosure WIB, uji Android Emulator API 35): IMPLEMENTED di lingkup test-*; Produksi: NO-GO.`

## Actual verification
- `node tests/check.mjs`: PASS (379/379 berkas JS/MJS).
- `node --test tests/msa-invitations.test.mjs`: PASS (5/5).
- `node tests/msa-invitations-browser.mjs`: PASS (`UI 2E smoke: OK`, termasuk pemeriksaan target `<summary>` ≥48 px dan 0 overflow di 360, 768, 1365 px saat `<details>` terbuka).
- `node tests/stage3.mjs --invitations`: PASS penuh (sintaks & import 379/379, regresi unit Stage 1–6 532/532, API undangan 1/1 pada Firebase Auth & Firestore Emulator, Chrome undangan 1/1 dengan verifikasi 7 langkah riwayat + catatan jawaban + nol kebocoran kontak/UID + 0 overflow di 360/768/1365 px).
- Android Emulator `Luna_API35` (`-read-only -no-snapshot-save`), Android 15, `Chrome/124.0.6367.219` via ADB reverse (`4370/4375/4376/4377`) dan CDP, Mode Uji lokal (`local-test-build.mjs`, data fiktif): PASS.
  - Alur lengkap: masuk sebagai `momor1n` → detail Kalender `Pelayanan PIC Fiktif` → `Kelola undangan` → undang `Dewi Volunteer Uji` (WhatsApp) → `Buka WhatsApp` (`window.open` dicegat, tidak ada pesan eksternal terkirim) → `Tandai sudah dikirim` → filter `Tindak lanjut (1)` bertahan sesudah reload → `Siapkan pengingat` (tidak membuka WhatsApp) → `Buka WhatsApp` pengingat ke-1 → `Catat jawaban` (`Bersedia`, catatan `Siap bantu dokumentasi`).
  - Penegakan server diuji langsung lewat `fetch` sesi aktif ke `POST .../open`: menghasilkan HTTP `409`, `historyLen: 6`, `hasBy: false`.
  - Disclosure `Riwayat tindak lanjut (6)` dibuka (`summary` 48 × 331 px): 6 entri terbaru-di-atas dalam WIB tanpa kontak/tautan di DOM; lebar 412 CSS px, 0 horizontal overflow pada teks 100% (`scrollWidth: 412`) maupun teks 200% (`scrollWidth: 412`).
  - Koreksi jawaban ke `Mungkin`: `Tindak lanjut (1)` dan `Buka WhatsApp` muncul kembali, `Riwayat tindak lanjut (7)` menampilkan kedua catatan jawaban; 0 `pageerror`. Mode Uji dan AVD ditutup bersih.
- `git diff --check`: bersih.
- Not tested: HP fisik, Safari/iOS, TalkBack/pembaca layar, pengiriman pesan eksternal nyata (WhatsApp/email).

## Risks and open questions
- Riwayat per undangan tetap dibatasi 50 entri (`backend/msa-invitations.mjs`).
- Halaman `msa-volunteers.html` tetap hanya menampilkan ringkasan undangan (tidak memuat riwayat tindak lanjut) karena boleh dibaca tanpa `invitations:send`.
- Paket lanjutan Fase 6 yang masih memerlukan keputusan/persetujuan pengguna:
  1. Antrean tindak lanjut lintas pelayanan di Beranda (`Perlu tindakan` / pusat komunikasi organisasi, butuh perubahan `backend/msa-home-summary.mjs` & endpoint baca-saja baru).
  2. Kebijakan/penjadwalan pengingat & integrasi pengiriman resmi (WhatsApp Business Platform / Gmail API — gerbang persetujuan terpisah).
  3. Riset/kajian privasi & hukum identifikasi berbantuan foto, riset aset 3D, serta kesiapan multi-tenant/komersialisasi.

## Serah terima
- Task author and turn status: Antigravity, selesai.
- Baseline commit: `6ee61de`; task scope/paths: `backend/msa-invitations.mjs`, `msa-invitations.js`, `ui/msa-invitations.css`, `tests/msa-invitations.test.mjs`, `tests/emulator/msa-invitations.test.mjs`, `tests/msa-invitations-browser.mjs`, `tests/emulator/msa-invitations-ui.mjs`, `docs/status/2026-12-29-antigravity-riwayat-undangan.md`.
- Local changes of other tasks that are kept (tidak disentuh/tidak di-commit): `.claude/launch.json` dan berkas untracked di `screenshots/`.
- Remaining work: konfirmasi arah paket Fase 6 berikutnya dan uji perangkat fisik / Safari / TalkBack.
- The receiving agent reads the status, the diff and the latest file content again, as `AGENTS.md` requires, before it starts to write.

## For the reviewer
- Requested focus: sanitasi `historyView` (tanpa identitas staf/kontak/alasan), penegakan `obsoleteReminder` pada `open()` (baru & replay) di `backend/msa-invitations.mjs`, serta rendering `<details class="inv-history">` di layar 360 px dan teks 200%.
- Diff: `git diff 6ee61de -- backend/msa-invitations.mjs msa-invitations.js ui/msa-invitations.css tests/msa-invitations.test.mjs tests/emulator/msa-invitations.test.mjs tests/msa-invitations-browser.mjs tests/emulator/msa-invitations-ui.mjs`.
