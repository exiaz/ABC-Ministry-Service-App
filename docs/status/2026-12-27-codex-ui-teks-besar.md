# Filter dan formulir MSA dengan ukuran teks HP yang besar

Agent: Codex · Branch: development · Base: 4100783 · Date: 2026-12-27
Status: IMPLEMENTED · Production: NO-GO

## Summary

Melanjutkan pemeriksaan dialog yang belum dibuka pada catatan terakhir. Di Chrome, pilihan pada beberapa dropdown terpotong walaupun halaman tidak mengalami horizontal overflow. Pada lebar 320 px dengan teks 200%, tombol Simpan peran juga turun sendiri dan bilahnya menutupi lebih banyak isi editor.

## Changes

- `ui/msa-roles.css` menyesuaikan filter, letak badge dan bilah simpan dengan ruang yang tersedia. Ringkasan pindah ke atas agar Urungkan dan Simpan tetap sejajar. Sudut tombol dialog dibatasi agar teks dua baris tetap berada di dalam tombol.
- `ui/msa-volunteers.css` menyesuaikan jumlah kolom filter dengan ukuran teks.
- `ui/msa-admin.css` mengurangi padding bertumpuk di profil Pengguna yang sempit dan menyesuaikan lebar kolom penugasan.
- `msa-finance.js` dan `ui/msa-finance.css` memberi ruang untuk pilihan badan hukum dan nota fisik. Penjelasan tentang nota yang hilang atau belum ada tetap terlihat di bawah pilihan.
- `tests/fixtures/msa-large-text.mjs` mengukur lebar opsi dibanding ruang teks dropdown dengan root font 200%. Dipakai di `tests/msa-roles-browser.mjs`, `tests/msa-volunteers-browser.mjs`, `tests/emulator/msa-a1-ui.mjs` dan `tests/emulator/msa-finance-ui.mjs`.

## Kontrak yang berubah

Tidak ada perubahan ID, atribut, URL, API, izin, data, atau teks yang dipakai assertion lama. Label UI Keuangan berubah dari “Pilih badan hukum…” menjadi “Pilih…”, “Nota asli disimpan” menjadi “Asli disimpan”, dan “Nota hilang / belum ada” menjadi “Tidak tersedia” dengan penjelasan. Nilai opsi tetap sama.

## Kebutuhan integrasi

- Tidak perlu perubahan cache atau modul server.
- Usulan indeks PROJECT_STATUS.md: perbaikan ukuran teks Peran, Volunteer, Pengguna dan Keuangan pada HP.

## Actual verification

- Chrome 159 desktop, Playwright, fixture fiktif. Pemeriksaan tambahan memakai emulasi skala teks OS 100%, 130%, 200% pada 320, 360 dan 390 px. Daftar, editor dan dialog Peran, daftar, filter dan detail Volunteer, profil dan konfirmasi Pengguna, nota serta tinjauan Supervisor tidak menunjukkan horizontal overflow halaman atau potongan nilai dropdown yang diperiksa pada putaran akhir.
- `node --test tests/msa-roles-browser.mjs tests/msa-volunteers-browser.mjs` lulus 2/2. Pemeriksaan awal nilai filter gagal pada CSS lama.
- `node tests/stage3.mjs --a1 --part=ui` lulus 1/1, `--finance-ui --part=ui` lulus 2/2 termasuk Absensi kantor, `--volunteers --part=ui` lulus 1/1. Putaran awal menemukan pilihan ABC Movement masih terpotong, lalu padding diperbaiki. Setelah kegagalan shutdown awal, pengulangan dengan XDG_CONFIG_HOME sementara dan tanpa usage reporting atau update notifier berhasil menutup emulator.
- `npm.cmd run check` lulus 368 berkas. `npm.cmd test` lulus 510/511. `node --test tests/local-msa-setup.test.mjs` mengulang kegagalan yang sama (2/3). Windows PowerShell menolak eksekusi `local-msa-password.ps1` lewat -File dengan `AuthorizationManager check failed`. Dialog tutup sebelum pemeriksaan tiga detik. Script, policy, dan tes itu tidak diubah.
- `git diff --check` untuk perubahan tracked lulus.

## Risks and open questions

Belum diuji di HP fisik, Safari, atau TalkBack. Opsi dinamis seperti nama organisasi yang sangat panjang belum dijamin muat. Indeks struktur kode mengarah ke workspace lama sehingga pemeriksaan memakai source di repo aktif.

## Serah terima

- Codex selesai di development, baseline 4100783. Cakupan ada di Changes dan laporan ini.
- Perubahan awal `.claude/launch.json` dan file untracked di `screenshots/` dibiarkan. Tidak ada push atau deploy.
- Ulangi tes dialog Windows di lingkungan yang mengizinkan script lokal. Tidak ada perubahan backend atau autentikasi.

## For the reviewer

Periksa lebar nilai dropdown dan posisi tombol saat teks diperbesar. Diff tracked dapat dilihat dengan `git diff 4100783 -- msa-finance.js ui tests`. Baca juga fixture baru dan laporan ini.
