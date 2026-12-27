# Pencarian Peran saat keyboard Android terbuka

Agent: Codex · Branch: development · Base: 4100783 · Date: 2026-12-28
Status: IMPLEMENTED · Production: NO-GO

## Summary

Saat ada perubahan izin, hasil pencarian mulai di y=236 px dan tertutup bilah Simpan yang mulai di y=230 px. Setelah perbaikan, kategori dan hasil “Ubah” terlihat di y=72–206 px.

## Changes

`msa-roles.js` menyesuaikan scroll saat kolom Cari peran atau Cari izin mendapat fokus atau viewport berubah, pada lebar ≤1100 px dan tinggi ≤500 px. Bilah Simpan dan navigasi tetap tersedia.

## Kontrak yang berubah

Tidak ada.

## Kebutuhan integrasi

Tidak ada perubahan cache atau modul server. Usulan indeks PROJECT_STATUS.md — Pencarian Peran di Chrome Android saat keyboard terbuka.

## Actual verification

- Android Emulator API 35 read-only, Chrome 124, viewport 360 × 396 CSS px saat keyboard terbuka. Server lokal port 18572 dan fixture fiktif dari tests/msa-roles-browser.mjs. Koneksi CDP awal timeout pada tab awal Chrome, berhasil setelah membuka about:blank.
- Dua assertion manual via Playwright CDP lulus. Cari “Tim” di daftar dan “Ubah” setelah mengubah izin. Kolom serta hasil pertama terlihat di atas bilah tanpa horizontal overflow. Tap ADB pada switch mengembalikan izin ke Nonaktif dan menutup keyboard.
- `node --test tests/msa-roles-browser.mjs tests/ui-state-markup.test.mjs` lulus 2/2. `node --check msa-roles.js` lulus.

## Risks and open questions

Belum diuji di HP fisik, TalkBack, atau browser lain. Banner terjemahan Chrome sempat menutupi bagian atas halaman sampai hilang. Pengujian memakai working tree dengan perubahan teks besar dari sesi sebelumnya.

## Serah terima

Perubahan sesi sebelumnya tetap terpisah. Untuk mengulang, buka Peran, ubah satu izin, lalu cari izin itu dengan keyboard Android terbuka. Pastikan switch bisa ditekan tanpa scroll tambahan.
