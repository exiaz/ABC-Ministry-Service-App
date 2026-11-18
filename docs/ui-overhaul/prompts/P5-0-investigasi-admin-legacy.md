# P5-0 · Investigasi Admin legacy dan pembekuan kontrak (read-only)

Worker: Codex (6.1 Sol Medium) · Mode: read · Ukuran: kecil · Beri `--timeout` ≥ 600 detik
Baca dulu: `AGENTS.md`, `docs/ui-overhaul/PLAN-migrasi-admin.md`, `admin-server.mjs`, `secure-admin.js`, `admin-client.js`, `admin-devices.js`, `admin-activation.js`, `admin-backup.js`, `admin-accounts.js`, `admin-calendar.js`.

## Tujuan
Memberi pengguna fakta untuk memutuskan Fase D (enam tab dasbor data lama) dan memberi worker UI daftar kontrak yang pasti untuk Fase B dan C.

## Selesai bila laporan menjawab, dengan bukti `berkas:baris`
1. Enam tab `secure-admin.js` (Ringkasan, Riwayat absensi, Jadwal, Data siswa, Kelompok & mentor, Ulang tahun): tiap tab memakai data server (endpoint mana) atau data seed/modul klien lokal (`data.js`, `reports.js`, `birthdays.js`)?
2. Tab mana yang menampilkan informasi privat siswa, dan apakah jalurnya lewat API admin berwenang.
3. Tabel kontrak beku untuk Fase B dan C: endpoint, metode, bentuk request/response, kode galat dan teks galat yang ditampilkan UI, `id`/`name`/`data-*` yang dibaca tes, dan tes yang mencakupnya.
4. Fungsi Admin lama yang BELUM punya padanan di halaman `msa-*`.
5. Daftar persis yang harus berubah di `admin-server.mjs` (peta `assets`, `usernamePilot`, baris 98), `msa-session.js`, `backend/msa-portal-session.mjs`, dan tes saat cutover (Fase E).
6. Rekomendasi Fase D: bangun ulang di API berizin atau pensiunkan, dengan risiko masing-masing.

## Batas
Jangan menyunting berkas apa pun dan jangan menjalankan perintah yang menulis. Jangan menjalankan emulator. Akhiri dengan laporan ≤ 500 kata plus tabel kontrak; pisahkan fakta terverifikasi dari dugaan.
