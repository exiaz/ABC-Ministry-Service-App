# P5-C · Akun dan kalender Admin lama → halaman portal

Dua langkah seperti P5-B. Prasyarat: P5-0, P4c, dan P5-B terintegrasi.

## C1 · Halaman dan render (Claude Sonnet 5.5, effort medium, write)
Baca dulu: `docs/ui-overhaul/prompts/00-aturan-worker.md`, tabel kontrak beku P5-0, `admin-accounts.js`, `admin-calendar.js`, `msa-events.js`, `msa-users.js`.

**Tujuan:** fungsi akun Mentor dan kalender pelayanan yang masih hanya ada di `admin.html` tersedia di portal, tanpa duplikasi layar yang sudah ada.

**Selesai bila**
- Untuk tiap fungsi `admin-accounts.js` dan `admin-calendar.js`, laporan menyatakan: sudah ada di `msa-users`/`msa-events` (tidak dibuat ulang), atau dipindah ke `msa-accounts.html` baru, lengkap dengan endpoint `/api/admin/accounts` dan `/api/admin/service-sessions` yang sama.
- Fungsi kalender yang belum ada digabung ke `msa-events` memakai kartu pelayanan P4c, bukan layar kedua.
- Perubahan mentor tetap bertanggal efektif dan pengganti per sesi tetap ditampilkan sebagai snapshot riwayat; UI tidak menawarkan penghapusan atau penimpaan catatan historis.
- Keadaan kosong, memuat, galat, tanpa izin jelas di 360–1365.

**Lingkup boleh:** `msa-accounts.html` + `msa-accounts.js` (baru, bila diperlukan), render di `msa-events.js`, `ui/msa-admin.css`, `msa-intake.css`.
**Dilarang:** `admin-*.js` lama (dibaca/diimpor saja), aturan penugasan mentor, `backend/`, `*-server.mjs`.
**Verifikasi:** `node tests/check.mjs`, `npm.cmd test`, `node tests/stage3.mjs --stage8`, `--a2-4c`. Tangkapan 360/390/768/1365. Catat kebutuhan integrasi server.

## C2 · Penyajian, modul portal dan tes (Codex 6.1 Sol Medium, write)
Sama dengan P5-B langkah B2, untuk berkas C1. Tambahan: tes yang membuktikan perubahan mentor bertanggal efektif tidak mengubah snapshot sesi lampau lewat halaman baru.
