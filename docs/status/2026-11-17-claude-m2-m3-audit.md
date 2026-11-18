# Audit mockup M2/M3 dan ukur ulang absensi Mentor (ATT-0) — Claude

Agen: Claude (orkestrator) · Branch: development · Tanggal: 2026-11-17 · Status: AUDIT SELESAI; spesifikasi UI ditulis (`docs/ui-overhaul/SPEC-M2-M3.md`)

## Mockup M2/M3 (22 artboard)
Metode: render Chrome headless tiap artboard (iframe), pemeriksaan otomatis teks <12 px, kontras teks (AA), target <48 px, kontrol tanpa nama; tinjauan visual M2A, M2B, M2C, M3A, M3B, M3D, M3F, keadaan M2/M3.
- Kontras: 0 pelanggaran di semua artboard. Teks <12 px: 0. Kontrol tanpa nama: 0.
- Target <48 px: satu tautan blok 24 px tinggi di M2A, M2C, M2D, M3B, M3C (koreksi K3). ATT1–ATT3 memakai 44 px (Q4 PDF); keputusan pengguna ≥48 px. Kalender ATT2 7×48 px = 336 px + padding 2×16 px > 360 px: jarak/padding harus dikurangi.
- Temuan desain: organisasi tampil sebagai subjudul per halaman, berbeda dengan kapsul M1 (K1); M3D punya dua aksi merah dalam satu layar (K2); warna tag perlu palet terbatas (K4); dampak/batas kewenangan harus dari server (K5); kartu jumlah mitra butuh data API (K6).
- Yang sudah baik: semua layar dan keadaan brief ada; varian kontak tanpa izin; peringatan duplikat lunak; arsip dengan konfirmasi; dialog tugaskan dengan alasan wajib, batas kewenangan dan dampak; status ikon+teks; label tugas, tanpa nama peran teknis.
- Skor (kerangka impeccable audit): aksesibilitas 3, performa 4, tema 4, responsif 3, integritas 3 → 17/20 (Baik).

## PDF audit absensi
Dasarnya prototipe lama (`c42ef29`, `app.js`, `sw.js`), bukan kode sekarang. Keputusan pengguna: ≥48 px, tetap Baloo 2 + Nunito Sans; bagian Inter dan ikon PWA dibuang.

## ATT-0: kondisi absensi Mentor sekarang (pembacaan kode, belum diukur di browser)
Kode aktif: `secure-mentor.js` (daftar siswa), `mentor-attendance.js` (draf/finalisasi), `mentor-account.css`.
- B3 nama tombol unik: **sudah** ("Tandai <nama> hadir", "Ubah status <nama>").
- U1 tombol selesai lengket di atas nav: **sudah ada** bilah lengket `bottom: calc(var(--nav-height) + var(--safe-bottom) + …)`; ringkasan "N dari M siswa dicatat" + chip status ada. Kepadatan di 360 px dengan 72 siswa belum diukur.
- Q1 "Belum diabsen": **belum**. Status `unmarked` ("Belum Diabsen") ada, tetapi finalisasi **ditolak** selama masih ada siswa `unmarked`. Keputusan Q1 (otomatis Tidak Hadir dengan keterangan) mengubah aturan absensi dan kontrak data → paket Codex ATT-2, wajib menjaga riwayat dan jejak perubahan (AGENTS.md).
- Q2 tanggal default: alur Mentor sekarang berbasis jadwal penugasan (`serviceDate`), bukan `recentFriday()`; perlu dicek di browser apakah default = sesi terdekat.
- Batas ukur: tangkapan `screenshots/mentor-*.png` bertanggal 23 Oktober (sebelum overhaul); menjalankan `tests/emulator/mentor-attendance-ui.mjs` butuh runner penuh dan menimpa tangkapan tracked, jadi pengukuran browser (360/390, 72 siswa, ≥48 px, ≥12 px) dimasukkan ke paket ATT-1 sebagai tes baru.

## Kontrak yang berubah
Tidak ada (dokumen).

## Kebutuhan integrasi
Brief worker 2A (API mitra/jenis mitra), 2C (penugasan/divisi/tag), lalu UI; ATT-1 (UI + tes 72 siswa) dan ATT-2 (Codex, Q1) menunggu pilihan worker dan keputusan pengguna.

## Serah terima
Path: `docs/ui-overhaul/SPEC-M2-M3.md`, berkas ini. Tidak ada kode diubah; mockup/PDF pengguna tidak disalin.
