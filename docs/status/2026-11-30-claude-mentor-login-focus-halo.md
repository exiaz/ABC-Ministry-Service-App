# Halo fokus kontrol login Mentor — Claude, 30 November 2026

Agent: Claude (orkestrator, dikerjakan langsung) · Branch: development · Base: development @ f183fcb · Status: IMPLEMENTED (CSS saja); verifikasi manual: belum · Produksi: NO-GO

## Perubahan
- `ui/msa-auth.css`: satu aturan baru setelah baris 191 — `.ui-auth :is(.ui-btn,input,select):focus-visible{box-shadow:0 0 0 2px var(--surface-100)}`. Spesifisitas (0,3,0) mengalahkan `box-shadow:none` (0,2,0) pada aturan sebelumnya.
- `docs/ui-overhaul/BRIEF.md` baris 140: temuan terbuka dari S1 ditutup untuk kontrol login, dengan catatan batasnya.

## Verifikasi (dijalankan)
- `npm.cmd run check` PASS (286 berkas); `npm.cmd test` 410/410; `git diff --check` bersih.
- Chrome (panel Browser, server statis lokal, `/mentor-account.html`, jendela 1024 px), Tab dengan papan ketik lalu tunggu transisi 180 ms: kata sandi, tombol tampilkan kata sandi dan tombol masuk memakai outline 3 px `rgb(29, 95, 153)` plus `box-shadow` putih 2 px. Kolom nama pengguna memakai outline ink 3 px dengan `box-shadow` transparan pada pembacaan pertama (kemungkinan masih transisi) dan tidak dibaca ulang setelah menunggu; tidak ada overflow horizontal.

## Belum diuji
- Lebar 360 px; kolom nama pengguna setelah transisi selesai; kontrol dasbor Mentor di luar `.ui-auth` (perlu sesi); perangkat fisik, Safari/iOS, pembaca layar.

## Kontrak yang berubah
Tidak ada (hook, teks, route, API tetap). Hanya satu aturan CSS dan satu baris dokumen.

## Kebutuhan integrasi
`sw.js` tidak ada di repo; tidak ada modul server baru.

## Serah terima
Tidak ada pekerjaan tersisa untuk paket ini. Terbuka: ukur dasbor Mentor dan 360 px saat ada sesi uji; keputusan `--type-body`; migrasi `.ui-state` `msa-users.js`/`msa-core.js`.

## Usul commit (Inggris)
Summary: `fix(ui): restore focus halo on Mentor login controls`
Description: Add a `:focus-visible` rule for `.ui-auth` buttons, inputs and selects so the 2 px light halo is not removed by `box-shadow:none`; close the Mentor-path item in `docs/ui-overhaul/BRIEF.md`.
