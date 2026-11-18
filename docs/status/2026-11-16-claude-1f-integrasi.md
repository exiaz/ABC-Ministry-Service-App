# 1F (ADR M3): integrasi koleksi izin baru dan migrasi tepercaya (Claude, orkestrator)

Agen: worker Sonnet 5.5 (`1f-m3`, 670 dtk, laporan `2026-11-16-claude-1f-m3-worker.md`) + Claude (tinjauan, verifikasi, integrasi) · Branch: development · Baseline: `17e8b3f` · Tanggal: 2026-11-16 · Status: IMPLEMENTED di balik `ABC_MSA_AUTHZ=1` + `ABC_MSA_AUTHZ_M3=1` + namespace `test-*`. Produksi: NO-GO

## Keputusan pengguna
- R3: pembatasan tetap berlaku setelah reaktivasi (fail-closed); dicatat di ADR §12.
- Worker Sonnet 5.5 untuk backend otorisasi (penugasan lintas area eksplisit).

## Perubahan
Pemuat koleksi baru (`msaRoleGrants`, `msaAssignments`, `msaRestrictions`, `msaRoles`; ≤200/UID → 409), saklar adapter `ABC_MSA_AUTHZ_LEGACY_OFF`, skrip migrasi `backend/msa-authz-migrate.mjs` (idempoten, ID deterministik, audit, rekonsiliasi, `superadmins` eksplisit), Superadmin absolut hanya dari grant `platform-superadmin`. Orkestrator mengubah `tests/msa-access.test.mjs`: lama `self.superadmin===true` + `system:access:inspect` `allowed` dari authority A1 → baru `false`/`denied` (D2); kasus grant diuji di `msa-authz-store.test.mjs`.

## Verifikasi aktual
- Unit authz/store/migrasi/access: 58/58 lulus (tanpa flag global).
- `npm.cmd test` di workspace utama: 385 lulus, 1 gagal (`collab-hooks`, milik perubahan hook sesi lain yang belum di-commit).
- Emulator Stage 8/9A/9B.1/9B.2 di worktree (runner salinan tanpa gerbang unit, sudah dihapus): **12/12 PASS** untuk flag mati, `ABC_MSA_AUTHZ=1`, dan `ABC_MSA_AUTHZ=1 ABC_MSA_AUTHZ_M3=1`.
- `tests/msa-access-browser.mjs` dengan `ABC_MSA_AUTHZ_M3=1`: PASS.
- Catatan: menyetel `ABC_MSA_AUTHZ_M3=1` secara global membuat 7 tes paritas lama gagal karena stub transaksinya tanpa `where`; tes M3 menyetel flagnya sendiri.

## Belum / risiko
- `providerCheck` belum diteruskan `msa-core.mjs`/`msa-events.mjs`: penugasan terdelegasi selalu ditolak (fail-closed; belum ada pembuatnya).
- Mematikan adapter `eventGrants` memutus kelayakan `events:pic`; migrasi tidak menulis kelayakan.
- `firestore.rules`: aturan tolak eksplisit untuk koleksi baru belum ditambahkan.
- Migrasi belum dijalankan terhadap emulator nyata (hanya tes memori); belum ada uji penerimaan skenario brief 1, 3, 4, 5, 8.
- Penjaga Superadmin bersama §12.5, step-up §12.6, pemulihan versi §12.7: belum.

## Kontrak yang berubah
Respons inspektor: `superadmin:true` kini hanya dari grant `platform-superadmin` (sebelumnya authority A1). Env baru `ABC_MSA_AUTHZ_M3`, `ABC_MSA_AUTHZ_LEGACY_OFF`.

## Kebutuhan integrasi / Serah terima
Worktree `../abc-msa-wt/1f-m3` dapat dihapus. `PROJECT_STATUS.md` belum diperbarui.
