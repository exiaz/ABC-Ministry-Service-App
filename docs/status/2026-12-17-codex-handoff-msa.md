# Handoff MSA · UI Android, sesi dan absensi staf

Codex · 17 Desember 2026 · branch `development` · baseline `817ffbc` · kode terakhir `1d73ce0`
Status IMPLEMENTED di pilot lokal · Production NO-GO

## Status saat serah terima

Portal `http://127.0.0.1:4277/` merespons HTTP 200 saat handoff. Backend sesi dan absensi global sudah aktif setelah restart. Catatan “menunggu restart” di laporan transisi adalah status sebelum aktivasi. HTTP 200 hanya membuktikan portal dapat dibuka. Sesi akun perlu diperiksa terpisah.

**Pertahankan pilot yang sedang berjalan.** Start MSA setelah Stop membuat namespace emulator baru, menghapus perubahan sementara dan mengharuskan setup akun kembali. Arsip audit asli tetap terpisah. Pada pemeriksaan setelah restart global, ada tiga pelayanan, dua organisasi, satu role absensi dan dua grant. Sebelum restart tersebut, jumlah catatan absensi dan titik kantor di kedua organisasi sama-sama nol.

## Perubahan dan commit

| Commit | Hasil | File backend dalam commit |
|---|---|---|
| `20537de` | Perbaikan A01–A09 dan istilah Volunteer | `backend/msa-access.mjs`, `backend/msa-auth.mjs`, `backend/msa-invitations.mjs`, `backend/msa-roles.mjs`, `backend/msa-route.mjs`, `backend/msa-volunteers.mjs` |
| `4c082e2` | Pemeriksaan sesi independen berjalan paralel tanpa cache izin. Navigasi portal lebih cepat. | `backend/msa-portal-session.mjs` |
| `f5231a6` | Filter dan agenda paralel. Fokus kembali ke kartu asal jika revisi cocok. | Frontend dan test |
| `e3024bf` | Aktivasi pilot, satu absensi untuk ABC dan Yayasan, pemilih peta dan laporan gabungan | `local-auth-pilot.mjs`, `admin-server.mjs`, `backend/msa-office-attendance.mjs` |
| `1d73ce0` | Check-in singkat, Detail privasi, status dan error lokasi | Frontend dan test |

Semua perubahan backend di atas ada dalam riwayat branch. Pemeriksaan Git saat handoff tidak menemukan perubahan backend tertunda.

## Kontrak yang berubah

- Beranda dan Kelola membuka `/msa-office.html`. Tidak ada pemilih organisasi pada halaman absen. Pengguna menginginkan UI ringkas. Teks privasi lengkap tersedia melalui Detail privasi.
- Di pilot, `fictional-yayasan-abc` dan `fictional-abc-movement` memakai penyimpanan kantor yang sama di bawah ABC Movement. Satu UID memiliki satu slot per hari Asia/Jakarta untuk kehadiran atau izin. Titik, riwayat, tinjauan, pengecualian dan retensi ikut dibagi. Organisasi lain tetap terpisah.
- URL API dan pemeriksaan izin tetap memakai organisasi yang diminta. Izin review di salah satu organisasi memberi akses ke kumpulan bersama. Akun pemilik pilot dapat mencatat, meninjau dan mengatur titik. PIC terbatas tidak diberi akses. HTTP 403 pada `office-exceptions` sesuai dengan grant pemilik pilot yang tidak mencakup pengelolaan pengecualian.
- Ringkasan bulanan memakai `sharedOffice` agar laporan gabungan dan XLSX hanya menampilkan satu bagian absensi. Laporan keuangan tetap terpisah.
- Pengelola dapat memilih titik lewat OpenStreetMap, Lokasi saya atau koordinat manual. Hanya halaman absen mengizinkan gambar dari `tile.openstreetmap.org`. Peta dimuat atas tindakan pengelola. Lokasi check-in staf tidak dikirim ke penyedia peta.
- Setelah konfirmasi, browser diminta membaca lokasi satu kali dengan akurasi tinggi, tanpa cache, timeout 15 detik. Browser mengatur popup izin. Opsi tanpa lokasi setelah pembacaan gagal tidak memanggil GPS lagi. Server menilai radius dan akurasi. Batas akurasi 100 m, radius awal 150 m. Tidak ada deteksi Mock GPS di web.

## Verifikasi aktual

| Lingkungan | Hasil |
|---|---|
| Pemeriksaan umum versi global | `npm.cmd run check` lulus untuk 355 file. `npm.cmd test` lulus 469/469 sebelum revisi dialog terakhir. |
| Emulator dan Chrome | Check-in di ABC, penolakan duplikat, check-out di Yayasan, konflik izin dan pembatasan akses lulus. Lima uji browser dan laporan lulus, termasuk satu bagian absensi gabungan. |
| Revisi dialog terakhir | `node --check msa-office.js` dan `node --test tests/emulator/msa-office-ui.mjs tests/msa-office-attendance.test.mjs` dengan environment emulator berhasil. Kedua test lulus. Izin diberikan lewat Playwright dan penolakan disimulasikan. |
| Android, Chrome 376 px | Navigasi, agenda, formulir, halaman Kelola, peta asli dan dialog ringkas diperiksa pada tahap terkait. Empat tile peta dimuat. Status izin terakhir `prompt`. Tidak ada pengambilan posisi nyata, penyimpanan titik contoh atau absensi atas nama pengguna. |

## Kebutuhan integrasi

Tidak ada modul baru di `server.mjs`. Tidak ada bump `sw.js` dalam pilot. Integrator perlu mengecek cache PWA saat rilis. Usulan entri indeks `PROJECT_STATUS.md` adalah “17 Des 2026 · UI Android, sesi paralel dan absensi staf global aktif di pilot · lihat handoff Codex”. Belum ada push atau deploy.

## Serah terima

Codex menyelesaikan implementasi dan verifikasi lokal. Sebelum melanjutkan, baca `AGENTS.md`, status Git dan diff `git diff 817ffbc..1d73ce0`. Perubahan lokal lain di `.claude/launch.json` dan 32 screenshot `msa-stage9a-*` tetap di luar commit.

1. Untuk uji fisik, gunakan `tools/phone-cdp.mjs` pada tab pilot. Jangan mengisi password atau menyetujui izin lokasi atas nama pengguna. Jika sesi 401, minta pengguna login. Biarkan pengguna sendiri menguji popup native dan lokasi aktual.
2. Titik kantor nyata belum dikonfigurasi dalam pekerjaan ini. Tanpa titik aktif, pembacaan lokasi normal masuk antrean tinjauan. Penetapan titik memerlukan koordinat yang dikonfirmasi pengelola.
3. Sebelum penggunaan di luar pilot, tinjau kewenangan lintas organisasi, retensi koordinat dan migrasi data lama. Belum ada migrasi. Pemeriksaan radius tidak membuktikan keaslian lokasi.
4. Temuan sebelum aktivasi M3 yang perlu diverifikasi ulang bila dilanjutkan meliputi HTTP 503 rundown dan undangan, dua request sesi di Perangkat dan Akun Admin, serta tombol akun berulang. Angka sesi sekitar satu detik di audit awal belum menjadi tolok ukur setelah aktivasi M3.

## Bukti terkait

[Audit awal](2026-12-17-codex-audit-ui-adb.md) · [Perbaikan A01–A09](2026-12-17-codex-fix-ui-adb.md) · [Transisi dan kalender](2026-12-17-codex-transisi-portal.md) · [Absensi dan izin lokasi](2026-12-17-codex-absensi-kantor.md)
