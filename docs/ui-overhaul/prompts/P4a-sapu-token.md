# P4a · Sapu token: CSS halaman lama memakai token Pil

Worker: Antigravity (headless, tanpa shell) · Mode: write · Ukuran: kecil, mekanis
Baca dulu: `docs/ui-overhaul/prompts/00-aturan-worker.md`, `ui/msa-tokens.css`, `docs/ui-overhaul/BRIEF.md` bagian 3.1–3.3.

## Tujuan
Menghapus warna hard-coded dan sisa krem dari CSS halaman lama supaya P4 mulai dari satu sumber warna, tanpa mengubah tata letak.

## Selesai bila
- Tidak ada `#fff8d6` di repositori di luar berkas historis C10 dan prototipe `ui/absen*`, `ui/review*`.
- Setiap warna hex di berkas lingkup diganti token yang nilainya SAMA atau paling dekat menurut tabel BRIEF 3.1; warna yang tidak punya padanan dibiarkan dan didaftar di laporan (jangan membuat token baru).
- Tidak ada perubahan selektor, ukuran, jarak, atau struktur.

## Lingkup boleh (CSS saja)
`msa-shell.css`, `msa-intake.css`, `msa-visual.css`, `visual-studio.css`, `mentor-account.css`, `account-devices.css`.
Dilarang: semua `.html`, `.js`, `.mjs`, `tests/`, `ui/msa-tokens.css`, `ui/msa-components.css`, `styles.css`, `ui/pil*`, `ui/absen*`, `ui/review*`.

## Pekerjaan
1. Petakan tiap hex → token: `#fff`/`#ffffff` → `--surface-200`; `#c81e1e` → `--primary`; `#a31717` → `--primary-hover`; `#231f20` → `--ink`; `#5c5350` → `--ink-muted`; `#f6f6f6` → `--surface-soft`; `#f8ed32` → `--accent-yellow`; `#64a4d9` → `--accent-3`; `#1d5f99` → `--accent-3-text`; `#dae9f6` → `--blue-pale`; `#e8eaec` → `--line`; `#857a76` → `--control-border`.
2. Krem `#fff8d6` → `var(--surface-200)` untuk latar layar, `var(--blue-pale)` untuk bilah info.
3. `visual-studio.css` memuat warna pratinjau yang mungkin sengaja literal (contoh slot gambar); bila ragu, biarkan dan catat barisnya.
4. Jangan menyentuh aturan `transition:none` pada `#layout-preview`.

## Verifikasi
Worker tidak menjalankan tes. Laporkan per berkas: jumlah hex sebelum/sesudah dan daftar hex yang dibiarkan beserta alasan. Orkestrator menjalankan `check`, `npm.cmd test`, `tests/ui-tokens.test.mjs`, `stage3 --visual`, `--a2-3`, dan membandingkan tangkapan sebelum/sesudah (harus identik secara visual kecuali krem).
