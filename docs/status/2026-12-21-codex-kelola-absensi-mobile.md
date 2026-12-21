# Kelola dan Absensi kantor di Android

Agent: Codex · Branch: development · Base: e0c2646 · Date: 2026-12-21
Status: IMPLEMENTED · Production: NO-GO

## Summary
Menu Kelola menjadi daftar seperti pengaturan HP. Delapan kategori mengelompokkan modul yang tersedia untuk akun aktif. Pencarian mobile muncul jika pilihan lebih dari enam. Absensi kantor memakai tab dalam satu baris di lebar yang diuji.

## Changes
- `msa-session.js` dan `msa-shell.css` mengatur kategori, pencarian label dan kategori, fokus, ruang gulir di atas keyboard, serta label navigasi 12 px.
- `ui/msa-partners.css` menyesuaikan tab, kartu, judul, field dan tombol khusus Absensi kantor. Tombol utama mobile tinggi minimum 52 px dan kontrol lain minimal 48 px.
- `tests/msa-portal-browser.mjs` memeriksa urutan link, hasil pencarian kategori, kondisi kosong dan reset saat menu ditutup.

## Kontrak yang berubah
Urutan link dalam assertion portal mengikuti kategori baru. Daftar URL yang diharapkan tetap sama. Heading kategori berubah dari p ke h3. Tidak ada perubahan endpoint, izin, login, ID atau hash route.

## Kebutuhan integrasi
- Tidak perlu bump cache sw.js atau modul server baru.
- Usulan indeks PROJECT_STATUS.md untuk 21 Desember 2026 — Kelola per kategori dengan pencarian mobile dan perbaikan proporsi Absensi kantor.

## Actual verification
- Chrome Android BRP_NX1 via ADB, Mode Uji fiktif, 376 × 715 CSS px. Periksa Beranda, Saya, Titik kantor, form tambah tanpa menyimpan, menu Kelola, pencarian dan navigasi. Saat keyboard terbuka, batas bawah item terakhir 407 px dan visual viewport 431 px.
- Chrome Mode Uji 360, 390, 768, 1365 px lulus. Empat tab satu baris setinggi 48 px, tanpa overflow horizontal halaman dan dialog. Pencarian dan reset diuji pada tiga lebar mobile.
- npm.cmd run check lulus 361 file. node --test tests/msa-portal-focus-browser.mjs tests/ui-tokens.test.mjs lulus 7/7. node tests/pil-browser.mjs lulus 424 assertion.
- ABC_PORTAL_PART=auth node --test tests/msa-portal-browser.mjs lulus 1/1 pada percobaan kedua tanpa perubahan timeout. Percobaan pertama timeout saat menunggu Perangkat siap. Pemeriksaan keyboard terakhir dilakukan terpisah di HP.

## Risks and open questions
Penyebab timeout awal belum dipastikan. Belum menguji iOS, screen reader, semua modul secara visual atau suite emulator penuh.

## Serah terima
Codex selesai di development dari e0c2646. Lingkup sesuai daftar Changes. Perubahan .claude/launch.json dan screenshots/ milik pekerjaan lain tetap terpisah. Tidak ada push atau deploy.
