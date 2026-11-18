# P6b: integrasi endpoint agregat kehadiran (orkestrasi Claude)

Agen: Claude (orkestrator) + worker Codex Sol (`delegate.mjs --to codex`, tugas `codex-p6b2`, 467 detik; percobaan pertama `codex-p6b` gagal karena format `--scope` saya, tanpa perubahan) · Branch: development · Basis: 329603b · Tanggal: 2026-11-14
Status: INTEGRATED di workspace, belum di-commit. Produksi: NO-GO

## Tinjauan orkestrator
- Otorisasi: `authorizeManager` (`backend/msa-accounts.mjs:45-52,68`) mensyaratkan role `superadmin` aktif, dicek sebelum dan sesudah pembacaan. Admin/PIC dan Mentor 403.
- Privasi: response hanya `groupId`, `groupName`, `schoolName`, `latest`, `trend`, hitungan; tidak ada `studentId` atau nama siswa. `attendanceHistory` tidak dibaca (spy di tes).
- Rute baru diletakkan sebelum pemeriksaan `url.search` dasbor lama; kontrak dasbor lama utuh.

## Menyimpang dari kontrak P6a (disetujui pengguna)
P6a menduga Mentor dan Admin/PIC melihat kelompoknya. Portal tidak punya pemetaan akun ke sekolah/kelompok untuk kehadiran (absensi memakai kredensial perangkat, `attendance.mjs:53-55`; adapter organisasi `attendanceAccess:false`, `msa-core.js:108`). Maka **hanya Superadmin** didukung; aturan sel kecil jadi tidak relevan. Dasbor untuk Mentor/Admin butuh keputusan model akses baru (Codex + pengguna) sebelum P6c bisa melayani mereka. Catatan: keputusan "Hanya Superadmin" diambil Claude atas dasar bukti kode dan arahan pengguna "do what you think best"; pengguna belum secara eksplisit menyetujui pembatasan ini.

## Berkas
`backend/msa-attendance-summary.mjs` (baru), `backend/msa-http.mjs`, `backend/msa-auth.mjs`, `tests/msa-attendance-summary.test.mjs` (baru, 11 tes), `docs/status/2026-11-14-codex-p6b-attendance-summary.md`.

## Verifikasi aktual (workspace utama)
- `node tests/check.mjs` 253 berkas lulus; `git diff --check` lulus.
- `npm.cmd test` **287/287** (276 + 11 baru); enam kegagalan di worktree Codex adalah artefak worktree (hook dan dependensi), tidak muncul di workspace utama.
- `node tests/stage3.mjs --stage9b2` PASS.
- Belum diuji: Firestore nyata. Query `serviceSessions` (`schoolId` + rentang `date`) kemungkinan butuh indeks komposit di produksi; emulator tidak memerlukannya. Biaya dan latensi belum diukur. Tidak dijalankan: tes browser, `--visual`, suite penuh stage3 lainnya.

## Serah terima
P6c (tampilan) hanya untuk Superadmin sampai ada model akses Mentor/Admin. Tidak ada commit, push, merge, deploy.

## Usulan commit
Summary: `feat(attendance): endpoint rangkuman kehadiran khusus Superadmin`
Description: GET /api/stage9b2/attendance-summary lewat dispatch portal; hanya hitungan, nama kelompok dan tanggal sesi; membaca batch terbaru tanpa menyentuh riwayat. Admin/PIC dan Mentor ditolak sampai ada pemetaan akses kehadiran. 11 tes baru.
