# 2G-4 · Wizard impor riwayat

## Changes

- Wizard lima langkah di `msa-import.js` memakai halaman dan stylesheet impor yang sudah disiapkan. Alurnya mencakup pemeriksaan XLSX, pilihan tab tersembunyi, pemetaan program per tab, filter pratinjau, konfirmasi baris, unduhan CSV, hasil, dan riwayat pembatalan.
- `tests/msa-import-browser.mjs` menyiapkan workbook fiktif dan API stub pada port terisolasi. Smoke test mencakup batas ukuran, penolakan tab kehadiran, alur impor dan pembatalan beserta payload, CSV, respons 403, `pageerror`, serta layout 360, 768, dan 1365 px.

## Kontrak yang berubah

Halaman `/msa-import.html` menggunakan endpoint 2G-3 melalui `msaFetch`. Pratinjau awal mengirim berkas tanpa pemetaan. Commit mengirim pemetaan eksplisit untuk tab riwayat aktif, referensi baris yang dikonfirmasi, dan alasan. Pembatalan mengirim alasan serta revisi batch terakhir dan menampilkan ID pelayanan yang dipertahankan. Halaman menampilkan bahwa kontak mitra dilewati.

## Kebutuhan integrasi

Orkestrator menambahkan tautan navigasi di `backend/msa-access.mjs` setelah review. Jalankan smoke test browser dan verifikasi 2G-5 dengan backend lokal dan data fiktif.

## Serah terima

- Pemeriksaan sintaks terbatas menggunakan V8 lulus untuk isi kedua skrip setelah deklarasi impor dan `import.meta` dikecualikan.
- Hook `[agent-collab:SCOPED_SHELL]` memblokir `node --check` dan `node tests/msa-import-browser.mjs`. Browser, aksesibilitas visual, dan integrasi backend belum diverifikasi.
