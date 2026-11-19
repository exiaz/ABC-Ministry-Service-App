# Audit ATT terhadap halaman MSA aktif

Agen: Claude · Branch: development · Basis: development @ c419f34 · Tanggal: 2026-11-16
Status: PARTIAL · Produksi: NO-GO

## Ringkasan
Artboard ATT1–ATT4 dan PDF audit menyasar PWA lama (`styles.css`, `app.js`, `sw.js`) yang sudah dihapus dari repo ini. Atas pilihan pengguna, prinsip audit B1–B5 dicek ulang pada halaman MSA aktif (`msa-*.html`, `ui/msa-*.css`, `msa-shell.css`). Hampir semuanya sudah terpenuhi; satu pelanggaran diperbaiki.

## Perubahan
- `msa-shell.css`: `.brand-copy` 10 px -> 12 px (B4, lantai teks 12 px).

## Sudah memenuhi (dibaca di kode, belum diukur di browser)
- Kontras teks: token `--ink-muted` #5c5350, `--control-border` #857a76 (B1/B2).
- Cincin fokus 3 px `:focus-visible` di semua shell (B2).
- Skip-link `#msa-skip` sudah ada (U2); target kontrol 48 px (B5).
- Tabel akses memakai `th scope`.

## Tidak diterapkan
- ATT1/ATT2 (daftar siswa, finalisasi "Belum diabsen", tanggal default): logika PWA lama tidak ada di repo; menyentuh aturan absensi (backend, bukan tampilan).
- M2/M3: butuh API Fase 2 yang belum ada (PLANNED).

## Kontrak yang berubah
Tidak ada.

## Kebutuhan integrasi
- Versi cache `sw.js`: tidak berlaku (PWA lama dihapus). Modul baru `server.mjs`: tidak.

## Verifikasi aktual
- 2026-11-19, checkout bersama @ 20a0b13 dengan perubahan lokal tugas lain: `npm.cmd run check` lulus (278 berkas), `npm.cmd test` 414/414 lulus. Belum diuji di browser/360 px; kontras tidak dihitung ulang.

## Serah terima
- Lingkup: `msa-shell.css`, berkas ini. Perubahan lokal milik tugas lain dipertahankan. Tidak ada commit.
