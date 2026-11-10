# P4d · Halaman pengelolaan: komponen Pil tanpa desain baru

Worker: Claude Sonnet 5.5 (effort medium) · Mode: write · Ukuran: sedang · Prasyarat: P4b terintegrasi
Baca dulu: `docs/ui-overhaul/prompts/00-aturan-worker.md`, BRIEF 3.4–3.5 dan catatan "Belum ada desain" di 3.8, `docs/status/2026-11-04-claude-u6b-modul-pengelolaan.md`.

## Tujuan
Halaman pengelolaan yang belum punya mockup tampil konsisten dengan Pil hanya dengan memakai komponen bersama, tanpa mengarang fitur atau tata letak baru.

## Selesai bila
- `msa-core.html`, `msa-users.html`, `identity-review.html`, `migration-readiness.html`, `visual-studio.html`, `local-account-setup.html` memakai token dan komponen `ui-*`: kartu abu radius 40, baris kapsul, badge berikon, formulir kapsul 56, tabel yang berubah menjadi kartu di ponsel, keadaan kosong/memuat/galat.
- `local-account-setup.html` memuat `ui/msa-tokens.css` + `ui/msa-components.css` (sekarang hanya `msa-shell.css`).
- Informasi privat siswa (tanggal lahir, wali, alamat) tidak muncul di tempat baru mana pun.

## Lingkup boleh
Markup enam halaman di atas, kode render di `msa-core.js`, `msa-users.js`, dan modul halaman terkait (kelas, elemen, teks), `ui/msa-admin.css`, `msa-intake.css`, `visual-studio.css`.
Dilarang: logika izin/peran, `visual-studio.js` di luar render, aturan `transition:none` pada `#layout-preview`, harapan tes `msa-visual.test.mjs`, kerangka nav, `account-recovery.*` (sudah P3).

## Pekerjaan
1. Per halaman: daftar pola non-Pil (garis kiri tebal, sudut lancip, bayangan kartu, tombol bergaris merah, tabel melebar di 360) → ganti dengan komponen galeri.
2. Jangan menambah kolom, statistik, atau aksi yang tidak ada sekarang.
3. Uji data terburuk per halaman (daftar kosong, 50 baris, nama 40 karakter, peran ganda).

## Verifikasi
`node tests/check.mjs`, `npm.cmd test`, `node tests/stage3.mjs --a1`, `--a2-1`, `--a2-4b`, `--visual`, `--stage9a`. Tangkapan 360/390/768/1365 tiap halaman (terisi dan kosong).
