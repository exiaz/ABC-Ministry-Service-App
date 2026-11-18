# P6b2: integrasi akses Mentor dan Admin/PIC pada rangkuman kehadiran (orkestrasi Claude)

Agen: Claude (orkestrator) + worker Codex Sol (`delegate.mjs --to codex`, tugas `codex-p6b2-akses`, 388 detik) · Branch: development · Basis: 2e50f2b · Tanggal: 2026-11-14
Status: INTEGRATED di workspace, belum di-commit. Produksi: NO-GO

## Keputusan pengguna yang diterapkan
- Mentor: seluruh riwayat kelompok yang kini ditugaskan sebagai mentor tetap (bukan opsi paling ketat yang saya sarankan).
- Admin/PIC: cakupan diturunkan dari grant pairing (bukan izin rangkuman baru yang saya sarankan). Konsekuensi yang diterima pengguna: izin pairing kini juga izin baca kehadiran historis.

## Tinjauan orkestrator
Membaca `backend/msa-attendance-summary.mjs` utuh. Resolver cakupan terpusat (`:15-59`); identitas, revisi, status tautan dan penugasan efektif dicek di dalam transaksi dan diulang lewat `scopeKey` sebelum response (`:60-66,120`). Superadmin, Mentor tertaut tetap, dan PIC dengan permission aktif didukung; role `admin` legacy tanpa policy PIC, Mentor tanpa tautan atau hanya pengganti, akun/tautan dicabut dan scope ambigu 403. Kelompok/sekolah di luar cakupan 403, bukan data kosong.

## Risiko tersisa
- Sel kecil untuk PIC hanya menghilangkan `excused/absent/unmarked` pada `latest` (total < 3); `present` dan `total` tetap terlihat, jadi pada kelompok 1 siswa status hadir anak itu tetap terbaca. Sesuai kontrak P6a, tetapi PIC juga punya akses pairing ke kelompok itu.
- Penugasan Mentor bertanggal efektif memakai hari WIB saat ini; mentor yang baru bergabung melihat riwayat sebelum ia bergabung (keputusan pengguna).
- Query tambahan penugasan menambah pembacaan; overflow ditolak. Indeks komposit produksi dan Firestore nyata belum diuji. Tinjauan adversarial independen disarankan tetapi belum dijalankan.

## Verifikasi aktual (workspace utama)
- `node tests/check.mjs` 253 berkas lulus; `git diff --check` lulus.
- `node --test tests/msa-attendance-summary.test.mjs` 44/44; `npm.cmd test` **321/321**; `node tests/stage3.mjs --stage9b2` PASS.
- Tidak dijalankan: tes browser, `--visual`, suite stage3 lain, emulator nyata untuk skenario akses baru.

## Berkas
`backend/msa-attendance-summary.mjs`, `tests/msa-attendance-summary.test.mjs`, `docs/status/2026-11-14-codex-p6b2-akses-mentor-admin.md`, `docs/status/2026-11-14-claude-p6-model-akses-dasbor.md`, laporan ini.

## Serah terima
P6c (tampilan dasbor) kini dapat dibuat untuk Superadmin, Mentor tertaut, dan PIC. Tidak ada commit, push, merge, deploy.

## Usulan commit
Summary: `feat(attendance): batasi rangkuman ke Mentor tertaut dan PIC legacy`
Description: resolver cakupan terpusat dan dicek ulang dalam transaksi; Mentor melihat kelompok tetapnya, PIC pasangan sekolah/kelompok dari grant pairing dengan penyamaran sel kecil; peran lain tetap 403. 33 tes baru.
