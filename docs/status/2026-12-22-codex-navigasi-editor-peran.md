# Navigasi dan editor Peran di layar pendek

Agent: Codex · Branch: development · Base: eedde03 · Date: 2026-12-22
Status: IMPLEMENTED · Production: NO-GO

## Summary
Pesan nama peran yang kosong menutupi Urungkan dan Simpan. Keyboard Android menutupi tombol konfirmasi. Di desktop, panel Buat atau catat terbuka di luar layar dan terpotong sidebar.

## Changes
- `msa-roles.html`, `msa-roles.js`, `ui/msa-roles.css` menyesuaikan viewport dengan keyboard di Chrome Android, menempatkan validasi di dekat field, dan memisahkan scroll isi dialog dari tombol. Fokus awal ada pada judul agar ringkasan dapat dibaca sebelum mengetik.
- `msa-shell.css` merapikan Kelola dan Akun di layar pendek. Daftar modul desktop bisa digulir terpisah. Panel tindakan terbuka di sisi kanan sidebar. Logo sidebar disembunyikan pada desktop dengan tinggi maksimal 500 px.
- `tests/msa-roles-browser.mjs` menambah regression test untuk validasi, tombol, hasil pencarian, dan lima tindakan di desktop.

## Kontrak yang berubah
Tambahan rol-label-error dan aria-describedby untuk validasi nama. Tidak ada perubahan hash, URL, payload, cakupan izin, aturan password, atau backend.

## Kebutuhan integrasi
- Tidak perlu bump cache sw.js atau modul server baru.
- Usulan indeks PROJECT_STATUS.md untuk 22 Desember — Navigasi dan validasi Peran di layar pendek, keyboard Android dan sidebar desktop.

## Actual verification
- Mode Uji passwordless, Superadmin fiktif. Chrome menguji pusat kontrol navigasi yang tampil pada 23 halaman, di awal dan akhir halaman, pada 360×740, 390×844, 740×320, 768×1024, 1024×600, 1365×740. Lulus 276 kombinasi. Link modul pertama dan terakhir juga dapat dijangkau di desktop.
- Buat atau catat diuji pada 360×640, 740×320, 1365×740/560/420/320. Semua pilihan lolos Playwright trial click, dengan scroll bila perlu. Test desktop gagal sebelum perbaikan dan lulus setelahnya.
- ADB BRP_NX1, Chrome Android. Cek error nama, alasan dan kata sandi, keyboard terbuka, pembatalan, pencarian Kelola dan tombol navigasi. Screenshot lokal di .emulator-data/navigation-20261222/. Mode Uji ditutup setelah pengujian.
- npm.cmd run check lulus 362 file. node --test tests/msa-roles.test.mjs tests/msa-roles-browser.mjs tests/ui-tokens.test.mjs tests/ui-state-markup.test.mjs tests/msa-portal-focus-browser.mjs lulus 20/20. node tests/pil-browser.mjs lulus 424 assertion. git diff --check bersih.

## Risks and open questions
Belum diuji pada iOS atau screen reader, seluruh kombinasi dialog dan akun, atau penyimpanan perubahan izin di perangkat. Dialog modal tetap membatasi interaksi ke dialog sampai ditutup.

## Serah terima
Codex selesai pada development dari eedde03. Perubahan .claude/launch.json dan screenshots/ milik tugas lain tetap terpisah. Tidak ada push atau deploy.
