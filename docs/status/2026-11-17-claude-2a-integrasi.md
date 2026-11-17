# 2A: integrasi API direktori mitra dan izin Fase 2 (Claude, orkestrator)

Agen: Codex Sol (`2a-mitra`, 1290 dtk, laporan `2026-11-17-codex-2a-api-mitra.md`) + Claude (tinjauan, koreksi, verifikasi, integrasi) · Branch: development · Baseline: `47a30ed` · Tanggal: 2026-11-17 · Status: IMPLEMENTED di balik `ABC_MSA_AUTHZ=1` + `ABC_MSA_AUTHZ_M3=1` + `test-*`. Produksi: NO-GO

## Perubahan
- Codex: `backend/msa-partners.mjs` (jenis mitra bawaan, mitra per organisasi, kontak terpisah, duplikat lunak, audit, idempotensi, revisi), `backend/msa-route.mjs` (rute di bawah `/api/stage9a/`), pemasangan di `msa-auth.mjs` dan `backend/server.mjs`, delapan izin Fase 2 aktif + peran sistem, `msa-access.mjs`, tes unit/HTTP, tes emulator `--partners`.
- Orkestrator: aturan kontak diubah dari "tolak kategori volunteer" menjadi **daftar izin kategori staff/supervisor/leader** (akun tanpa kategori juga ditolak, sejalan §12.8) + tes baru di `tests/msa-authz.test.mjs`.

## Verifikasi aktual
- Unit authz/store/migrasi/access/partners: 68/68 (worktree); authz + partners di workspace utama: 39/39.
- `npm.cmd test` workspace utama: 396 lulus, 1 gagal (`collab-hooks`, perubahan hook sesi lain yang belum di-commit).
- Emulator (worktree, runner salinan tanpa gerbang unit): `--partners` PASS, `--authz` PASS, Stage 8/9A/9B.1/9B.2 PASS dengan flag mati dan `ABC_MSA_AUTHZ=1 ABC_MSA_AUTHZ_M3=1`; `msa-access-browser` PASS.

## Kontrak yang berubah
Rute mitra/jenis/kontak di bawah `/api/stage9a/` (rincian di laporan Codex). Katalog izin: `partners:read|write`, `partner-contact:read`, `team:read` aktif; baru `partners:kinds:manage`, `divisions:manage`, `tags:define`, `tags:assign`.

## Kebutuhan integrasi / Serah terima
UI 2A (`msa-partners.html`, jenis mitra) dan paket 2C (aturan tag untuk `divisions:manage`, tingkat pemasangan tag, `team:read` untuk delegasi PIC) menyusul. Worktree `../abc-msa-wt/2a-mitra` dapat dihapus.
