# Verifikasi Rundown di Chrome dan WebKit

Agent: Codex · Branch: development · Base: `6d1faf5` · Date: 2026-12-11

Status: PARTIAL · Production: NO-GO

## Ringkasan

Uji Rundown 2F dengan data fiktif lulus di Chrome dan Playwright WebKit 26.5 pada Windows. Cakupan baru memeriksa kontrol berbagi lewat keyboard dan alur salin manual ketika browser menolak akses clipboard.

## Perubahan

- `tests/emulator/msa-rundown-ui.mjs` menerima path executable WebKit melalui `ABC_RUNDOWN_WEBKIT_PATH`. Tanpa variabel itu, tes tetap menggunakan Chrome.
- Tes menemukan bagian berbagi dan kontrol lewat role serta nama aksesibel. Ia mengaktifkan konfirmasi dengan Space dan menekan Enter pada “Salin teks” ketika izin clipboard ditolak. Tes memastikan pesan status berisi instruksi salin manual, area teks menerima fokus, dan seluruh teks versi terbit dipilih tanpa menyertakan draf terbaru.

## Kontrak yang berubah

Runner browser 2F menerima `ABC_RUNDOWN_WEBKIT_PATH` sebagai opsi. Kontrak aplikasi, route, API, dan teks UI tidak berubah.

## Kebutuhan integrasi

Perubahan hanya pada tes dan laporan. Tidak ada perubahan cache atau modul server. Usulan indeks `PROJECT_STATUS.md` setelah integrasi adalah “11 Desember 2026 — Verifikasi Rundown di Chrome dan WebKit Windows.”

## Verifikasi

- `node tests/stage3.mjs --rundown` lulus pada kedua run, dengan dan tanpa `ABC_RUNDOWN_WEBKIT_PATH`. Pemeriksaan sintaks dan import mencakup 309 berkas. Regresi unit 441/441, HTTP emulator 1/1, dan browser 1/1 per run.
- Master dan Field diuji pada viewport 360 × 800, 768 × 1024, dan 1365 × 900. Halaman tidak melebar melebihi viewport. Screenshot WebKit 360 px diperiksa untuk Master dan Field.
- Clipboard diuji dengan simulasi penolakan izin pada browser. Uji perangkat fisik, Safari/iOS, pembaca layar, dialog cetak native, dan menu bagikan native tetap terbuka.

## Serah terima

- Baseline `6d1faf5`. Perubahan lokal ada di tes browser Rundown dan laporan ini. Working tree awal bersih.
- Untuk run WebKit, set `ABC_RUNDOWN_WEBKIT_PATH` ke executable yang dapat dijalankan oleh Playwright, lalu jalankan `node tests/stage3.mjs --rundown`.
- Verifikasi workbook di Excel dan Google Sheets sudah dicatat di [laporan sebelumnya](2026-12-11-codex-workbook-agenda-validation.md). Pemilihan varian M4 dan persetujuan Fase 3 Inventaris MVP masih terbuka.

## Commit proposal

Summary: `test(rundown): verify WebKit and keyboard copy fallback`

Description:
- Allow the Rundown browser test to run with Playwright WebKit.
- Verify keyboard confirmation, fallback focus, and published-only copy content.
