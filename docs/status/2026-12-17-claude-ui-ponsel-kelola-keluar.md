# UI ponsel: Kelola, konfirmasi Keluar, landing PC (2026-12-17, Claude)

Dipicu uji di ponsel Android (adb reverse ke pilot lokal, data fiktif). Skill: modern-ui-ux (REFINE, web-pwa).

## Perubahan
- Landing/masuk PC: aturan lama `msa-shell.css` (`main.intake` max-width 520px, spesifisitas lebih tinggi) mengalahkan layout dua kolom `ui/msa-auth.css`, sehingga teks menumpuk di atas foto. Aturan dibatasi ke `:not([data-auth-screen])`.
- Kelola (≤1100 px): lembar modal gaya pengaturan ponsel. Scrim gelap (`body::after`, juga untuk menu Akun), kepala "Kelola" + tombol tutup, bagian berlabel dengan kartu putih per bagian, baris ikon + label + chevron.
- Label pendek hanya tampilan (`shortLabels` di `msa-session.js`); `aria-label` tetap label lengkap server dan memuat teks pendek (WCAG 2.5.3). Desktop sidebar tidak berubah selain label pendek.
- Konfirmasi Keluar (hanya portal): penangkap click fase capture untuk tombol `button[id$="logout"]`, dialog native "Keluar dari MSA?" (Batal/Escape/ketuk luar = tetap masuk). Tombol default menu akun diberi `id="msa-default-logout"`.
- `pageshow` dengan `persisted` (bfcache) memuat ulang halaman portal, agar gestur kembali tidak menampilkan snapshot layar masuk lama.

## Kontrak yang berubah
- Tes portal: setelah klik `#msa-logout`/`#portal-logout`, klik `dialog.msa-confirm button[value="1"]` (`tests/msa-portal-browser.mjs`, 2 baris). Halaman di luar portal tidak berubah.
- Teks tampilan tile Kelola: "Organisasi, program & keanggotaan" → "Organisasi", "Pengguna & izin akun" → "Pengguna & izin", "Tinjau identitas & perangkat akun" → "Identitas & perangkat", "Tinjau pemulihan akun" → "Pemulihan akun", "Kesiapan migrasi (baca saja)" → "Kesiapan migrasi" (nama aksesibel tetap).

## Validasi
- `npm.cmd run check`: 355 file lulus. `npm.cmd test`: 469/469.
- Ponsel (Chrome Android via DevTools): lembar Kelola, dialog Keluar (Batal), tanpa overflow horizontal (376 = 376).
- PC 1365 px (browser bawaan): landing dan layar Masuk dua kolom rapi.
- Belum dijalankan: `tests/msa-portal-browser.mjs` (memakai port pilot yang sedang dipakai sesi uji ponsel).

## Sisa
- Halaman portal sempat menampilkan kerangka "Draf pelayanan" sebelum sesi dimuat (kedip awal); belum diubah.
- 404 `/visual/published/welcome` pada pilot (slot foto belum diterbitkan; fallback tampil).
