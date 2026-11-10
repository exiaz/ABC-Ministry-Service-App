# P5-B · Perangkat & kode → `msa-devices.html`

Dua langkah berurutan, dua worker. Prasyarat: P5-0 selesai dan P4b terintegrasi.

## B1 · Halaman dan render (Claude Sonnet 5.5, effort medium, write)
Baca dulu: `docs/ui-overhaul/prompts/00-aturan-worker.md`, tabel kontrak beku dari laporan P5-0, `admin-devices.js`, `admin-activation.js`, `admin-backup.js`, `account-devices.css`, pola `msa-users.html` + `msa-users.js` (contoh Fase A).

**Tujuan:** Admin mengelola kode pairing, kode aktivasi, daftar perangkat, dan cadangan penugasan di satu halaman portal bergaya Pil, tanpa kehilangan satu pun fungsi halaman lama.

**Selesai bila**
- `msa-devices.html` + `msa-devices.js` baru memakai kerangka `msa-session.js` dan memanggil endpoint yang sama persis dengan modul lama (`/api/admin/pairing-context`, `pairing-codes`, `activation-codes`, `devices`, `backup-assignments`).
- Pencabutan perangkat: bottom sheet konfirmasi, alasan wajib dengan label terlihat, tombol merah nonaktif sampai alasan terisi (alasan nonaktif ditulis), Escape menutup dan fokus kembali.
- Kode sekali pakai tampil besar dengan `tabular-nums`, masa berlaku ditulis, tombol salin ≥48; status perangkat dengan ikon + teks.
- Keadaan kosong, memuat, galat, dan tanpa izin jelas. Halaman tidak menyiratkan izin yang ditolak server.

**Lingkup boleh:** `msa-devices.html` (baru), `msa-devices.js` (baru), `ui/msa-admin.css`, `account-devices.css`. Logika permintaan dipakai ulang dari modul lama lewat impor; jangan menyalin-ubah aturan bisnis.
**Dilarang:** `admin-*.js` lama (hanya dibaca/diimpor), `admin.html`, `*-server.mjs`, `backend/`, `msa-session.js`.
**Verifikasi:** `node tests/check.mjs`, `npm.cmd test`. Halaman belum disajikan server, jadi tangkapan diambil dengan harness statis sementara berdata fiktif di luar repositori; nyatakan batas ini di laporan. Tulis di "Kebutuhan integrasi": berkas yang harus masuk peta aset server dan entri modul portal.

## B2 · Penyajian, modul portal dan tes (Codex 6.1 Sol Medium, write)
Baca dulu: `AGENTS.md`, laporan B1, laporan P5-0.

**Tujuan:** `msa-devices.html` dapat dibuka dari portal hanya oleh akun yang berizin, dengan tes yang membuktikannya.

**Selesai bila**
- `admin-server.mjs` menyajikan berkas baru dengan header keamanan yang sama; `backend/msa-portal-session.mjs` menambah modul hanya untuk izin yang sudah mengatur endpoint perangkat; `msa-session.js` mendapat ikon/grup nav.
- Tes emulator baru atau perluasan tes `device-management-ui` mencakup: buat kode, cabut perangkat dengan alasan, akun tanpa izin mendapat 403 dan tidak melihat modul.
- Halaman lama tetap berfungsi (belum cutover).

**Lingkup boleh:** `admin-server.mjs`, `backend/msa-portal-session.mjs`, `msa-session.js` (entri nav saja), `server.mjs` (daftar modul), tes terkait. **Dilarang:** mengubah kontrak endpoint, melonggarkan otorisasi, tampilan B1 (kembalikan temuan ke orkestrator).
**Verifikasi:** `npm.cmd run check`, `npm.cmd test`, `node tests/stage3.mjs --a1`, `--a2-4a`, `--stage9b1`, `--stage9b2`. Laporan memisahkan kegagalan baseline dari kegagalan baru.
