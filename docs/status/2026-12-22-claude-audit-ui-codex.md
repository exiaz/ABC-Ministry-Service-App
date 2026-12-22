# Audit hasil UI Codex dan perbaikan temuan

Agent: Claude · Branch: development · Base: development @ acd6b95 · Date: 2026-12-22
Status: IMPLEMENTED · Production: NO-GO

## Summary
Audit atas `f48d978`, `eedde03` dan `acd6b95`. Klaim yang diuji ulang terbukti. Tujuh temuan UI diperbaiki, termasuk draft Peran yang hilang tanpa peringatan.

## Changes
- `msa-roles.js`: konfirmasi sebelum meninggalkan draft (tautan, Back, reload); kategori izin kembali ke keadaan semula setelah pencarian dikosongkan; pencarian Peran hanya memakai nama dan badge; error server umum tampil di bawah semua field, bukan di field kata sandi; bar simpan hilang begitu simpan berhasil.
- `msa-session.js`: sidebar desktop menggulir ke menu halaman aktif saat shell dipasang.
- `msa-session.js` mengekspor `msaConfirm(title,text,action)` dari dialog Keluar yang sudah ada. Konfirmasi draft dan Urungkan di `msa-roles.js` memakainya sebagai pengganti `confirm()`, yang tombolnya tampil Cancel/OK di HP uji.
- `msa-intake.css`: aturan `summary` dan `a` halaman Pemulihan akun dibatasi ke `main`, sehingga tombol Kelola tidak lagi 44 px.
- `ui/msa-components.css`: font `.ui-btn` kembali ke `--type-button` (16 px), atas keputusan pengguna.
- `tests/msa-roles-browser.mjs`: regression test untuk perubahan Peran dan sidebar.

## Kontrak yang berubah (mandatory, for other agents)
none untuk `id`, hash route, URL, endpoint dan payload. Perilaku baru: `hashchange` dan `beforeunload` di halaman Peran meminta konfirmasi jika bar simpan terlihat. Test: `dialog` native → `.msa-confirm`, kecuali reload.

## Kebutuhan integrasi (for the integrator)
- `sw.js` cache version: no
- New modules in `server.mjs`: no
- Proposed `PROJECT_STATUS.md` index line: 22 Desember 2026 — Audit UI Codex, perlindungan draft Peran dan perbaikan navigasi kecil.

## Actual verification
- `npm.cmd run check` 362 file; `npm.cmd test` 470/470; `tests/msa-roles-browser.mjs` lulus; browser suite fokus portal, Penugasan, Mitra, Rekap dan Volunteer 6/6; `tests/pil-browser.mjs` exit 0.
- Kode lama gagal pada assertion pencarian, kategori, konfirmasi draft dan sidebar.
- Mode Uji di Chrome: 27 halaman pada 360, 390, 768 dan 1365 px tanpa overflow horizontal pada tampilan awal (sebelum perbaikan). Setelah perbaikan: menu aktif terlihat pada 1365×740, 1365×420 dan 1101×700; tombol Kelola di Pemulihan akun 44 → 76,5 px; logout dengan draft tidak terhalang.
- `msa-portal-browser` per bagian: `auth`, `owner` dan `pic` masing-masing lulus 1/1 pada percobaan pertama.
- Simpan Peran di Chrome terhadap backend emulator (salinan sementara Mode Uji, sudah dihapus): buat, ubah dan arsip menghasilkan revisi 1–3 dan riwayat yang sesuai; tab kedua dengan revisi lama ditolak dan error tampil di luar field kata sandi.
- HP BRP_NX1 lewat ADB: keyboard, dialog dan pencarian Kelola diperiksa sebelum perbaikan. Setelah perbaikan, tombol Back dengan draft meminta konfirmasi, draft tetap ada setelah dibatalkan, dan tombol Kelola di Pemulihan akun selebar 80,7 px.
- Setelah dialog diganti: check 362 file, unit 470/470, `msa-roles-browser` 4 kali berturut-turut, fokus portal 2/2 dan `msa-portal-browser` bagian `auth` (termasuk Keluar) lulus. Di HP BRP_NX1: Back membuka dialog, Back kedua menutupnya tanpa menghapus draft, Batal pada Urungkan mempertahankan draft, dan Tinggalkan kembali ke daftar Peran.
- Suite emulator, satu emulator terisolasi per file: API 59/59 file lulus; browser 23/26 file lulus. Gagal: `msa-stage9a-ui`, `msa-stage9b1-ui` (2 test) dan `msa-stage9b2-ui`, semuanya pada assertion font kontrol minimal 16 px. Dengan assertion itu diganti pencatatan di salinan sementara (sudah dihapus), ketiganya lulus sampai akhir.
- Setelah font `.ui-btn` kembali 16 px: ketiga file test kalender lulus tanpa perubahan test; 9 file browser lain (worst-data, keuangan, kantor, laporan, inventaris, Volunteer, cerita, jenis konten, absensi Mentor), check 362 file, unit 470/470, `pil-browser` dan `msa-roles-browser` lulus. Mode Uji sebagai Superadmin, semua halaman MSA pada 360 dan 390 px (tampilan awal): tidak ada overflow horizontal, teks tombol terpotong atau error halaman.
- Not tested: `local-demo-recovery` dan `stage3-startup` (tidak terkait perubahan UI ini), iOS, screen reader.

## Risks and open questions
- `.ui-btn` sempat 15 px sejak `e0c2646` (Antigravity, 21 Desember), bertentangan dengan `docs/ui-overhaul/BRIEF.md` baris 73. Sudah diperbaiki. Beberapa aturan khusus halaman tetap 14 px pada layar sempit (Peran, Laporan, Mitra, Absen kantor); belum diubah.
- Tab Chrome headless crash dua kali saat audit panjang, tidak terulang pada tiga percobaan terpisah. Penyebab belum pasti.
- Konfirmasi reload atau menutup tab tetap memakai dialog browser; teksnya tidak bisa diatur aplikasi.

## Serah terima
- Task author and turn status: Claude, selesai.
- Baseline commit: acd6b95; paths: file pada Changes dan laporan ini.
- Local changes of other tasks that are kept: `.claude/launch.json`, `screenshots/`.
- Remaining work: none.
