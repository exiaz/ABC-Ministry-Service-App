# 2026-11-19 · Claude (Sonnet) · S1 tindak lanjut M1/M3

Branch `development`, baseline `1f8e0cb`. Tanpa commit/push. Berkas bertumpang tindih milik worker lain (`msa-access.js`, H1) tidak disentuh.

## Perubahan
1. `msa-session.js`: kapsul organisasi sementara. Bila sessionStorage sesi ini punya petunjuk `msa-org:*`, `resumeMsaSession` memasang `#msa-org` berisi "Memuat organisasi…" (`aria-busy`, `role=status`) selama `/api/portal/session` dimuat. Galat jaringan/timeout/5xx (bukan 401/403) menampilkan "Daftar organisasi gagal dimuat" + "Periksa sambungan internet, lalu coba lagi. Tidak ada data yang berubah." (`role=alert`) dan tombol "Coba lagi" (muat ulang), tanpa mengalihkan ke Beranda. Tanpa petunjuk organisasi, perilaku lama (kembali ke Beranda) tetap. Kapsul sementara dilepas `removeShell` saat shell terpasang.
2. `msa-assignments.js`: dialog kandidat menampilkan galat server dengan "Coba lagi" yang benar-benar memuat ulang pencarian (sebelumnya tombol ada tetapi tidak berfungsi di dalam dialog). Urutan Divisi/Tag: input angka tetap, ditambah tombol Naik/Turun (`data-order`, aria-label, ≥48 px; angka tidak turun di bawah 0).
3. `ui/msa-assignments.css`: gaya `.asg-order`.
4. Tes: `tests/msa-access-browser.mjs` bagian 7 (memuat + galat jaringan + coba lagi); `tests/msa-assignments-browser.mjs` langkah 3b (kandidat gagal + coba lagi) dan urutan divisi/tag lewat tombol (nilai terkirim 1 dan 2).

## Item 2 (katalog supervisor program): TIDAK dikerjakan, perlu Codex
`GET /assignments/catalog?programId=` memang menerima `programId`, tetapi UI tidak punya sumber `programId` untuk supervisor yang hanya berizin cakupan program: profil sesi hanya memuat modul, bukan id program; `GET /api/stage8/.../programs` memerlukan `programs:read` tingkat organisasi (`backend/msa-core.mjs` `listPrograms`). Usulan Codex: tanpa `programId`, `catalog` mengembalikan program yang berizin `assignments:manage` (loop per program sudah ada di handler), atau profil sesi menyertakan id program yang dikelola.

## Tes
- `npm.cmd run check`: lulus (278 berkas).
- `node --check` keempat berkas JS/MJS yang diubah: lulus.
- `ABC_MSA_AUTHZ=1 node tests/msa-access-browser.mjs`: LULUS (1/1), dua kali berturut-turut, setelah port bebas. Perbaikan tes saja: langkah 7 memakai `/msa-access.html` (halaman yang memanggil `resumeMsaSession`), bukan `/`; assertion "tanpa pengalihan" memakai pathname itu; setelah "Coba lagi" tes menunggu `#msa-org-error` lepas dan `networkidle` (tanpa itu muncul galat teardown Firestore "client has already been terminated" dari permintaan sesi yang masih berjalan).
- `tests/msa-assignments-browser.mjs`: dilaporkan orkestrator lulus (1/1); tidak saya jalankan ulang.
- `npm.cmd test` dan `node tests/stage3.mjs --assignments`: belum dijalankan.

Catatan cakupan: kapsul memuat/galat hanya berlaku di halaman yang memakai `resumeMsaSession`, tidak di `/` (Beranda memakai fetch sendiri di `msa-registration-ui.js`). Placeholder tidak ditambahkan ke Beranda.

## Kontrak yang berubah
Tidak ada kontrak API. Tambahan DOM: `#msa-org` sementara, `#msa-org-error`, `[data-order]` di dialog Divisi/Tag. Teks baru: "Memuat organisasi…", "Daftar organisasi gagal dimuat", "Naik", "Turun".

## Kebutuhan integrasi
Katalog supervisor program (lihat item 2) untuk Codex. Jalankan ulang kedua tes browser di jendela pilot kosong sebelum integrasi.

## Serah terima
Path: `msa-session.js`, `msa-assignments.js`, `ui/msa-assignments.css`, dua tes browser di atas. Perubahan lokal lain (`msa-access.js`) milik H1, dipertahankan.
Usulan commit. Summary: `feat(ui): keadaan memuat/galat kapsul organisasi dan urutan naik/turun`. Description: kapsul "Memuat organisasi…" dan galat jaringan dengan "Coba lagi"; dialog kandidat bisa dicoba ulang; tombol Naik/Turun pada urutan divisi/tag; assertion tes ditambah.
