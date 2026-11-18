# P2 Jalur Mentor ke Pil (Claude Sonnet)

Baseline: b5dee3e (branch development, worktree agy-p2-jalur-mentor). Tanpa commit.

## Perubahan
- `mentor-account.html`: tautan `/styles.css` dihapus. Markup, id, name, data-*, ARIA dan string yang dicocokkan server tidak berubah.
- `mentor-account.css`: blok legacy (warna/ukuran lama, aturan input/tombol global 10px) diganti blok dasar Pil ringkas (brand, eyebrow, sr-only, badge, info-box, heading, success-panel, dialog/modal, form-row, back-btn). Blok U5 dipertahankan; `.btn` lama kini berlaku di seluruh halaman (modal, brand, tautan), bukan hanya `.ui-mentor`. Aturan `.btn.danger` ditambahkan.
- Kode render (`mentor-account.js`, `secure-mentor.js`, `account-devices-ui.js`) tidak diubah.

## Kontrak yang berubah
Tidak ada (hook, teks, assertion tes tetap).

## Verifikasi
- `node tests/check.mjs`: lulus (249 berkas).
- `node --test`: mentor-ui 2, backup-ui 3, activation-ui 4, msa-visual-contract 4, repository-contracts 9: semua lulus.
- Pratinjau visual 390 px (harness lokal dengan klien perangkat tiruan, data fiktif): masuk, beranda, absensi, modal tinjau, aktivasi, perangkat. Tanpa error halaman.
- Tidak dijalankan: suite emulator (`stage3 --a2-3/--a2-4a`), tidak ada node_modules/emulator di worktree; npm test penuh.

## Belum dikerjakan (batas)
- Beranda dan Absensi masih satu halaman bertumpuk (tanpa pemisahan layar D1/D2); butuh perubahan routing/logika.
- Bilah aksi lengket belum menggantikan nav saat absensi; progres D2 belum berupa cincin; baris siswa memakai ikon centang + "..." yang sudah ada.
- Strip hari tetap dari data (1 hari).

## Kebutuhan integrasi
`sw.js` tidak ada/tidak terkait; tidak perlu naik. Orkestrator menjalankan suite emulator A2.3/A2.4a.

## Serah terima
Berkas diubah: `mentor-account.html`, `mentor-account.css`, laporan ini.

Usulan commit — Summary: `feat(ui): halaman Mentor lepas styles.css, gaya Pil`
