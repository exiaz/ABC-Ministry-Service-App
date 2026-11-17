# UI 2A/2C: halaman Mitra, Jenis mitra, Penugasan — integrasi (Claude, orkestrator)

Agen: worker Sonnet 5.5 `m2-ui` (370 dtk) dan `m3-ui` (456 dtk) + Claude (integrasi, perbaikan, verifikasi) · Branch: development · Baseline: `6af207e` · Tanggal: 2026-11-17 · Status: IMPLEMENTED di balik `ABC_MSA_AUTHZ=1` + `ABC_MSA_AUTHZ_M3=1` + `test-*`. Produksi: NO-GO

## Perubahan
- Worker: `msa-partners.html/js`, `msa-partner-kinds.html/js`, `ui/msa-partners.css`, `msa-assignments.html/js`, `ui/msa-assignments.css`, tes `tests/msa-partners-browser.mjs`, `tests/msa-assignments-browser.mjs`, laporan worker.
- Orkestrator:
  - `admin-server.mjs`: aset halaman/CSS baru. `msa-session.js`: ikon + grup menu Modul (Mitra, Penugasan di Ruang kerja; Jenis mitra di Pengelolaan). `backend/msa-access.mjs`: modul "Jenis mitra" untuk Superadmin di profil (tanpa itu halaman dialihkan ke Beranda).
  - **Bug backend diperbaiki:** di `backend/msa-authz.mjs` aturan kategori kontak berjalan sebelum pemeriksaan Superadmin, sehingga Superadmin absolut (K1) ditolak membaca kontak mitra. Aturan dipindah ke bawah `isSuper`, sejalan `students:private:read`. Tes Codex yang mengharapkan Superadmin ditolak diubah (lama: 403/`false` → baru: diizinkan), ditandai komentar di `tests/msa-authz.test.mjs` dan `tests/msa-partners.test.mjs`.
  - CSS: `select.ui-select`/`textarea.ui-textarea` kembali 56 px (aturan lama `msa-shell.css` memberi 44 px); kolom grid `.ptn-tools` dibatasi `minmax(0,1fr)` (overflow 360 px oleh deret chip); jarak ikon cari; tombol `⋯` dan kartu kandidat tidak lagi biru pekat/teks putih (aturan tombol lama `msa-shell.css`).
  - Tes: Mitra memberi grant `platform-superadmin` fiktif ke pilot (D2) dan memeriksa modul Mitra ada; Penugasan membuka `about:blank` sebelum membuka ulang hash yang sama (tanpa itu halaman tidak dimuat ulang).

## Verifikasi aktual
- `node tests/check.mjs` 283 berkas lulus; `npm.cmd test` 405 lulus, 1 gagal (`collab-hooks`, perubahan hook sesi lain yang belum di-commit).
- `tests/msa-partners-browser.mjs` PASS, `tests/msa-assignments-browser.mjs` PASS (tangkapan 360/390/768/1365 tanpa overflow, target ≥48 px, teks ≥12 px; diperiksa langsung di 360 dan 1365).
- Emulator `--partners`, `--assignments`, `--authz` PASS di workspace utama (runner salinan tanpa gerbang unit, sudah dihapus). `msa-access-browser` PASS.
- **Tidak lulus, bukan dari paket ini:** `tests/msa-portal-browser.mjs` gagal overflow di halaman Pengguna di workspace utama. Di worktree tanpa perubahan `msa-shell.css` sesi lain (`.brand-copy` 10→12 px, belum di-commit) halaman itu lolos; worktree berhenti kemudian di halaman Perangkat (timeout `#admin-devices`), belum dijalankan ulang. Perlu ditangani pemilik perubahan `msa-shell.css`.

## Belum
Tab Mentor baca-saja (mutasi Mentor belum ada di API); keadaan khusus lain sesuai laporan worker; tes Penugasan memakai API tiruan (`page.route`), integrasi nyata dicakup tes emulator `--assignments`.

## Kontrak yang berubah
Evaluator: Superadmin absolut kini boleh membaca kontak meski kategori akunnya bukan staf. Profil Superadmin memuat modul "Jenis mitra".

## Serah terima
Worktree `../abc-msa-wt/m2-ui`, `m3-ui` dapat dihapus (junction `node_modules` di `m3-ui` sudah dilepas setelah uji).
