# 2F-4 Field dan bagikan — Claude Sonnet, 28 November 2026

Status: selesai ditulis, belum di-commit. Cakupan: layar E1, E2, E3 dari `docs/msa-plan/SPEC-2F-rundown.md`. Tidak ada perubahan backend.

## Berkas
- Baru: `msa-rundown-field.html`, `msa-rundown-field.js`, `ui/msa-rundown-field.css` (membuka `/msa-rundown-field.html?org={org}&event={eventId}`; `#bagikan` membuka bagian berbagi).
- `admin-server.mjs`: tiga berkas baru masuk daftar aset.
- `msa-events.js` (`rundownCard`): "Buka Field versi N" dan "Bagikan Field ke grup" bila ada versi terbit. Pengguna yang hanya punya `rundown:read` (Master GET 403) memanggil `GET …/rundown/field`; 200 menampilkan tautan Field, status lain menyembunyikan kartu.
- `msa-rundown.js`: tautan "Buka Field versi N" di kepala bila `publishedVersion` ada.
- `docs/status/2026-11-28-claude-sonnet-2f-3.md`: butir integrasi pertama diperbarui.

## Perilaku
- E1: header dan butir persis dari respons server; klien tidak menghitung waktu. 404 = "Belum ada versi terbit", 401/403 = ditolak, lainnya = galat dengan "Coba lagi". Hanya versi terbit; tidak ada pratinjau draf.
- E2: penanda "Sekarang"/"Berikutnya" (ikon + teks) dari jam perangkat (Asia/Jakarta), hanya bila tanggal acara = hari ini; tanpa permintaan, tanpa perubahan data; diperbarui tiap 30 detik.
- E3: semua tombol nonaktif sampai kotak konfirmasi data pribadi anak dicentang. Bagikan gambar (`navigator.share` dengan file hanya bila `canShare`; bila tidak, nonaktif dengan penjelasan), Unduh gambar (PNG kanvas, blob URL dicabut), Unduh PDF (`window.print()`, CSS A4 landscape, hanya Field yang tercetak), Salin teks (cadangan: kotak teks terpilih bila clipboard ditolak). Tanpa dependensi atau CDN.

## Kontrak yang berubah
- ID/hook baru: `#field-root`, `#fld-h1`, `#fld-now`, `#fld-sheet`, `#fld-list`, `#bagikan`, `#fld-sh`, `#fld-confirm`, `#fld-msg`, `#fld-fallback`, `[data-share=image|download|pdf|copy]`, `data-act=retry`, `data-id` pada butir.
- Tidak ada perubahan kontrak API, route atau ID yang sudah ada.

## Kebutuhan integrasi
- `msa-session.js` sudah mendaftarkan `/msa-rundown-field.html` sebagai sub-halaman `/msa-events.html` (oleh orchestrator).
- Ikon berbagi/unduh tidak ada di sprite; tombol memakai ikon yang ada (`arrow-right`, `chevron-down`, `file-pen`, `clipboard-check`). Sprite di luar lingkup.
- CSS cetak menyembunyikan isi `#field-root` selain `#fld-sheet`, tetapi tidak elemen shell di luar `<main>` (bila ada); periksa di cetak sungguhan.
- Tes emulator dan Chrome resmi: 2F-5.

## Verifikasi
- `npm.cmd run check`: lulus (290 berkas).
- `npm.cmd test`: 452 lulus, hanya 4 kegagalan yang sudah diketahui (`tests/collab-hooks.test.mjs`/delegasi).
- Cek browser sementara (Playwright + Chrome, API tiruan, data fiktif; skrip di luar repo): 360 px dan 1365 px tanpa overflow horizontal, tanpa target <48 px, now/next benar, tombol nonaktif sampai dicentang, unduh PNG valid, salin teks, tampilan cetak hanya sheet, status 404/403/500. Tanpa galat konsol. Belum diuji: `navigator.share` sungguhan di ponsel, dialog cetak/PDF sungguhan, kontras diukur, pembaca layar.

## Serah terima
Orchestrator: tinjau diff, uji di perangkat sungguhan, commit.
