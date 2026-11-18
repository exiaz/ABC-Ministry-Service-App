# P3c · Sisa layar masuk: nada umpan balik dan alasan nonaktif

Worker: Claude Sonnet 5.5 (effort medium) · Mode: write · Ukuran: kecil (±1 jam)
Baca dulu: `docs/ui-overhaul/prompts/00-aturan-worker.md`, `docs/status/2026-11-09-claude-p3-orkestrasi.md`.

## Tujuan
Kotak umpan balik di portal dan Masuk Mentor membedakan info dan galat, dan setiap tombol utama yang nonaktif punya alasan tertulis.

## Selesai bila
- Pesan info (mis. "Pemeriksaan sesi ditunda…") tampil sebagai bilah biru berikon info; pesan galat sebagai bilah bertepi merah berikon. Tidak ada lagi info yang bergaya galat.
- Tombol Masuk/Daftar/Kirim yang nonaktif berwarna abu dan punya kalimat alasan di dekatnya yang terhubung lewat `aria-describedby`.
- Semua tes di bawah lulus tanpa mengubah assertion.

## Lingkup boleh
`msa-portal.js` (hanya fungsi `note` dan pemanggilnya), `mentor-account.js` (hanya penulisan ke `#account-feedback`), `msa-registration-ui.js`, `ui/msa-auth.css`, markup alasan nonaktif di `msa-portal.html`, `mentor-account.html`, `register.html`, `account-recovery.html`.
Dilarang: alur masuk/sesi/otorisasi, teks pesan yang dicek tes, berkas lain.

## Pekerjaan
1. Tiru pola yang sudah ada di `account-recovery.js`: `feedback(text, tone)` menyetel `data-tone`. Terapkan ke `note()` di `msa-portal.js` dan ke penulisan `#account-feedback` di `mentor-account.js`. Galat = `error`; lainnya tanpa tone atau `info`.
2. Pastikan gaya `[data-tone]` di `ui/msa-auth.css` berlaku untuk `#portal-feedback` dan `#account-feedback`, berikon (sprite `/assets/icons/ui-sprite.svg`).
3. Tambah teks alasan nonaktif (mis. "Isi nama pengguna dan kata sandi untuk melanjutkan.") hanya di tempat tombol memang bisa nonaktif; jangan mengubah kapan tombol dinonaktifkan.

## Di luar worker (orkestrator, butuh emulator)
Dua kegagalan baseline 10 November: `stage3 --a2-1` (`.msa-brand` tidak terlihat, `tests/emulator/msa-a2-1-ui.mjs:21`) dan `stage3 --a2-4b` (isian < 16 px di `mentor-account.html` sesudah masuk, `tests/emulator/msa-a2-4b-ui.mjs:17`). Worker boleh memperbaiki bila penyebabnya terlihat dari CSS di lingkup; jangan menebak.

## Verifikasi
`node tests/check.mjs`, `npm.cmd test`, `node tests/msa-portal-focus-browser.mjs`, `node tests/msa-portal-browser.mjs`, `node tests/stage3.mjs --a2-2`, `--a2-3`. Tangkapan 390 dan 1365: Masuk portal (info, galat), Masuk Mentor (info sesi, galat), Daftar (nonaktif), Pemulihan (permintaan, ruang peninjau antrean kosong dan terisi, dialog).
