# 1D/1E: integrasi API organisasi dan akses efektif (Claude, orkestrator)

Agen: Claude (integrator) atas hasil Codex `1de-api` dan `1de-wire` · Branch: development · Tanggal: 2026-11-16 · Status: API terpasang di balik flag; UI M1 belum dibuat. Produksi: NO-GO

## Yang diintegrasikan
- `c098947`: `backend/msa-access.mjs`, perubahan `msa-portal-session.mjs`/`msa-authz.mjs`, tes, laporan Codex, brief 1DE.
- Commit ini: wiring `api.access` di `backend/msa-auth.mjs` (impor tertunda, hanya `ABC_MSA_AUTHZ=1` + namespace `test-*`), tes wiring di `tests/msa-access.test.mjs`, laporan Codex diperbarui.

## Verifikasi aktual (Claude)
- Workspace utama: `node tests/check.mjs` lulus (264); unit access/authz 41/41 tanpa flag dan dengan `ABC_MSA_AUTHZ=1` (sebelum wiring); `npm.cmd test` 369 lulus, 1 gagal: `tests/collab-hooks.test.mjs` "Shared hook rejects Git mutations…", milik perubahan hook sesi lain yang belum di-commit (`.agents/hooks/*`, `AGENTS.md`), bukan 1D/1E.
- Emulator Stage 8/9a/9b1/9b2, tanpa flag dan dengan `ABC_MSA_AUTHZ=1`: **8/8 PASS** (8: 1, 9a: 1, 9b1: 2, 9b2: 3 tes; termasuk Chrome Stage 8). Dijalankan di worktree `1de-wire` (HEAD `c098947` + wiring) dengan junction `node_modules` dan salinan sementara runner yang melewati gerbang unit, karena gerbang unit gagal pada tes hook (di workspace utama karena perubahan sesi lain; di worktree karena tes hook mengandaikan workspace utama). Salinan dan junction sudah dihapus; `tests/stage3.mjs` tidak diubah.

## Belum diverifikasi
- Login portal nyata dengan `ABC_MSA_AUTHZ=1` (profil `organizations`, tanpa `role` untuk non-Superadmin, 403 `organization-revoked`, endpoint inspektor) belum dijalankan di emulator/browser; hanya tes HTTP stub Codex.
- `superadmin:true` belum berarti Superadmin absolut (laporan Codex); teks UI "Superadmin absolut; pembatasan tidak berlaku" pada `SPEC-M1` belum boleh dipakai.

## Kontrak yang berubah
Lihat laporan Codex `2026-11-16-codex-1de-api-organisasi-akses.md` (sesi bersyarat, header `X-MSA-Organization`, dua rute `/api/portal/access/...`). Flag mati: tidak berubah.

## Kebutuhan integrasi / Serah terima
UI M1 (`msa-session.js`, `msa-portal.js`, halaman `msa-access.html`) menunggu penugasan worker UI. Worktree `../abc-msa-wt/1de-api`, `1de-wire`, `p8a-kosmetik`, `p8b-tes-ui` dapat dihapus atas persetujuan pengguna.
