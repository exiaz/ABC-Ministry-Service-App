# Tindak lanjut development MSA: push 18 commit, integrasi paket teks besar Codex, 6 perbaikan backend/UI, dan cek emulator Android 15

Agent: Antigravity (Neon, orchestrator) + Codex (`gpt-6.3-astra`, read-only reviewer) · Branch: `development` · Base: `development @ d0a4a45` · Date: 2026-12-29
Status: IMPLEMENTED (lokal, belum di-push sesudah `d0a4a45`) · Production: NO-GO

## Summary
18 commit lokal hingga `d0a4a45` sudah di-push ke `origin/development` atas izin pengguna. Paket "teks besar" Codex diverifikasi ulang dan di-commit (`5bf6893`), diikuti enam perbaikan bug terbuka pada `backend`/UI (`b89fc79`) yang ditinjau kolaborator read-only Codex Astra serta dicek di emulator Android 15 (`Luna_API35`).

## Changes
Integrasi paket "teks besar" Codex (`5bf6893`, 11 berkas, lihat [laporan Codex](2026-12-27-codex-ui-teks-besar.md)):
- `msa-finance.js`, `ui/msa-admin.css`, `ui/msa-finance.css`, `ui/msa-roles.css`, `ui/msa-volunteers.css`, `tests/fixtures/msa-large-text.mjs`, `tests/emulator/msa-a1-ui.mjs`, `tests/emulator/msa-finance-ui.mjs`, `tests/msa-roles-browser.mjs`, `tests/msa-volunteers-browser.mjs`, `docs/status/2026-12-27-codex-ui-teks-besar.md`.

Enam perbaikan backend/UI (`b89fc79`, 19 berkas):
1. **Nomor baris impor siswa:** `xlsx-reader.js` mengembalikan `numbers` pada mode satu sheet; `backend/msa-xlsx.mjs` memakai nomor baris spreadsheet aktual pada pesan galat validasi `importRows` dan `loadPlan`, termasuk bila baris kosong dihilangkan di XML. Tes: `tests/xlsx-reader-sheets.test.mjs`, `tests/msa-xlsx.test.mjs`.
2. **Ulang "Terima" kustodian unit aset:** `backend/msa-inventory-units.mjs` membaca receipt pemanggil (`msaInventoryUnitReceipts`) bersama dokumen unit di dalam transaksi dan memprioritaskan `prior.result.locationId` (bila fingerprint cocok) lalu `stored.transit.locationId` lalu `stored.locationId` untuk `action === 'receive'`. Kustodian lokasi tujuan yang mengulang permintaan mendapat replay 200 (juga bila unit sudah berpindah/dikirim lagi) atau 409 untuk permintaan baru, bukan 403; pencabutan hak kustodian atau kustodian lokasi lain tetap 403. Tes: `tests/emulator/msa-inventory-units.test.mjs`.
3. **Lepas tag yang diarsipkan:** `backend/msa-tags.mjs` menambah `canRevoke` (berdasarkan tingkat `assignableBy` tanpa mensyaratkan `status === 'active'`), tetap menjaga `canAssign` hanya untuk tag aktif. `msa-assignments.js` menampilkan tombol "Lepas" dan status "Terpasang · Diarsipkan" untuk tag arsip yang masih terpasang pada akun tanpa menawarkan tag arsip yang belum terpasang. Tes: `tests/emulator/msa-assignments.test.mjs`, `tests/msa-assignments-browser.mjs`.
4. **Pencatatan galat `actor.check()`:** `backend/msa-auth.mjs` menjaga kontrak 401 untuk penolakan sesi normal sambil menyertakan `cause` hanya untuk galat tak terduga; `backend/msa-http.mjs` mencatat kode/status/nama galat yang masuk allowlist ke `console.error` tanpa mencetak `message` mentah, token, atau data pribadi, dan tetap fail-closed (`return false`). Tes: `tests/msa-attendance-summary.test.mjs`.
5. **Fokus tab Keuangan:** `msa-finance.js` memindahkan fokus ke `#fin-tab-<tab>` segera setelah render sinkron pertama saat ganti tab, lalu hanya memulihkan fokus sesudah `await loadTab(mine)` jika permintaan masih terbaru (`mine === seq`) dan fokus masih di tab tersebut. Tes: `tests/emulator/msa-finance-ui.mjs`.
6. **Beranda PIC Program:** `backend/msa-events.mjs` mengekspor `heldPrograms` di `events.authority`; `backend/msa-scheduling.mjs` (`dashboard`) kini memuat pelayanan terbit 90 hari mendatang (`upcoming`) dan draf aktif (`drafts`) dari program yang dipegang `program-pic` ketika akun belum punya cakupan penuh di organisasi itu, memakai composite index `msaServiceEvents` (`organizationId`, `programId`, `status`, `startDate`) yang sudah terdaftar di `firestore.indexes.json:22-41`. Tes: `tests/emulator/msa-program-pic.test.mjs`, `tests/emulator/msa-program-pic-ui.mjs`.

## Kontrak yang berubah (mandatory, for other agents)
Semua bersifat tambahan; field, ID, atribut, dan rute lama tetap kompatibel.
- `readWorkbook` mode satu sheet (`xlsx-reader.js`): menambah properti `numbers` (array nomor baris spreadsheet 1-based).
- `GET /api/stage9a/organizations/:org/tags`: tiap tag kini memuat `canRevoke` (boolean) di samping `canAssign`.
- `GET /api/stage9b2/dashboard`: `upcoming` dan `drafts` kini juga memuat pelayanan dari program yang dipegang `program-pic` (sebelumnya hanya pelayanan yang ditugaskan langsung di `heldEvents`).
- Teks UI: baris tag arsip yang masih terpasang pada akun di `msa-assignments.js` menampilkan `Terpasang · Diarsipkan` (tag aktif tetap `Terpasang`).
- Paket Codex `5bf6893`: label opsi di `msa-finance.js` berubah menjadi `Pilih…`, `Asli disimpan`, dan `Tidak tersedia` (nilai opsi tetap).

## Kebutuhan integrasi (for the integrator)
- `sw.js` cache version: no
- New modules in `server.mjs`: no
- `PROJECT_STATUS.md`: diperbarui additively pada sesi ini.

## Actual verification
- Push: `git push origin development` berhasil (`4100783..d0a4a45`, 18 commit).
- Verifikasi paket Codex `5bf6893`:
  - `git diff --check` bersih; `node tests/check.mjs` 369/369 lulus.
  - `node --test tests/msa-roles-browser.mjs tests/msa-volunteers-browser.mjs` 2/2 lulus.
  - `node tests/stage3.mjs --a1 --part=ui` 1/1 lulus; `node tests/stage3.mjs --finance-ui --part=ui` 2/2 lulus (4C + 4D-2).
- Verifikasi 6 perbaikan `b89fc79` (termasuk pasca perbaikan temuan review Codex Astra):
  - `git diff --check` bersih; `node tests/check.mjs` 369/369 lulus.
  - `npm.cmd test`: 520/520 lulus (0 gagal).
  - Emulator Firebase terisolasi (`run-targeted-emulator.mjs`): `msa-inventory-units.test.mjs` 3/3 (diulang pasca review), `msa-assignments.test.mjs` 7/7, `msa-program-pic.test.mjs` 5/5, `msa-stage9b2.test.mjs` 11/11, `msa-program-pic-ui.mjs` 1/1, `msa-finance-ui.mjs` 1/1 — semua lulus.
  - Browser pilot: `node --test tests/msa-assignments-browser.mjs` 1/1 lulus.
- Verifikasi emulator Android 15 (`Luna_API35`, `-read-only -no-snapshot-save`, Chrome `124.0.6367.219` via CDP, Mode Uji lokal `local-test-build.mjs`, viewport 412×783 CSS px): 6/6 cek lulus tanpa horizontal overflow dan tanpa `pageerror`:
  - Beranda Superadmin (`beranda-superadmin`).
  - Keuangan (`finance-android`): label teks besar, tanpa overflow, fokus `#fin-tab-kas` bertahan selama respons ditahan dan sesudah muat ulang.
  - Penugasan (`archived-tag-android`): tag arsip terpasang menampilkan `Terpasang · Diarsipkan` dan berhasil dilepas.
  - Undangan pelayanan dibatalkan (`invitations-cancelled-android`): hanya baca dengan penjelasan, tanpa tombol undang.
  - Impor riwayat (`import-page-android`): muat bersih tanpa overflow.
  - Absensi kantor (`office-checkin-after-refused-leave-android`): Staf mengajukan izin → Supervisor menolak → Staf melihat "tidak disetujui" sekaligus tombol `Check-in` → check-in dengan GPS kantor berhasil menjadi `Check-out`.
- Not tested: HP fisik, Safari/iOS, TalkBack/screen reader, berbagi WhatsApp, sinkronisasi Google Sheets nyata, serta full regression semua suite `tests/stage3.mjs` di luar modul terdampak.

## Risks and open questions
- Tiga commit baru lokal (`5bf6893`, `b89fc79`, dan commit dokumen ini) belum di-push ke `origin/development` (menunggu konfirmasi push dari pengguna).
- Keputusan produk/bisnis tetap menunggu pengguna (tidak diputuskan sendiri oleh agen):
  - O1: Nama tampilan organisasi tunggal (saat ini masih "ABC Movement").
  - O2: Menyalakan 3 flag di pilot (`ABC_MSA_FINANCE_ENTITIES`, `ABC_MSA_INVENTORY_FUNDING`, `ABC_MSA_EVENT_CONTENT_TYPE`).
  - O3–O5 & lanjutan: filter nota per badan hukum, perlakuan data lama, unggah foto bukti/nota, data donor, label QR, composite index & TTL produksi, kirim ulang otomatis absensi Mentor, serta prioritas paket fitur berikutnya (dasbor per tanggung jawab Fase 4 / Fase 5).
- Batas data besar lama masih berlaku (`orgMonth()` 1.000 dokumen, titik kantor 300, undangan/kalender 200, migrasi authz 200 baris, 1.000 penugasan per akun).
- Izin yang ditolak masih menutup tanggal tersebut untuk pengajuan izin baru (jalur lewat "Koreksi").
- Perbaikan sesudah tinjauan Codex Astra (R1 dan R2) diuji dengan unit + emulator test, tidak ditinjau ulang ronde kedua.

## Serah terima
- Task author and turn status: Antigravity (Neon), selesai.
- Baseline commit: `d0a4a45` (`origin/development`); commit lokal baru: `5bf6893`, `b89fc79`, ditambah commit laporan ini.
- Local changes of other tasks that are kept (tidak di-stage/tidak di-commit): `.claude/launch.json` dan berkas untracked di `screenshots/`.
- Remaining work:
  1. Konfirmasi push commit lokal baru (`5bf6893`, `b89fc79`, dokumen status).
  2. Uji manual di HP fisik / Safari / TalkBack sesuai [daftar cek P3](2026-12-17-claude-p1-p3-langkah-produksi.md).
  3. Keputusan pengguna O1–O5 dan pemilihan paket fitur berikutnya dari [grand plan MSA](2026-11-14-claude-grand-plan-msa.md).
- The receiving agent reads the status, the diff and the latest file content again, as `AGENTS.md` requires, before it starts to write.

## For the reviewer
- Requested focus: `backend/msa-inventory-units.mjs` (`receivePlace`), `backend/msa-http.mjs` (allowlist log tag), `backend/msa-scheduling.mjs` (query dashboard PIC program), `backend/msa-tags.mjs` (`canRevoke`).
- Diff: `git diff 5bf6893 b89fc79`.

## Answers to the review
Tinjauan baca-saja oleh Codex (`gpt-6.3-astra`, medium, task `codex-4b6e77c7-59ac-401c-ba6e-665126d249cd`):
- R1 (High, `backend/msa-http.mjs:64`): accepted. `cause.message` tidak lagi dicetak; log hanya menulis tag kode/status/nama tervalidasi allowlist. Verified in the code: yes (`tests/msa-attendance-summary.test.mjs`).
- R2 (Medium, `backend/msa-inventory-units.mjs:69`): accepted. `prior.result.locationId` (saat fingerprint cocok) kini diprioritaskan di atas `stored.transit.locationId` dan `stored.locationId` sehingga retry kustodian B tetap 200 walau unit sudah dikirim ulang ke lokasi lain. Verified in the code: yes (`tests/emulator/msa-inventory-units.test.mjs`).
- R3 (Medium, `backend/msa-scheduling.mjs:85`): verified already satisfied. Composite index `msaServiceEvents` (`organizationId`, `programId`, `status`, `startDate`) sudah ada di `firestore.indexes.json:22-41`. Verified in the code: yes.

## Commit proposal
Sudah di-commit lokal secara bertahap (`5bf6893`, `b89fc79`, dan commit dokumen ini).
