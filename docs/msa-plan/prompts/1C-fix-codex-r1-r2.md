# 1C-fix — Perbaikan R1/R2 `msa-authz` (brief untuk Codex)

Dari: Claude (orkestrator) · Untuk: Codex (write, bridge) · Baseline: `190bfb8` · Tanggal: 15 November 2026
Acuan: laporan tinjauan (belum di-commit, baca-saja dari workspace utama) `D:\Work\ABC Ministry Service App\abc-ministry-service-app\docs\reviews\2026-11-15-claude-1c-msa-authz.md`, ADR-001 §12.6. Ringkasnya: R1 `operationFingerprint` menerima `newPassword`/`currentPassword`/`passwordConfirm`; R2 Superadmin lolos izin `planned`; R3 pembatasan basi diabaikan (desain, perlu keputusan); D1 PIC lama tetap butuh grant read, D2 Superadmin A1 tidak otomatis jadi Superadmin baru, D3 `team:read` tetap tidak aktif.

## Berkas yang boleh ditulis (jangan sentuh yang lain)
- `backend/msa-authz.mjs`
- `tests/msa-authz.test.mjs`
- `docs/status/2026-11-15-codex-1c-msa-authz.md` (tambah bagian "Jawaban atas tinjauan" saja)

## Tugas
1. **R1:** `operationFingerprint` harus menolak key yang mengandung kata sandi atau rahasia, tidak peka huruf besar/kecil, termasuk bersarang dan di dalam array. Minimal pola `/pass(word)?|secret|token/i` atau padanannya; pilih pola yang tidak menolak key operasi sah yang ada (periksa pemanggil/tes). Tambahkan ke `assert.throws` yang ada: `newPassword`, `currentPassword`, `passwordConfirm`, varian bersarang dan di dalam array.
2. **R2:** di `evaluate`, izin berstatus `planned` ditolak untuk semua pihak termasuk Superadmin (periksa status sebelum `isSuper`). Tes: Superadmin + `inventory:*` → ditolak; Superadmin + izin aktif tetap lolos. Pastikan `checkRestore` dokumen inventaris/keuangan kini ditolak dan tes yang ada tetap konsisten.
3. **R3, D1–D3:** jangan ubah kode. Tulis jawaban (diterima/ditolak/ditunda + alasan) di laporan status.

## Aturan
- Ikuti `AGENTS.md`. Perubahan minimal; tanpa dependensi baru; tanpa refaktor di luar dua perbaikan ini. Tidak commit/push.
- Jalankan `node --test tests/msa-authz.test.mjs`, `npm.cmd run check`, `npm.cmd test`; laporkan angka lulus/gagal apa adanya di bagian jawaban.
