# P5-E · Cutover Admin dan pembersihan legacy

Worker: Codex (6.1 Sol Medium) · Mode: write · Ukuran: sedang, berisiko · Prasyarat: P5-B, P5-C terintegrasi; keputusan pengguna atas Fase D tertulis; persetujuan pengguna eksplisit untuk penghapusan berkas.
Baca dulu: `AGENTS.md`, `docs/ui-overhaul/PLAN-migrasi-admin.md`, laporan P5-0 (daftar cutover), laporan P5-B dan P5-C.

## Tujuan
`admin-server.mjs` menyajikan portal `msa-*` sebagai satu-satunya antarmuka Admin; `admin.html`, `styles.css`, dan modul klien lama yang tidak lagi dipakai dihapus tanpa kehilangan fungsi atau kontrol akses.

## Selesai bila
- Matriks paritas di laporan: tiap fungsi Admin lama → halaman baru + tes yang mencakupnya, atau "dipensiunkan atas keputusan pengguna (Fase D)". Tidak ada baris kosong.
- `admin-server.mjs`: peta `assets`, penanganan `usernamePilot`, dan penyisipan tautan pemulihan tidak lagi merujuk `admin.html`; `/username.html` berperilaku sesuai keputusan yang dicatat; header keamanan, CORS, dan rute API tidak berubah.
- `msa-session.js` dan `backend/msa-portal-session.mjs` tidak menaut ke halaman yang dihapus.
- Berkas dihapus hanya setelah `grep` membuktikan tidak ada impor/tautan/tes yang tersisa. Modul domain yang masih dipakai jalur Mentor (`data.js`, `scheduling.js`, dkk.) TIDAK dihapus.
- Seluruh suite lulus atau kegagalannya terbukti ada di baseline.

## Lingkup boleh
`admin-server.mjs`, `backend/msa-portal-session.mjs`, `msa-session.js`, `server.mjs`, tes terkait, penghapusan `admin.html`, `styles.css`, `secure-admin.js`, `admin-client.js`, `admin-*.js` yang terbukti tak terpakai.
Dilarang: mengubah kontrak endpoint, otorisasi, `firestore.rules`, data absensi; menghapus riwayat; tampilan halaman `msa-*` (kembalikan temuan ke orkestrator).

## Verifikasi
`npm.cmd run check`, `npm.cmd test`, seluruh flag `node tests/stage3.mjs` (`--a1`, `--a2-1` s.d. `--a2-4c`, `--stage8`, `--stage9a`, `--stage9b1`, `--stage9b2`, `--visual`), `tests/msa-portal-browser.mjs`, `tests/auth-pilot-browser.mjs`, `tests/windows-msa-launcher.mjs`. Jalankan baseline lebih dulu dan laporkan selisihnya.
