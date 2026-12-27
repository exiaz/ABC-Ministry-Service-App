# Keyboard Android di Volunteer, Pengguna, dan Keuangan

Agent: Codex · Branch: development · Base: 6ba394a · Date: 2026-12-28
Status: IMPLEMENTED · Production: NO-GO

## Summary

Pada viewport 360 × 396 px, tombol Terapkan filter dan Cari / Muat ulang berada di bawah keyboard. Di Catat nota, bilah aksi menutupi bagian bawah kolom Penjual pada 360 × 348 px.

## Changes

- `msa-session.js` menyesuaikan scroll saat focus atau resize pada lebar ≤1100 px dan tinggi ≤500 px. Form pencarian Volunteer dan Pengguna bergeser jika bagian bawahnya keluar dari viewport. Input dan textarea pada dialog bersama `.ptn-dialog` bergeser jika terlalu dekat atau tertutup bilah aksi.
- `tests/msa-portal-focus-browser.mjs` menguji tiga halaman dengan fixture fiktif. Test memeriksa posisi kolom dan aksi setelah viewport mengecil serta nilai yang diketik.

## Kontrak yang berubah

Tidak ada. API, izin, data dan teks UI tetap.

## Kebutuhan integrasi

Tidak ada perubahan cache atau modul server. Usulan indeks PROJECT_STATUS.md — Perbaikan scroll saat keyboard Android terbuka di tiga modul.

## Actual verification

- Android Emulator API 35 read-only, Chrome 124, server lokal port 18572, respons API fiktif via Playwright CDP. Tujuh pemeriksaan posisi dan hit target lulus tanpa horizontal overflow. Pencarian Volunteer dan Pengguna, Alasan perubahan, Penjual, Kategori biaya, Catatan dan Alasan nota. Tombol filter berakhir di y=228 dan y=220 px. Penjual berakhir di y=164 px sebelum tombol di y=280 px.
- Tap ADB pada tombol pencarian, buka detail Volunteer dan profil Pengguna, serta pilih ABC Movement di dropdown native. Tidak mengirim transaksi atau perubahan izin.
- `npm.cmd run check` lulus 368 file. `node --test --test-concurrency=1 tests/msa-portal-focus-browser.mjs tests/msa-volunteers-browser.mjs tests/msa-roles-browser.mjs tests/msa-number-input.test.mjs tests/service-card.test.mjs` lulus 7/7.
- Putaran pertama gagal karena fixture Volunteer kosong menyembunyikan pencarian. Fixture diperbaiki. Putaran paralel berikutnya timeout ketika membuka peran bawaan. Test Peran lulus pada putaran pertama dan pengulangan berurutan tanpa perubahan assertion atau timeout.

## Risks and open questions

Penyebab timeout sporadis Peran belum dipastikan. Belum diuji di HP fisik, TalkBack, browser lain, dialog modul lain atau dengan backend Firebase. Working tree memuat perubahan teks besar dari sesi sebelumnya.

## Serah terima

Emulator dihentikan dan port ADB dilepas. Ulangi di HP fisik dengan mengetik pada pencarian dan form Catat nota sambil memeriksa posisi tombol. Perubahan awal tetap terpisah.
