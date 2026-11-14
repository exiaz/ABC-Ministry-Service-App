# P6c: tampilan Dasbor kehadiran (orkestrasi Claude)

Agen: Claude (orkestrator) + worker Claude Sonnet 5.5 (`delegate.mjs --to claude`, tugas `claude-p6c`, 130 detik, effort medium lewat variabel lingkungan, tidak diverifikasi) · Branch: development · Basis: b000921 · Tanggal: 2026-11-14
Status: IMPLEMENTED, belum di-commit pada saat laporan ditulis. Produksi: NO-GO

## Riwayat pemilihan pekerja (transparansi)
Pengguna memilih Antigravity, kuota Sonnet 4.6 habis; lalu Gemini 3.8 Flash (Medium) di Antigravity gagal (izin `read_file` ditolak di mode headless, tanpa keluaran, 550 detik); lalu Sonnet 5.5 via delegate berhasil.

## Perubahan
- Worker: `msa-dashboard.html`, `msa-dashboard.js`, `ui/msa-charts.js` (cincin dan batang kapsul murni, tanpa data bawaan, tabel sr-only sebagai alternatif teks), blok `body.msa-dashboard` di `ui/msa-admin.css` (46 baris, token saja).
- Orkestrator, penyajian: `admin-server.mjs` (tiga aset), `msa-session.js` (ikon `chart-column`, grup "Ruang kerja"), `backend/msa-portal-session.mjs` (modul `/msa-dashboard.html` lewat `probe(canRead)`: tampil hanya bila cakupan terbukti), `backend/msa-attendance-summary.mjs` (`summary.canRead`).
- Orkestrator, perbaikan celah yang ditemukan tes browser: lihat berikut.

## Kontrak yang berubah (disetujui pengguna atau perlu persetujuan)
Menyimpang dari P6a (perlu persetujuan pengguna): pilot memiliki lebih dari satu sekolah, sedangkan endpoint P6a mewajibkan `schoolId` (400) dan halaman tidak punya daftar sekolah, sehingga Superadmin tidak dapat memakai dasbor. Perbaikan aditif di `GET /api/stage9b2/attendance-summary`:
- respons selalu memuat `schools: [{id,name}]` (hanya sekolah dalam cakupan pemanggil, maks. 50, selain itu 413);
- bila ada lebih dari satu sekolah dan `schoolId` tidak diberikan: 200 dengan `groups: []`, `sessionsCounted: 0`, `notice: "Pilih sekolah untuk melihat rangkuman kehadiran."` (sebelumnya 400);
- allowlist respons: `periodWeeks groups sessionsCounted notice schools`.
Assertion lama → baru di `tests/msa-attendance-summary.test.mjs`: `keys(r,'periodWeeks groups sessionsCounted notice')` → `'… notice schools'` (3 tempat); `rejects(…400)` untuk sekolah ganda → 200 dengan `notice` dan `schools` (3 tempat). `tests/msa-portal.test.mjs`: tiga aset dasbor ditambahkan ke daftar aset yang diperiksa. `tests/msa-portal-browser.mjs`: jumlah nav 8 → 9; cabang `/msa-dashboard.html` di `verifyDestination`; langkah baru memotret dasbor nyata, dengan pemilihan sekolah, dan dengan data fiktif yang disuntikkan lewat `page.route` (26 pekan, nama kelompok sangat panjang, kelompok 1 siswa, sesi draft, kelompok tanpa absensi, keadaan kosong, 403, 500).

## Verifikasi aktual
- `node tests/check.mjs` 254 berkas lulus; `git diff --check` lulus.
- `npm.cmd test` **322/322**; `node --test tests/msa-attendance-summary.test.mjs` 45/45.
- `node tests/msa-portal-browser.mjs` PASS (584 detik). Run sebelum perbaikan sekolah gagal tepat pada celah di atas (alert "Pilih sekolah untuk rangkuman kehadiran.").
- Tangkapan dilihat orkestrator (390 dan 1365): kartu merah, ubin 2×2/4 kolom, batang kapsul dengan angka (1365), cincin per kelompok, pemilih sekolah di data nyata, keadaan kosong dan galat.
- `node tests/stage3.mjs --stage9b2` PASS pada versi akhir.
- Tidak dijalankan: stage3 lain (`--a1`, `--a2-*`, `--stage8`, `--stage9a`, `--stage9b1`, `--visual`); Firestore nyata; pembaca layar; perangkat fisik; 768 px dan 360 px hanya lolos pemeriksaan otomatis (overflow, target ≥44 px), belum dilihat.

## Keterbatasan dan sisa
- Pada tangkapan `fullPage` 390 px, nilai persen di atas batang tertutup bilah navigasi melayang (artefak tangkapan fullPage, bukan diuji pada viewport nyata); di 1365 px nilainya terlihat.
- Tab Volunteer (D4) dan layar detail per kelompok tidak dibuat (data belum ada / di luar lingkup). Layout desktop D11 belum dibandingkan dengan PDF desktop.
- Angka rata-rata pada kartu merah dihitung di klien dari titik tren (Σhadir ÷ Σtotal); label "N kelompok" menghitung kelompok dalam respons, bukan jumlah anak.
- Query `serviceSessions` (`schoolId` + rentang `date`) kemungkinan butuh indeks komposit di produksi; belum diuji di Firestore nyata. Tinjauan adversarial atas otorisasi belum dijalankan.

## Kebutuhan integrasi
Tidak ada perubahan `sw.js`/`firestore.rules`. `PROJECT_STATUS.md` perlu entri P6 oleh integrator.

## Serah terima
Path: `msa-dashboard.html`, `msa-dashboard.js`, `ui/msa-charts.js`, `ui/msa-admin.css`, `admin-server.mjs`, `msa-session.js`, `backend/msa-portal-session.mjs`, `backend/msa-attendance-summary.mjs`, tiga berkas tes, laporan ini.

## Usulan commit
Summary: `feat(portal): halaman Dasbor kehadiran dan pemilih sekolah pada rangkuman`
Description: halaman msa-dashboard dengan cincin dan batang kapsul bernilai angka, keadaan memuat/kosong/galat/tanpa izin; modul portal hanya untuk peran yang cakupannya terbukti; rangkuman kini mengembalikan daftar sekolah dan meminta pilihan sekolah lewat notice, bukan 400. Assertion tes berubah dicatat di laporan.
