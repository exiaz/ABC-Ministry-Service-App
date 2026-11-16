# 1F (ADR §7 M3): koleksi izin baru, migrasi tepercaya, Superadmin absolut — laporan worker

Tanggal: 16 November 2026 · Agen: Claude Sonnet 5.5 (worker, mode write, tanpa shell) · Baseline: `17e8b3f` · Branch: `agent/1f-m3`

## Perubahan

| Berkas | Isi |
|---|---|
| `backend/msa-authz.mjs` | **R3 saja:** `restrictionLive` menggantikan `live` untuk pembatasan (uid + `status:'active'` + masa berlaku; tanpa ikatan revisi; waktu rusak tidak melepas). Keputusan lain tidak berubah. |
| `backend/msa-authz-store.mjs` | `loadAuthority` (baru, diekspor), `m3Enabled`, `legacyOff`; `loadSnapshot` membaca `msaRoleGrants`/`msaAssignments`/`msaRestrictions`/`msaRoles` aktor bersama sumber legacy, di transaksi pemanggil. Hanya aktif bila `ABC_MSA_AUTHZ=1` + namespace `test-*` + `ABC_MSA_AUTHZ_M3=1`. Batas 200 per koleksi per UID → galat 409. Saklar `ABC_MSA_AUTHZ_LEGACY_OFF=memberships,eventGrants,calendar` (hanya dihormati bila M3 hidup). Opsi baru `providerCheck(uid)` untuk pemberi delegasi. |
| `backend/msa-authz-migrate.mjs` (baru) | `migrateAuthz({db,root,subject,now,reason,operator,superadmins,calendar})`, `migrationId`, `migrationRoleId`. |
| `backend/msa-access.mjs` | Alasan Superadmin → "Superadmin absolut; pembatasan tidak berlaku."; `superadmin` di respons `inspect` hanya dari grant `platform-superadmin` valid; teks "Pemberian: peran · cakupan", "Penugasan: jenis · berakhir tanggal", "Dibatasi: alasan"; `providerCheck` diteruskan ke loader. Blok penimpa baris `system:access:inspect` berbasis A1 dihapus. |
| `tests/msa-authz.test.mjs` | Tes R3 diperbarui (lama → baru di bawah). |
| `tests/msa-authz-store.test.mjs`, `tests/msa-authz-migrate.test.mjs` (baru) | Tes M3, migrasi, inspektor. |
| `docs/msa-plan/adr/ADR-001-model-izin.md` | Catatan keputusan R3 (§12.3) dan D2 (§12.5), aditif. |

### Perilaku migrasi
- Hanya `root.id` `test-*` dan `FIRESTORE_EMULATOR_HOST` terisi; alasan wajib; bukan rute HTTP.
- Per UID satu transaksi: baca sumber lama lewat `mapLegacy` (aktif + terikat revisi), tulis peran custom `legacy-<hash izin>` (izin persis sama dengan peran virtual, agar rekonsiliasi dapat identik), `msaRoleGrants` (ID `mig-<hash(uid,roleId,scope)>`), `msaAssignments` PIC `legacy-read`, serta satu `msaAuthzAudit` per dokumen tertulis (`before:null` / refresh). Semua baca mendahului tulis.
- Idempoten: dokumen sama → tak ditulis. Dokumen aktif dengan revisi basi dan sumber lama yang sudah terikat ulang → di-refresh (`revision+1`, audit). Dokumen `revoked` tidak pernah dihidupkan kembali (dilaporkan di `skipped`).
- `superadmins:[uid…]` memberi `platform-superadmin` (tanpa `validUntil`) hanya untuk UID yang disebut **dan** saat itu Superadmin A1 aktif; lainnya masuk `skipped`.
- Hasil: `{written,refreshed,unchanged,skipped,reconciliation:{before,after,differences}}`; `differences` membandingkan keputusan jalur legacy dan jalur koleksi baru (semua izin aktif pada organisasi, `events:read/edit/publish` pada event PIC; grant Superadmin dikecualikan karena D2 sengaja berbeda).

## Kontrak yang berubah
- `loadSnapshot` (opsi baru `providerCheck`; `input` bertambah `restrictions` dan `grantors` bila M3 hidup). Dengan M3 mati, `input` identik dengan sebelumnya (diuji).
- `evaluate`: pembatasan tak lagi gugur karena revisi akun/identitas (R3). Teks lama `revocation and reactivation…` berubah: pembatasan basi dulu gugur (`true`) → kini tetap menolak (`false`).
- Respons `inspect`: `superadmin` dan baris `system:access:inspect` target tidak lagi dari otoritas A1. Alasan Superadmin: `Superadmin platform aktif.` → `Superadmin absolut; pembatasan tidak berlaku.`; alasan pembatasan: teks generik → `Dibatasi: <alasan>` bila dokumen memuat alasan.
- Env baru: `ABC_MSA_AUTHZ_M3`, `ABC_MSA_AUTHZ_LEGACY_OFF`.

## Kebutuhan integrasi
1. **Tes di luar lingkup yang akan gagal: `tests/msa-access.test.mjs` baris 106–107** (tes `inspector gates before account reads…`). Lama: `self.superadmin===true` dan baris `system:access:inspect` `allowed` hanya dari authority A1 (`accounts.authorizeManager`). Baru: keduanya `false`/`denied` tanpa grant. Ganti dengan: `superadmin===false`/`denied`; lalu set `ABC_MSA_AUTHZ_M3='1'`, `put('msaRoleGrants','super-grant',{uid:owner.uid,roleId:'platform-superadmin',scope:{type:'platform'},status:'active',revision:1,accountRevision:2,identityRevision:3,validFrom:0})` → `superadmin===true` dan semua baris izin aktif `allowed` dengan alasan Superadmin absolut (setara tes baru `inspector: absolute Superadmin…` di `tests/msa-authz-store.test.mjs`). Hook menolak saya menyunting berkas itu.
2. **Penerusan `providerCheck` oleh pemanggil loader** (`msa-core.mjs` `member`, `msa-events.mjs` `access`; di luar lingkup). Tanpa itu, penugasan `authority:'delegated'` selalu ditolak (pemberi dianggap tidak aktif di penyedia). Aman (fail-closed) dan tak berdampak sekarang karena belum ada jalur pembuat penugasan terdelegasi.
3. `events:pic` (kelayakan) tetap hanya dari adapter `eventGrants`; mematikan adapter itu memutus `eligibilities` di `msa-events.mjs`. Migrasi tidak menulis kelayakan. Selesaikan sebelum adapter itu dimatikan di lingkungan nyata.
4. `firestore.rules`: koleksi `msaRoles`, `msaRoleGrants`, `msaAssignments`, `msaRestrictions`, `msaAuthzAudit` hanya untuk Admin SDK; disarankan aturan tolak eksplisit oleh pemilik berkas.
5. Peran `legacy-*` dari migrasi ber-`source:'migration'`; Role Editor kelak harus memperlakukannya sebagai peran custom biasa.

## Serah terima
Belum ada yang dijalankan (tanpa shell). Orkestrator menjalankan: `node --test tests/msa-authz*.test.mjs tests/msa-access.test.mjs`, `npm.cmd run check`, `npm.cmd test`, emulator Stage 8/9 (flag mati; `ABC_MSA_AUTHZ=1`; `ABC_MSA_AUTHZ=1 ABC_MSA_AUTHZ_M3=1`), `tests/msa-access-browser.mjs`. Tidak ada commit/push; perubahan lokal pekerja lain tidak disentuh.

## Asumsi yang belum diverifikasi (tanpa menjalankan kode)
- Semua tes baru ditulis dengan membaca kode; belum ada yang dijalankan. Detail yang paling mungkin perlu dikoreksi: `core.authority.subject` melempar status 403 untuk akun tak dikenal (dipakai `catch` di migrasi); `core.enabled()` lolos pada `accessRuntime` tes store tanpa env tambahan seperti pada tes access; `coreRoles` dan `calendarPermissions` seluruhnya berizin aktif (jika tidak, peran migrasi dilewati dan dilaporkan di `skipped`, rekonsiliasi tetap konsisten).
- Bentuk dokumen `msaAccounts.roles[]` A1 memuat `id` (syarat `mapLegacy`); bila tidak, `superadmins` akan masuk `skipped`.
- Query `where('uid')+where('status')` hanya memakai kesetaraan sehingga tak butuh indeks komposit; `where('uid')` pada `msaCoreMemberships`/`msaEventGrants` (migrasi) mengandalkan field `uid` di dokumen (ada pada fixture).
- Migrasi memakai ≤ ~(2 peran + 2 grant + n assignment + audit) tulis per UID, jauh di bawah batas 500 tulis/transaksi untuk skala pilot.
- Inspeksi organisasi `inactive`: evaluator menolak sumber daya organisasi tak aktif sebelum Superadmin diperiksa, jadi Superadmin absolut tampil `denied` di sana (perilaku evaluator, tidak diubah).

## Usulan commit
**Summary:** feat(authz): koleksi izin baru, migrasi tepercaya dan Superadmin absolut (M3)

**Description:** Pemuat membaca msaRoleGrants/msaAssignments/msaRestrictions/msaRoles di balik ABC_MSA_AUTHZ_M3, saklar adapter legacy per koleksi, skrip migrasi idempoten beraudit dengan rekonsiliasi, pembatasan fail-closed (R3), dan Superadmin absolut hanya dari grant platform-superadmin (D2). Tes memori ditambahkan; tes access.test.mjs perlu penyesuaian lanjutan.
