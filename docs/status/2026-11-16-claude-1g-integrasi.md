# 1G: uji penerimaan Fase 1 dan penerusan providerCheck — integrasi (Claude, orkestrator)

Agen: worker Sonnet 5.5 (`1g-penerimaan`, 384 dtk, laporan `2026-11-16-claude-1g-worker.md`) + Claude (perbaikan, verifikasi, integrasi) · Branch: development · Baseline: `eb7477d` · Tanggal: 2026-11-16 · Status: IMPLEMENTED di balik flag. Produksi: NO-GO

## Perubahan
- Worker: `tests/emulator/msa-authz-acceptance.test.mjs` + `msa-authz-fixture.mjs` (skenario 1, 3, 4/R3, 5, 8, migrasi), opsi `node tests/stage3.mjs --authz`, `providerCheck` diteruskan di cabang flag `msa-core.mjs`/`msa-events.mjs` (+ tes store).
- Orkestrator:
  - Fixture: server portal dibuat dengan nama namespace `test-auth-pilot-*` (syarat penjaga portal; root data tidak berubah); akun ke-2 dst. dibuat lewat daftar+tinjau tanpa tautan Mentor (hanya dua Mentor fiktif).
  - **Bug backend diperbaiki:** dengan `ABC_MSA_AUTHZ=1`, akun yang aksesnya hanya dari model baru membuat `listPrograms`/katalog Stage 8 dan katalog Stage 9 menjawab 500 (`v.m.permissions`/`v.g.permissions` dari dokumen legacy yang tidak ada). Kini `member`/`access` mengisi `m`/`g` dari hasil `evaluate` bila dokumen legacy tidak ada (`events:pic` tetap hanya kelayakan legacy). Flag mati tidak tersentuh.

## Verifikasi aktual
- `stage3 --authz` (penerimaan, runner salinan tanpa gerbang unit): 6/6 PASS.
- Unit authz/store/migrasi/access: 59/59. `npm.cmd test` workspace utama: 386 lulus, 1 gagal (`collab-hooks`, perubahan hook sesi lain yang belum di-commit).
- Stage 8/9A/9B.1/9B.2: 12/12 PASS (flag mati, `ABC_MSA_AUTHZ=1`, `+ABC_MSA_AUTHZ_M3=1`). `msa-access-browser` dengan M3: PASS.

## Belum
- Skenario 3 dan 8 diuji di tingkat store/fungsi, bukan HTTP (belum ada rute yang mengevaluasi penugasan event; API pemberian peran menunggu Fase 5). Audit penolakan skenario 8 menunggu Role Editor.
- Penjaga Superadmin §12.5, step-up §12.6, pemulihan versi §12.7.
- Gerbang unit `stage3` macet pada tes hook sesi lain; integrator harus menjalankan ulang `node tests/stage3.mjs --authz` asli setelah perubahan hook itu di-commit.

## Kontrak yang berubah
Opsi runner `--authz`. Dengan flag hidup, `member`/`access` mengembalikan `m`/`g` sintetis (`role:null`) untuk akses model baru.

## Serah terima
Worktree `../abc-msa-wt/1g-penerimaan` dapat dihapus.
