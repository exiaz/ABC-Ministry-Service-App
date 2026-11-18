# P6: model akses dasbor kehadiran untuk Mentor dan Admin/PIC (penyelidikan read-only, Claude + Codex)

Agen: Claude (orkestrator) + Codex Sol read-only (`delegate.mjs --to codex --mode read`, tugas `codex-p6-akses`, 208 detik, tanpa perubahan berkas) · Branch: development · Tanggal: 2026-11-14
Status: PENYELIDIKAN SELESAI, menunggu dua keputusan kebijakan dari pengguna. Tidak ada kode diubah. Produksi: NO-GO

## Temuan (dari Codex; label "terbukti di kode" kecuali ditandai dugaan)
1. **Rantai identitas Mentor ada, tetapi belum tersambung ke portal.** A1 memberi UID/revisi terpercaya (`backend/msa-portal-session.mjs:26-31`). Reviewer menulis `msaAccounts.mentorLink` dan `mentorIdentityLinks/{mentorId}` (`backend/msa-registration.mjs:178-189`); Mentor mengonfirmasi `msaDeviceAssociations`; `personalIdentity` memuat revisi akun/link/asosiasi (`backend/msa-mentor-devices.mjs:60-67,86-97`). Portal belum menghubungkan seluruh rantai ini untuk keperluan kehadiran.
2. **Admin/PIC:** PIC legacy punya `adminAccounts.grants` dan `adminPairingPermissions` yang ditulis Superadmin (`backend/admin-accounts.mjs:47-54,74`). Tuple izin mencakup sekolah–kelompok–**sesi** (`backend/access-control.mjs:4`), dan izin pairing bukan izin rangkuman. Grant A1 organisasi/program belum cukup (`backend/msa-accounts.mjs:55-64`, `backend/msa-core.mjs:108`).
3. **Penugasan Mentor:** koleksi `defaultMentorAssignments`, `sessionMentorOverrides`, `mentorAssignmentSnapshots` dibaca server (`backend/firestore-emulator.mjs:115-130`); helper bertanggal ada di `assignments.js:8-29,39-68`. **Dugaan:** perhitungannya dapat dipakai ulang, tetapi **kebijakan akses historis** dan perluasan tautan satu-tuple belum ada. Backup melekat pada perangkat/kredensial, bukan akun (`backend/backup-assignments.mjs:40-56`).
4. **Alternatif layar absen tidak cukup:** grafik tiga sesi di layar absen adalah dua angka statis ditambah keadaan layar (`ui/absen-data.js:41`, `ui/absen.js:130-143`); `GET /api/attendance` membaca satu tuple, bukan tren (`backend/attendance-http.mjs:25-38`).
5. **Skenario tes adversarial untuk jalur B:** pengganti kedaluwarsa, mentor dipindahkan, akun/tautan/perangkat dicabut, revisi berubah di tengah transaksi, akses lintas sesi/kelompok (`backend/msa-mentor-devices.mjs:14,31-38`; `backend/attendance.mjs:122-124`).

Rekomendasi Codex: bangun jalur B dengan kebijakan historis eksplisit; alternatif layar absen tidak menyediakan tren dari server.

## Keputusan kebijakan yang dibutuhkan (privasi dan otorisasi)
1. **Mentor melihat sesi mana?** (a) hanya sesi yang ia layani (tetap atau pengganti pada tanggal itu, memakai snapshot penugasan), atau (b) seluruh riwayat kelompok yang kini ditugaskan kepadanya.
2. **Admin/PIC:** izin rangkuman baru yang eksplisit dan ditetapkan Superadmin per sekolah/kelompok, atau menurunkan cakupan dari grant pairing yang ada (tidak disarankan: izin pairing bukan izin rangkuman).

## Batas verifikasi
Codex tidak dapat menjalankan tes atau pemeriksaan cakupan indeks (hook read-only menolak); kesimpulan dari pembacaan sumber langsung. Dugaan di butir 3 belum dibuktikan dengan tes.

## Serah terima
Setelah keputusan, brief P6b2 (Codex, write) dan tinjauan adversarial disarankan sebelum integrasi. Tidak ada commit, push, merge, deploy.
