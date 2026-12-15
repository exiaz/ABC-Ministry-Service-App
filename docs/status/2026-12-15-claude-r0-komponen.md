# R0 — Komponen dan ikon bersama

Agent: Claude · Branch: development · Base: development @ a7dee0c · Date: 2026-12-15
Status: IMPLEMENTED · Production: NO-GO

## Summary
Menambah 10 komponen redesign (semua aditif, awalan `ui-`) dan 32 ikon baru, lalu menampilkannya di bagian baru galeri. Tidak ada halaman `msa-*.html` yang diubah.

## Changes
- `ui/msa-components.css`: blok baru "R0" di akhir file (77 baris). Aturan class lama tidak diubah.
- `assets/icons/ui-sprite.svg`: 32 `symbol` baru (`ui-i-<nama>`); 32 ikon lama tidak diubah. Jalur ikon disalin dari `mockup ui_ux/redesign/mockup.js` dengan nama Lucide.
- `ui-gallery.html`: section baru `#g-r0` "Komponen redesign (R0)" sebelum "Lakukan".
- `ui/ui-gallery.css`, `ui/ui-gallery.js`: tata letak section baru dan stepper demo.

Komponen baru (reuse-first: stepper memakai `.ui-btn--icon` yang sudah ada):

| Komponen | Class |
|---|---|
| Judul bagian + lencana jumlah | `ui-section-head`, `__title`, `__aside`, `ui-count` |
| Kartu aksi | `ui-action-list`, `ui-action-card`, `__body`, `__title`, `__meta` |
| Lingkaran ikon (dipakai kartu, ubin) | `ui-disc` + `--yellow --blue --red --dark --sm` |
| Baris barang + jumlah | `ui-item-list`, `ui-item-row`, `__body`, `__title`, `__meta`, `__qty` |
| Stepper | `ui-stepper`, `ui-stepper__value` (tombol: `ui-btn ui-btn--icon`) |
| Ubin menu | `ui-tiles` (`--3`), `ui-tile` |
| Judul grup menu | `ui-group-label` |
| Penunjuk lokasi | `ui-crumb` |
| Bilah aksi bawah | `ui-actionbar`, `__summary`, `--static`; `ui-with-actionbar` untuk jarak isi |
| Label–nilai | `ui-kv` (`dl`) |
| Garis waktu | `ui-timeline`, `__item`, `__item--current`, `__title`, `__meta` |

Ikon baru: layout-grid, package, receipt, hand, scale, banknote, handshake, book-open, key, upload, clock, arrow-left-right, truck, camera, shield, log-out, phone, file, building, layers, door-open, arrow-down-to-line, arrow-up-from-line, lock, copy, share, filter, sliders-horizontal, minus, mail, menu, flag.

## Kontrak yang berubah
none. Tidak ada `id`, `name`, `data-*`, ARIA, route, endpoint atau teks tes yang diubah. Tidak ada aturan class lama yang diubah, jadi tampilan halaman yang ada tetap sama.

## Kebutuhan integrasi
- `sw.js` cache version: no (PWA lama sudah dihapus; file CSS dan sprite sudah ada di allowlist server).
- New modules in `server.mjs`: no.
- Proposed `PROJECT_STATUS.md` index line: R0 selesai: komponen redesign `ui-*` dan 32 ikon sprite tersedia di galeri, belum dipakai halaman.

## Actual verification
- `npm.cmd run check`: pass (338 file JS/MJS).
- `npm.cmd test`: 444/444 pass (termasuk `ui-tokens.test.mjs`: semua class berawalan `ui-`, semua ikon galeri ada di sprite).
- Browser (Edge via Playwright, server statis lokal): `#g-r0` pada 360 px dan 1365 px: overflow horizontal 0; semua `a/button/input` ≥ 48 px pada 360 px; ukuran font hanya 12/14/16/20 px dari token; tombol satu baris.
- Screenshot: `.emulator-data/pil-build/r0-gallery-360.png` dan `.emulator-data/pil-build/r0-gallery-1365.png` (folder git-ignored).
- Not tested: `tests/pil-browser.mjs` penuh (butuh emulator/Chromium Codex), pembaca layar, perangkat fisik. Screenshot 360 px diambil per elemen, jadi `ui-nav` fixed galeri ikut menumpuk di tengah gambar (artefak tangkapan, bukan bug).

## Risks and open questions
- Tint status `ok`/`bad`/`warn` (hijau, merah muda, kuning pucat) di mockup bukan token di `ui/msa-tokens.css` (di luar write scope). `ui-disc` hanya memakai token yang ada (yellow, blue-pale, primary, ink). Jika R-berikutnya butuh tint itu, tambahkan token lebih dulu.
- Radius kartu aksi/ubin memakai `--radius-lg` (32 px), bukan 24/20 px mockup, karena tidak ada token 24/20 px.
- Kartu aksi membungkus tombol ke baris bawah bila ruang kurang (pada 360 px untuk judul panjang). Sengaja, agar teks tidak terpotong.
- `.ui-actionbar` fixed (z-index 21) di atas `.ui-nav`; halaman pemakai harus menyembunyikan nav dan menambah `ui-with-actionbar`.
- File CSS/JS bertepi CRLF di working copy; blok baru ditambahkan dengan LF (Git menormalkan).

## Serah terima
- Task author and turn status: Claude, selesai; belum di-commit atau push.
- Baseline commit: a7dee0c; paths: `ui/msa-components.css`, `assets/icons/ui-sprite.svg`, `ui-gallery.html`, `ui/ui-gallery.css`, `ui/ui-gallery.js`, file status ini.
- Local changes of other tasks that are kept: none.
- Remaining work: R1–R10 memakai komponen ini.
