# Perbaikan ID ganda `msa-org` (overflow halaman Pengguna)

Agen: Claude (orkestrator; edit oleh worker Haiku) · Branch: development · Basis: development @ 15f4afd · Tanggal: 2026-11-18
Status: IMPLEMENTED (overflow); kegagalan lanjutan `msa-devices` di audit navigasi masih terbuka · Produksi: NO-GO

## Ringkasan
`tests/msa-portal-browser.mjs` gagal karena halaman melebar dari 360 px ke 376 px pada tangkapan `phase3b2-detail`. Penyebabnya ID ganda: kapsul organisasi shell (`msa-session.js`, `id="msa-org"`, dari M1) dan select Organisasi di form izin `msa-users.js` (dari A1) sama-sama memakai `msa-org`. Aturan `#msa-org{position:absolute;left:16px;right:80px}` di `msa-shell.css` ikut mengenai select itu, sehingga select terlempar ke atas halaman. Ini juga bug fungsional: `$('msa-org')` memakai `getElementById`, yang mengembalikan elemen pertama dengan ID itu. Akibatnya `organizationId` pada perubahan izin bisa terbaca dari kapsul shell, bukan dari select.

## Perubahan
- `msa-users.js`: select dan label form izin `msa-org` -> `msa-user-org`; semua `$('msa-org')` dan daftar `['msa-role','msa-org']` diganti.
- `tests/emulator/msa-a1-ui.mjs:17`: locator `#msa-org` -> `#msa-user-org`.
- Kapsul shell, `msa-session.js`, `msa-shell.css` (berisi perubahan lokal tugas lain) dan `tests/msa-access-browser.mjs` tidak diubah.

## Kontrak yang berubah
- ID select Organisasi di form izin halaman Pengguna: `msa-org` -> `msa-user-org` (label `for` ikut berubah). `#msa-org` kini hanya kapsul organisasi shell.

## Kebutuhan integrasi
- Versi cache `sw.js`: tidak
- Modul baru di `server.mjs`: tidak
- Baris indeks `PROJECT_STATUS.md`: "2026-11-18 · ID ganda `msa-org` di halaman Pengguna diperbaiki (`msa-user-org`); overflow 360 px hilang."

## Verifikasi aktual
- `npm.cmd run check` 278 berkas lulus; `node --test tests/*.test.mjs` 414/414.
- `node --test tests/msa-portal-browser.mjs`: pemeriksaan overflow semua tangkapan sampai audit navigasi lolos. Tes masih gagal 1/1 di langkah berikutnya (lihat risiko).
- Belum dijalankan: `stage3 --a1` (memakai locator yang diganti).

## Risiko dan pertanyaan terbuka
- Kegagalan lanjutan (dulu tidak pernah tercapai karena tes berhenti di overflow): audit navigasi Superadmin menunggu `#admin-devices[data-state=ready]` di `/msa-devices.html` (`tests/msa-portal-browser.mjs:186`) dan timeout 30 s. Di baris 113 tes yang sama halaman itu sempat `ready`. Belum didiagnosis; investigasi worker dihentikan atas permintaan pengguna karena satu run butuh ~7 menit. Dugaan: keadaan data dari langkah tes sebelumnya (perangkat dicabut, sesi legacy) atau otorisasi legacy di `backend/msa-portal-session.mjs:44-45`. Bukan bagian dari perbaikan ini.

## Serah terima
- Penulis: Claude; selesai untuk perbaikan ID.
- Baseline commit: 15f4afd; lingkup: `msa-users.js`, `tests/emulator/msa-a1-ui.mjs`, laporan ini.
- Perubahan lokal milik tugas lain yang dipertahankan: `.agents/hooks/*`, `AGENTS.md`, `backend/msa-sheet-templates.mjs`, `docs/msa-plan/schema-sheets-v1.md`, `msa-shell.css`, `tests/collab-hooks.test.mjs`, `tests/msa-sheet-templates.test.mjs`, `xlsx.js`.
- Pekerjaan tersisa: diagnosis `msa-devices` tidak `ready` pada audit navigasi Superadmin.

## Usulan commit
Summary: fix(ui): pisahkan ID select organisasi halaman Pengguna dari kapsul shell
Description: Select Organisasi di form izin memakai id msa-org yang sama dengan kapsul organisasi shell, sehingga CSS shell melebarkan halaman ke 376 px dan getElementById bisa membaca elemen yang salah. Ganti menjadi msa-user-org.
