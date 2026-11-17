# 2C: integrasi API penugasan, divisi dan tag (Claude, orkestrator)

Agen: Codex Sol (`2c-penugasan`, 1635 dtk, laporan `2026-11-17-codex-2c-api-penugasan.md`, status PARTIAL) + Claude (tinjauan, verifikasi, integrasi) · Branch: development · Baseline: `aea18c8` · Tanggal: 2026-11-17 · Status: IMPLEMENTED SEBAGIAN di balik `ABC_MSA_AUTHZ=1` + `ABC_MSA_AUTHZ_M3=1` + `test-*`. Produksi: NO-GO

## Perubahan
`backend/msa-assignments.mjs` (PIC/tim/divisi per event, pratinjau batas + dampak dari server, kandidat ≤20, status, jumlah tim), `backend/msa-tags.mjs` (katalog palet tetap, tingkat `superadmin|manager|supervisor`, tolak diri sendiri/lintas organisasi, seed `fulltimer`), evaluator: `divisions:manage` butuh kategori staf ke atas + tag `fulltimer` aktif (dibaca dari `msaAccountTags`, bukan dari request), paket `event-team`/`event-division` dengan `team:read`, `program-pic` sementara (jalan pintas tercatat di kode), rute + pemasangan, modul profil "Penugasan", tes unit + emulator `--assignments`.

## Verifikasi aktual
- Worktree (runner salinan tanpa gerbang unit): `--assignments` PASS (3 tes, termasuk ADR §8 #2 dalam bentuk baca Mentor efektif + penggantian tidak aman ditolak), `--partners` PASS, `--authz` PASS, Stage 8/9A/9B.1/9B.2 PASS dengan flag mati dan hidup, `msa-access-browser` PASS.
- Workspace utama `npm.cmd test`: 405 lulus, 1 gagal (`collab-hooks`, perubahan hook sesi lain yang belum di-commit).

## Belum / keputusan pengguna
- Mutasi Mentor kelompok (ganti Mentor bertanggal efektif, pengganti satu sesi) belum ada: tidak ada fungsi aman yang dapat dipakai tanpa jalur kedua; skenario §8 #2 baru sebagian (baca + tolak aman). Perlu paket Codex terpisah di jalur bertanggal efektif yang ada.
- PIC program: paket izin (kini hanya `programs:read`) dan batas masa (kini akhir program) menunggu keputusan pengguna.

## Kontrak yang berubah
Rute penugasan/tag/divisi di bawah `/api/stage9a/` (rincian di laporan Codex); paket penugasan baru `event-division`, `program-pic`; `event-team` mendapat `team:read`.

## Serah terima
UI 2C menyusul. Worktree `../abc-msa-wt/2c-penugasan` dapat dihapus.
