# 2D: integrasi mutasi Mentor dan paket PIC program (Claude, orkestrator)

Agen: Codex Sol (`2d-mentor-pic`, 1033 dtk, laporan `2026-11-17-codex-2d-mentor-pic-program.md`, status PARTIAL) + Claude (verifikasi, integrasi) · Branch: development · Baseline: `d88e0ab` · Tanggal: 2026-11-17 · Status: IMPLEMENTED di balik `ABC_MSA_AUTHZ=1` + `ABC_MSA_AUTHZ_M3=1` + `test-*`. Produksi: NO-GO

## Perubahan (Codex)
- Mutasi Mentor: ganti Mentor tetap bertanggal efektif dan pengganti satu sesi, memakai fungsi asli `assignments.js` di dalam transaksi Firestore; revisi, tanda terima idempoten, alasan, audit; riwayat dan snapshot lampau tidak diubah; `mentors()` melaporkan `canChange` sesuai hak.
- PIC program: paket `program-pic` = `programs:read` + `events:read|create|edit` dalam program itu, masa maksimal 365 hari dan dibatasi hak pemberi (§12.2); hak program turun ke event di program itu saja; `programs:read` kini bercakupan organisasi/program dan dimiliki supervisor bawaan (memenuhi aturan subset tanpa sumber tambahan); teks pratinjau dampak dari server diperbarui.

## Verifikasi aktual
- Worktree (runner salinan tanpa gerbang unit): `--assignments`, `--partners`, `--authz` PASS; Stage 8/9A/9B.1/9B.2 PASS dengan flag mati dan `ABC_MSA_AUTHZ=1 ABC_MSA_AUTHZ_M3=1`; unit authz/store/migrasi/access/partners/assignments 81/81.
- Workspace utama: `node tests/check.mjs` 283 berkas; unit authz/store/access/partners/assignments 74/74; `npm.cmd test` 408 lulus, 1 gagal (`collab-hooks`, perubahan hook sesi lain yang belum di-commit).

## Belum
- **PIC program belum dapat membuat/mengubah event lewat HTTP:** `backend/msa-events.mjs` (`access`/rute event Stage 9) belum mengenali hak program; evaluator sudah benar (tes unit), tetapi rute event perlu memuat `programId` event ke resource yang dievaluasi. Paket lanjutan Codex.
- UI: tab Mentor masih baca-saja dan dialog PIC program menunggu paket UI.
- `tests/msa-portal-browser.mjs` masih gagal overflow halaman Pengguna karena perubahan `msa-shell.css` sesi lain yang belum di-commit (bukan paket ini).

## Kontrak yang berubah
Rute mutasi Mentor di `backend/msa-route.mjs`/`msa-assignments.mjs` (rincian di laporan Codex); paket `program-pic`; `programs:read` bercakupan `organization|program`.

## Serah terima
Worktree `../abc-msa-wt/2d-mentor-pic` (junction `node_modules` sudah dilepas) dapat dihapus.
