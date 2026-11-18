# P4c · Portal Admin: Pelayanan dan Kalender (D8, D8b, D8c)

Worker: Claude Sonnet 5.5 (effort medium) · Mode: write · Ukuran: sedang–besar · Prasyarat: P4b terintegrasi
Baca dulu: `docs/ui-overhaul/prompts/00-aturan-worker.md`, BRIEF 3.4 (kartu pelayanan, badge, formulir, bottom sheet), mockup `.emulator-data/mockup-p4/D8-kalender.jpg`, `D8b-filter.jpg`, `D8c-kosong.jpg` (disalin orkestrator ke worktree), `docs/status/2026-11-04-claude-u6a-beranda-pelayanan-kalender.md` (hook yang sudah ada).

## Tujuan
Admin dapat memindai jadwal pelayanan dan statusnya dalam sekali lihat, memfilter, dan membuat/mengubah pelayanan lewat formulir yang jelas, di ponsel maupun desktop.

## Selesai bila
- Daftar Pelayanan dan Kalender memakai kartu pelayanan Pil: tinggi 104, radius 40, ubin tanggal berwarna menurut status, badge berikon (Terbit, Draf, Belum diisi, Dibatalkan), judul, tempat · PIC. Dibatalkan: judul dicoret, lebih redup, tetap ikon + teks.
- Filter (D8b) sebagai bottom sheet berisi chip pilihan (aktif hitam bercentang, tidak aktif abu), tombol "Atur ulang" abu : "Terapkan" merah; kapsul pemicu menampilkan jumlah filter aktif ("Status · 1"). Area sentuh 48, label tidak terpotong. Pakai kontrol filter yang SUDAH ada (`#calendar-filters`, `#calendar-filter-details`, `#event-filters`, `#filter-program`, `#filter-from`, `#filter-to`); filter Organisasi/Status hanya dibuat bila kontrolnya sudah ada di halaman. Jangan menambah parameter filter baru.
- Strip pekan D8 (Sen–Min dengan titik penanda) dan tab Minggu/Bulan hanya dipakai bila tampilan itu sudah ada di `msa-events.js`; bila belum, catat sebagai kebutuhan dan jangan menambah logika kalender.
- Keadaan kosong (D8c): ikon di lingkaran kuning, "Belum ada pelayanan", petunjuk, tombol "Buat pelayanan" (hanya bila `canCreate`), tautan "Atur ulang filter".
- Formulir buat/ubah (`#baru`): isian kapsul 56, label selalu terlihat, galat dengan garis 2px + ikon + pesan, tombol kirim menampilkan pemintal + teks. Dialog konfirmasi sebagai bottom sheet (Batal abu : utama merah = 1 : 1,4).
- Rute `#kalender` dan `#baru` tetap bekerja; alur reschedule tidak mengganti ID.

## Lingkup boleh
Markup `msa-events.html`, kode render di `msa-events.js` (kelas, elemen, teks), `msa-intake.css`, `ui/msa-admin.css`.
Dilarang: logika jadwal/validasi/kirim, pesan kesalahan dari server, `backend/msa-scheduling.mjs`, kerangka nav (P4b), `msa-core.*`.

## Pekerjaan
1. Petakan dulu hook dan teks yang dibaca tes `--stage8`, `--stage9b2`, `--a2-4c` dan `tests/auth-pilot-browser.mjs` baris sekitar 48; tulis daftarnya di laporan sebelum mengubah markup.
2. Terapkan kartu, filter, keadaan, lalu formulir. Kalender hanya menampilkan data yang dikembalikan endpoint yang sudah dipakai.
3. Uji data terburuk: 0 pelayanan, 40 pelayanan sebulan, judul 80 karakter, tempat tanpa PIC, semua dibatalkan.

## Verifikasi
`node tests/check.mjs`, `npm.cmd test`, `node tests/stage3.mjs --stage8`, `--stage9b2`, `--a2-4c`, `--a1`, `node tests/msa-portal-browser.mjs`. Tangkapan 360/390/768/1365: daftar, kalender, filter aktif, kosong, formulir (kosong, galat, mengirim), dialog. Catat kegagalan `stage9b2` yang sudah ada di baseline secara terpisah (jalankan baseline dulu).
