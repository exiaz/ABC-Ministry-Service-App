# 1F (ADR §7 M3): koleksi izin baru, migrasi tepercaya dan Superadmin absolut — brief worker

Dari: Claude (orkestrator) · Untuk: worker Sonnet 5.5 (write, worktree, **tanpa shell**) · Baseline: `17e8b3f` · Tanggal: 16 November 2026
Penugasan lintas area eksplisit dari pengguna: worker Sonnet mengerjakan backend otorisasi untuk paket ini.
Acuan mengikat: `AGENTS.md`; ADR-001 (`docs/msa-plan/adr/ADR-001-model-izin.md`) §6 model data, §7 baris M3, **§12 (mengalahkan bagian lain)**; tinjauan `docs/reviews/2026-11-15-claude-1c-msa-authz.md` (R3, D1–D3); laporan `docs/status/2026-11-15-codex-1c-m2-pasang-authz.md`, `docs/status/2026-11-16-codex-1de-api-organisasi-akses.md`, `docs/status/2026-11-16-claude-1de-integrasi.md`.

## Keputusan pengguna untuk paket ini (16 November 2026)
- **R3: pembatasan tetap berlaku setelah reaktivasi (fail-closed).** `msaRestrictions` terikat `uid` + `status:'active'` + masa berlaku, **tidak** gugur karena `accountRevision`/`identityRevision` berubah. Pemberian dan penugasan tetap terikat revisi (§12.3). Perbarui tes `revocation and reactivation…` di `tests/msa-authz.test.mjs` yang kini mengharapkan pembatasan basi gugur (catat lama → baru) dan tambahkan catatan di ADR §12.3 sebagai keputusan pengguna.
- **D2:** Superadmin A1 tidak otomatis menjadi `platform-superadmin`; peralihan hanya lewat skrip migrasi tepercaya paket ini, eksplisit per UID.
- **D1, D3** tetap seperti tinjauan (PIC lama tanpa grant read tidak membaca; `team:read` tidak aktif).

## Tujuan
1. **Pemuat membaca koleksi baru** `msaRoleGrants`, `msaAssignments`, `msaRestrictions` (dan `msaRoles` untuk peran custom bila ada) milik aktor, di transaksi pemanggil, bersama sumber legacy hasil `mapLegacy`. Kueri per UID dibatasi ≤200 dengan galat eksplisit (409, tidak dipotong diam-diam). Hanya aktif bila `ABC_MSA_AUTHZ==='1'`, namespace `test-*`, dan saklar baru `ABC_MSA_AUTHZ_M3==='1'`. Saklar mati = perilaku persis seperti sekarang.
2. **Saklar adapter per koleksi lama** (§12.1): `memberships`, `eventGrants`, `calendar` dapat dimatikan satu per satu (mis. `ABC_MSA_AUTHZ_LEGACY_OFF=memberships,eventGrants`). Default: semua adapter hidup.
3. **Skrip migrasi tepercaya** `backend/msa-authz-migrate.mjs` (baru), hanya emulator `test-*`, dipanggil dari tes/operator (bukan rute HTTP): membaca sumber legacy aktif dan terikat revisi lewat `mapLegacy`, lalu menulis `msaRoleGrants`/`msaAssignments` dengan `source:'migration'`, ID grant deterministik dari `(uid, roleId, scope)`, `accountRevision`/`identityRevision` saat ini, `reason`, audit `msaAuthzAudit` dalam transaksi yang sama, dan idempoten (dijalankan dua kali tidak menggandakan). Opsi `superadmins:[uid…]` eksplisit untuk D2 (`platform-superadmin`, tanpa `validUntil`, §12.5). Mengembalikan **rekonsiliasi**: jumlah per jenis sebelum/sesudah dan daftar keputusan yang berbeda antara jalur legacy dan jalur koleksi baru untuk fixture yang sama (harus kosong).
4. **Superadmin absolut di inspektor:** bila aktor punya grant `platform-superadmin` yang valid, `msa-access.mjs` mengembalikan semua izin aktif `allowed` dengan alasan `{kind:'superadmin', text:'Superadmin absolut; pembatasan tidak berlaku.'}` (izin planned tetap ditolak). `superadmin:true` di respons inspektor kini hanya berarti grant itu; authority A1 lama tidak cukup. Alasan dari koleksi baru memakai teks manusia yang sama dengan kontrak 1D ("Pemberian: <label peran> · <cakupan>", "Penugasan: <jenis> · berakhir <tanggal>", "Dibatasi: <alasan>").

Di luar lingkup: API mutasi/Role Editor, step-up §12.6, penjaga Superadmin bersama §12.5 untuk jalur pencabutan (belum ada jalur pencabutan baru), pemulihan versi, `firestore.rules` (koleksi baru hanya diakses Admin SDK; catat bila perlu aturan tolak eksplisit), UI.

## Berkas yang boleh ditulis
`backend/msa-authz.mjs` (R3 saja; jangan ubah keputusan lain), `backend/msa-authz-store.mjs`, `backend/msa-authz-migrate.mjs` (baru), `backend/msa-access.mjs`, `tests/msa-authz.test.mjs`, `tests/msa-authz-store.test.mjs`, `tests/msa-authz-migrate.test.mjs` (baru, transaksi memori seperti tes store yang ada), `docs/msa-plan/adr/ADR-001-model-izin.md` (catatan keputusan R3/D2 aditif di §12), `docs/status/2026-11-16-claude-1f-m3-worker.md` (laporan).
Dilarang: UI, `server.mjs`, `admin-server.mjs`, `msa-portal-session.mjs`, `msa-auth.mjs`, `firestore.rules`, `package.json`, `.agents/`, `AGENTS.md`, tes browser.

## Tes yang wajib ditulis
Koleksi baru: grant aktif memberi izin; revoked/kedaluwarsa/revisi basi ditolak; pembatasan mengalahkan grant dan **tetap berlaku setelah reaktivasi (R3)**; Superadmin absolut mengalahkan pembatasan; penugasan oleh pemberi yang kehilangan hak berhenti (§12.2); batas 200 → 409; saklar M3 mati = keputusan identik dengan sekarang; adapter per koleksi dapat dimatikan. Migrasi: idempoten, ID deterministik, audit ada, rekonsiliasi kosong untuk fixture Stage 8/9, grant tercabut di model lama tidak dimigrasikan, `superadmins` hanya untuk UID yang disebut. Inspektor: Superadmin absolut hanya dengan grant baru.

## Verifikasi
Anda tidak punya shell; periksa sintaks dengan membaca. Orkestrator menjalankan `node --test tests/msa-authz*.test.mjs tests/msa-access.test.mjs`, `npm.cmd run check`, `npm.cmd test`, emulator Stage 8/9 dengan flag mati, `ABC_MSA_AUTHZ=1`, dan `ABC_MSA_AUTHZ=1 ABC_MSA_AUTHZ_M3=1`, serta `tests/msa-access-browser.mjs`. Laporan wajib memuat Kontrak yang berubah, Kebutuhan integrasi, Serah terima, dan daftar asumsi yang belum dapat Anda verifikasi tanpa menjalankan kode. Hanya data fiktif. Tidak commit/push.
