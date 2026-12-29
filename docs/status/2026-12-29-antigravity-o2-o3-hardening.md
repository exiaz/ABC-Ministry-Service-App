# O2 flag pilot satu organisasi, O3 filter nota per badan hukum, konsolidasi `actor.check()`, dan paginasi `orgMonth()`

Agent: Antigravity (Neon, orchestrator) + Codex (`gpt-6.3-astra`, read-only reviewer) · Branch: `development` · Base: `development @ 3f381a5` · Date: 2026-12-29
Status: IMPLEMENTED (lokal, belum di-push sesudah `3f381a5`) · Production: NO-GO

## Summary
Tiga commit sebelumnya (`5bf6893..3f381a5`) di-push ke `origin/development`. Pengembangan dilanjutkan dengan menyalakan ketiga flag satu organisasi di pilot terpadu & Mode Uji (O2), menambah filter daftar nota per badan hukum tanpa composite index baru (O3), menyatukan helper `actor.check()` dengan logging aman di seluruh rute `backend/msa-route.mjs`, serta memaginasi pembacaan `inventoryStockPresence` di `orgMonth()` agar marker non-pasangan tidak menggagalkan laporan bulanan.

## Changes
- **O2 flag pilot & Mode Uji:**
  - `local-auth-pilot.mjs`: menyalakan `ABC_MSA_FINANCE_ENTITIES='1'`, `ABC_MSA_INVENTORY_FUNDING='1'`, dan `ABC_MSA_EVENT_CONTENT_TYPE='1'` pada mode `unified: true` (mode non-unified tetap mati default, namespace tetap `test-auth-pilot-*`).
  - `tests/emulator/msa-test-build.mjs`: menambah `ABC_MSA_EVENT_CONTENT_TYPE='1'` (dua flag lain sudah aktif di Mode Uji).
  - `tests/auth-pilot.test.mjs`: memeriksa ketiga flag aktif di unified pilot dan `undefined` di non-unified pilot.
- **O3 filter daftar nota per badan hukum:**
  - `backend/msa-route.mjs`: mengizinkan query parameter `legalEntity` pada `/finance-receipts`.
  - `backend/msa-finance-receipts.mjs`: menerima filter opsional `?legalEntity=abc-movement|yayasan-abc` hanya saat `ABC_MSA_FINANCE_ENTITIES='1'` dan saling eksklusif dengan `status` serta `receiptId` sehingga memakai single-field index tanpa composite index baru.
  - `msa-finance.js`: menambah grup chip filter "Badan hukum" di `#rc-filter` saat `receipts.legalEntities === true` (`Semua`, `ABC Movement`, `Yayasan ABC`, dan `Belum dicatat` bila ada nota lama), memperbarui hitungan `Filter · N aktif`, menjaga fokus chip terpilih, serta menyaring baris yang sudah dimuat berdasarkan `status` dan `entity`.
  - Tes: `tests/emulator/msa-finance-receipts.test.mjs`, `tests/emulator/msa-finance-ui.mjs`.
- **Konsolidasi `resolveMsaActor` (`actor.check()` aman di seluruh rute):**
  - `backend/msa-http.mjs`: mengekspor `resolveMsaActor(adminAuthentication, authorization)` yang tetap fail-closed dan hanya mencatat tag kode/status/nama error tervalidasi allowlist (tanpa `message` mentah, token, atau data pribadi).
  - `backend/msa-route.mjs`: mengganti sembilan salinan `catch{return false;}` (partners, volunteers, invitations, assignments, catalogActor/home/reports/inventory/finance/office/stories, rundown, rundownTemplates, imports, recap) dengan `resolveMsaActor`.
  - Tes: `tests/msa-attendance-summary.test.mjs`.
- **Paginasi marker `orgMonth()`:**
  - `backend/msa-inventory-stock.mjs`: membaca `inventoryStockPresence` per halaman 500 dokumen (pola sama seperti `atLocation()`), memverifikasi ID dokumen pasangan, dan memisahkan pesan batas 1.000 pasangan stok dari batas baca 10.000 dokumen penanda agar marker unit/transfer/opname/pinjaman tidak memicu 409 palsu di laporan bulanan.
  - Tes: `tests/emulator/msa-inventory-stock.test.mjs` (uji 1.005 marker non-pasangan + 1 pasangan valid).

## Kontrak yang berubah (mandatory, for other agents)
Semua bersifat tambahan; kontrak lama tetap kompatibel.
- `GET /api/stage9a/organizations/:org/finance-receipts`: menerima parameter opsional `legalEntity` (`abc-movement` | `yayasan-abc`) saat `ABC_MSA_FINANCE_ENTITIES='1'`; ditolak 400 bila flag mati atau digabung dengan `status` / `receiptId`.
- `msa-finance.js`: atribut baru `data-entity-filter` pada chip filter badan hukum di `#rc-filter`; teks keadaan kosong saat filter badan hukum aktif: `Tidak ada nota untuk badan hukum ini` / `Tidak ada nota yang sesuai dengan filter ini`.
- `backend/msa-http.mjs`: mengekspor `resolveMsaActor`.
- `local-auth-pilot.mjs`: `pilotEnvironment(..., {unified:true})` kini menyalakan `ABC_MSA_FINANCE_ENTITIES`, `ABC_MSA_INVENTORY_FUNDING`, dan `ABC_MSA_EVENT_CONTENT_TYPE`.

## Kebutuhan integrasi (for the integrator)
- `sw.js` cache version: no
- New modules in `server.mjs`: no
- `PROJECT_STATUS.md`: diperbarui additively pada sesi ini.

## Actual verification
- Push sebelumnya: `git push origin development` berhasil (`d0a4a45..3f381a5`).
- `git diff --check` bersih; `node tests/check.mjs`: 369/369 lulus.
- `npm.cmd test`: 520/520 lulus (termasuk `auth-pilot.test.mjs` dan `msa-attendance-summary.test.mjs`).
- Suite emulator terisolasi (`run-targeted-emulator.mjs`):
  - `msa-finance-receipts.test.mjs` 3/3 (termasuk O3), `msa-finance-cash.test.mjs` 3/3, `msa-finance-ui.mjs` 1/1 (termasuk chip O3 & fokus), `msa-inventory-stock.test.mjs` 5/5 (diulang sesudah perbaikan review), `msa-org-reports.test.mjs` 3/3, `msa-event-content-type.test.mjs` 4/4, `msa-event-content-type-ui.mjs` 1/1 — total 20/20 lulus.
- Browser unified pilot: `ABC_PORTAL_PART=pic node --test tests/msa-portal-browser.mjs` 1/1 lulus dengan 3 flag O2 aktif.
- Not tested: `msa-portal-browser` bagian `owner` dan `auth`, HP fisik, Safari/iOS, TalkBack, emulator Android untuk chip filter badan hukum baru, serta skenario >10.000 marker non-pasangan.

## Risks and open questions
- Batas baca penanda `orgMonth()` dipatok 10.000 dokumen per transaksi agar tetap aman terhadap batas waktu/memori transaksi Firestore; di atas itu perlu proyeksi bulanan terpisah.
- Keputusan produk yang masih menunggu pengguna:
  - O1: Nama tampilan organisasi tunggal (sekarang `"ABC Movement"`).
  - O4–O5 & lanjutan: perlakuan data lama, unggah foto nota (perlu Storage), data donor, label QR, composite index & TTL produksi, serta pilihan paket besar berikutnya (dasbor per tanggung jawab Fase 4 atau Fase 5 Appearance Editor / proyeksi Google Sheets).
- Commit dari paket ini belum di-push ke `origin/development`.

## Serah terima
- Task author and turn status: Antigravity (Neon), selesai.
- Baseline commit: `3f381a5` (`origin/development`); perubahan lokal di-commit di sesi ini.
- Local changes of other tasks that are kept: `.claude/launch.json` dan `screenshots/`.
- Remaining work: konfirmasi push commit ini; keputusan O1 dan pilihan paket fitur besar berikutnya; uji manual HP fisik.
- The receiving agent reads the status, the diff and the latest file content again, as `AGENTS.md` requires, before it starts to write.

## For the reviewer
- Requested focus: `resolveMsaActor` di `backend/msa-http.mjs` + pemakaiannya di `backend/msa-route.mjs`, filter `legalEntity` di `backend/msa-finance-receipts.mjs`, paginasi `orgMonth()` di `backend/msa-inventory-stock.mjs`.
- Diff: `git diff 3f381a5 HEAD -- local-auth-pilot.mjs tests/emulator/msa-test-build.mjs backend msa-finance.js`.

## Answers to the review
Tinjauan baca-saja oleh Codex (`gpt-6.3-astra`, medium, task `codex-cab79976-1b43-44c0-8cdc-6d7a485c114b`):
- R1 (Medium, `backend/msa-inventory-stock.mjs:355`): accepted. Batas pasangan (1.000) dan batas baca penanda (10.000) kini dipisah dengan pesan galat masing-masing yang akurat; diverifikasi ulang lewat `msa-inventory-stock.test.mjs` 5/5. Verified in the code: yes.

## Commit proposal
Di-commit lokal pada sesi ini.
