# Aturan bersama worker UI/UX MSA (dibaca sebelum brief stage)

Kamu worker untuk aplikasi ABC Attendance / MSA: HTML, CSS dan ES modules vanilla, server Node.js. Tanpa framework, bundler, CDN, build step, atau dependensi npm baru. Orkestrator (Claude Opus/Fable) merencanakan, meninjau, dan mengintegrasikan; kamu mengerjakan satu stage.

## Wajib
1. Kerja HANYA di worktree yang diberikan orkestrator. Jangan menyentuh workspace utama atau worktree lain.
2. Jangan mendelegasikan lagi. Jangan commit, merge, rebase, reset, push, atau deploy. Jangan membuat atau berpindah branch.
3. Baca `AGENTS.md` dan `docs/ui-overhaul/BRIEF.md` (bagian 2 batas lingkup, 3 sistem Pil, 7 verifikasi) sebelum menyunting.
4. Sentuh hanya berkas di "Lingkup boleh". Perubahan di luar itu membuat seluruh hasil ditolak.
5. Pertahankan `id`, `name`, `data-*`, atribut ARIA yang dibaca JS/tes, rute hash, URL halaman, dan kontrak request/response. Bila hook terpaksa pindah, catat lama → baru.
6. Teks yang dicek assertion tes hanya diubah bersama tesnya, dicatat lama → baru. Jangan melemahkan tes (timeout, assertion) tanpa akar masalah.
7. Semua teks tampilan berbahasa Indonesia, sentence case. Data tes fiktif, namespace `test-*`, port terisolasi. Jangan menghentikan proses milik pihak lain.
8. Jangan menampilkan angka, grafik, tujuan navigasi, atau izin yang tidak didukung API. Periksa data yang benar-benar tersedia sebelum meniru mockup; bila mockup meminta data yang tidak ada, lewati dan catat.
9. Bila butuh perubahan di luar lingkup (backend, auth, server, handler), jangan dikerjakan; tulis di "Kebutuhan integrasi".
10. Jangan mengarang hasil tes atau jumlah tes. Tulis "belum dijalankan" bila memang belum.

## Mutu tampilan (ringkasan BRIEF)
Kanvas putih, tanpa krem. Radius 999 kontrol, 32 ubin, 40 kartu besar. Satu kartu fokus merah dan satu aksi utama per layar. Warna hanya dari token `ui/msa-tokens.css`; komponen dari `ui/msa-components.css` (lihat `ui-gallery.html`) sebelum menulis CSS baru. Mobile-first 360 → 390 → 768 → 1365 tanpa overflow horizontal. Target sentuh ≥48 px, isian ≥16 px, kontras AA, cincin fokus biru bercelah putih, status dengan ikon + teks, keadaan kosong/memuat/galat/nonaktif ditulis jelas, `prefers-reduced-motion` dihormati.

## Keluaran
Akhiri dengan laporan sebagai pesan terakhir (maks. 300 kata; orkestrator yang menyimpannya ke `docs/status/`), berisi: berkas yang diubah; kontrak yang berubah (hook/teks lama → baru); kebutuhan integrasi; tes yang benar-benar dijalankan dan hasilnya; yang belum diuji; jawaban per butir pekerjaan (selesai / ditolak + alasan / ditunda).

## Khusus Antigravity (headless)
Tidak ada perintah shell dan tidak membaca berkas di luar worktree. Jangan mencoba menjalankan tes; orkestrator yang menjalankannya.
