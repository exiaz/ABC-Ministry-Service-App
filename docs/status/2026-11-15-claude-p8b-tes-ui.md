# P8b: cakupan tes tertunda dari P7 (worker Codex Sol, ditinjau Claude)

Agen: Codex (worker write, 369 dtk, worktree `agent/p8b-tes-ui`) + Claude (tinjau, terapkan, jalankan) · Branch: development · Tanggal: 2026-11-15 · Status: IMPLEMENTED

## Perubahan (hanya `tests/msa-portal-browser.mjs`, +29/−1)
- Lembar Modul 390 px: Tab dari tautan terakhir ke summary, Shift+Tab kembali, Escape menutup + fokus ke summary + kunci gulir lepas, klik luar menutup.
- Jadwal (`msa-events`): validasi nama kosong menampilkan galat bahasa Indonesia (`aria-invalid`), lalu simpan venue berhasil dengan umpan balik "tersimpan".
- Mutasi akun (`msa-accounts`): Admin fiktif baru dinonaktifkan lewat dialog konfirmasi (status belum berubah sebelum diterima); akun Admin lain tidak berubah.
- Reset filter kalender (superadmin): filter diubah sampai kosong, reset memulihkan nilai kontrol dan daftar awal.
Tidak ada kode aplikasi, timeout, atau assertion lama yang diubah.

## Verifikasi
Worker: `check.mjs` lulus; tes browser gagal startup di worktree (tanpa `node_modules`). Saya: patch diterapkan ke workspace utama, `node tests/check.mjs` lulus (262 berkas), `node tests/msa-portal-browser.mjs` PASS (685 dtk, 1/1). Tidak dijalankan: `npm.cmd test` penuh, stage3 lain.

## Kontrak yang berubah / Kebutuhan integrasi
Tidak ada / tidak ada.

## Serah terima
Path: `tests/msa-portal-browser.mjs`, berkas ini. Worktree `../abc-msa-wt/p8b-tes-ui` dan `p8a-kosmetik` tidak dipakai lagi; hapus atas persetujuan pengguna. Sisa: persen batang dasbor di tangkapan 390 px; tangkapan 360–1365 halaman identity-review/migration-readiness setelah P8a/P8c.
Usulan commit — Summary: `test(portal): cakup lembar Modul, jadwal, mutasi akun, reset filter`; Description: tambah assertion tertunda dari tinjauan P7; tes browser portal lulus.

## Susulan: persen batang dasbor tertutup nav di tangkapan 390 px
Akar: artefak tangkapan, bukan bug aplikasi. Nav `position:fixed` tergambar di tengah halaman pada `fullPage` dan menutup baris nilai; pengguna nyata tidak terdampak (body sudah `padding-bottom` 96 px). Perbaikan di `tests/msa-portal-browser.mjs` (`capture`): `#msa-navigation` disembunyikan sementara saat tangkapan penuh. `visibility:hidden` gagal (nav tetap tergambar), `display:none` berhasil. Terbukti: tes browser PASS (693 dtk) dan `msa-dashboard-390.png` memperlihatkan 50/79/71/63/54/83%. Penghapusan item dari "Sisa".
