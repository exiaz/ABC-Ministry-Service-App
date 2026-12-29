# Fase 4E dan Fase 5 (5B-1, 5B-2, 5C, 5D) — Dasbor tanggung jawab, kelola peran per akun, simulasi akses, editor tampilan, dan katalog templat

Agent: Antigravity · Branch: development · Base: development @ e6a0480 (origin/development @ 3f381a5) · Date: 2026-12-29
Status: IMPLEMENTED · Production: NO-GO

## Summary
Menyelesaikan paket non-blocked Fase 4 dan Fase 5 secara inkremental sesuai urutan yang disetujui pengguna (4E → 5B-1 → 5B-2 → 5C → 5D), seluruhnya di lingkup `test-*` dan di balik opt-in `ABC_MSA_*` flag (default off → 503). Item berisiko/tertunda (unggah foto nota Firebase Storage P2, proyeksi tulis satu arah Google Sheets, integrasi resmi WhatsApp/email H1) tetap ditangguhkan sesuai persetujuan. Uji browser Playwright untuk 5B-2/5C/5D ditambahkan dan seluruh rangkaian commit di-push ke `origin/development` atas persetujuan pengguna.

## Changes
### 4E — Dasbor per tanggung jawab (`788f369`)
- `backend/msa-home-summary.mjs`: menambah status absensi kantor hari ini O(1) (`today.office`), tindak lanjut nota pribadi berstatus `missing_info` (`receipt-fix`), pinjaman pribadi terlambat (`my-loan-overdue`) & ringkasan pinjaman aktif (`personal.activeLoans`), akses `/home` khusus `inventory-custodian` berlingkup lokasi (tanpa peran tingkat organisasi, fail-closed bila custody dicabut) dengan `custody`, aksi cepat `stock-record`, tugas `loan-overdue` & `unit-incoming`, serta ringkasan bulanan Pemimpin (hitungan saja, tetap mematuhi aturan multi-badan hukum tidak dijumlahkan).
- `msa-portal.html`, `msa-portal.js`, `msa-shell.css`: merender kartu `#portal-today` (absensi kantor, gudang terjaga, pinjaman aktif), kartu tugas baru (`receipt-fix`, `my-loan-overdue`, `unit-incoming`), dan kartu ringkasan bulanan Pemimpin `#portal-leader`.
- `tests/msa-home-summary.test.mjs`, `tests/emulator/msa-home-summary.test.mjs`: menambah unit test dan emulator test untuk peran personal, kustodian murni, dan Pemimpin.

### 5B-1 — Kelola peran per akun, pembatasan, dan guard last-Superadmin lintas model (`e5281e9`)
- `backend/msa-authz-store.mjs`: mengekspor `readSubject()` dan `assertRemainingPlatformSuperadmin()`; memisahkan pengecualian virtual ID (`stage8-`/`stage9-`/`a1-manager-`) dari prefix `legacy-` agar grant migrasi tetap terbaca dan bisa dicabut.
- `backend/msa-accounts.mjs`: menambah guard lintas model via dynamic `import('./msa-authz-store.mjs')` (mencegah ESM TDZ cycle) yang diserialisasi pada `msaSecurity/roleChanges` agar perubahan A1 yang menaikkan `accountRevision` tidak memutus `platform-superadmin` aktif terakhir.
- `backend/msa-roles.mjs`, `backend/msa-auth.mjs`, `backend/msa-portal-session.mjs`: menambah endpoint `GET /api/portal/roles/accounts`, `GET /api/portal/roles/accounts/:uid`, `POST /api/portal/roles/accounts/:uid/grants`, dan `POST /api/portal/roles/accounts/:uid/restrictions` dengan re-auth kata sandi (K5), idempotency `requestId`, optimistic concurrency (`expectedAccountRevision`/`expectedIdentityRevision`/`expectedRevision`), batas 200 item aktif per akun dan batas global 200 Superadmin, validasi `allowedScopes` pada pembatasan (R3 fail-closed), serta guard last-Superadmin.
- `msa-roles.js`, `ui/msa-roles.css`: menambah tab `Peran` / `Peran per akun`, preset/templat peran, duplikasi peran, pemulihan revisi ke draf, dan daftar nama pemegang peran pada dialog simpan.
- `tests/msa-roles.test.mjs`, `tests/emulator/msa-roles.test.mjs`: unit & emulator HTTP test lengkap termasuk skenario hasil diff review Codex Astra.

### 5B-2 — Simulasi visual akses pengguna read-only (`d25e4ba`)
- `backend/msa-access.mjs`, `backend/msa-auth.mjs`, `backend/msa-portal-session.mjs`: berbagi `buildModules()` dan `buildPreview()` pada `inspect()` (tetap 1 transaksi dan 1 clock tick) yang mengembalikan navigasi bawah, modul Kelola, aksi tombol cepat, kartu Beranda beserta alasan izin yang kurang, dan label penugasan aktif tanpa data privat; menambah `POST /api/portal/access/accounts/:uid/organizations/:org/simulate` (read-only murni, evaluasi delta tambah/kurangi izin di memori lewat `evaluate()` tanpa menulis database).
- `msa-access.js`, `ui/msa-admin.css`: menambah tab `Izin efektif` | `Simulasi tampilan`, banner simulasi jelas, dan panel uji delta izin what-if tanpa tombol ubah/simpan data.
- `tests/msa-access.test.mjs`: menambah test kontrak `preview` dan simulasi what-if read-only.

### 5C — Editor tampilan berbasis token (`2e29d52`)
- `backend/msa-appearance.mjs`, `backend/msa-auth.mjs`, `backend/msa-access.mjs`, `backend/msa-portal-session.mjs`: layanan di balik `ABC_MSA_APPEARANCE=1` + M3 + `test-*`, digerbang izin `system:appearance:manage` lewat `evaluate()`. Validasi server kontras WCAG AA (≥4.5:1 terhadap `#ffffff`), allowlist tema (`pil-abc`, `hangat`, `tenang`) dan font (`baloo-nunito`, `nunito-clean`, `system-sans`), mode logo, teks merek/sambutan, penyesuaian nama tampilan per organisasi, dan visibilitas widget Beranda; alur transaksional draf → publikasi → kembalikan bawaan → rollback revisi (`msaAppearanceHistory` & `msaAppearanceAudit`); endpoint baca publik `GET /api/portal/appearance/published` (tidak pernah membocorkan draf atau audit).
- `msa-appearance-runtime.js`, `msa-appearance.html`, `msa-appearance.js`, `ui/msa-appearance.css`, `admin-server.mjs`, `msa-session.js`, `msa-portal.js`: UI editor tampilan lengkap dengan live preview ponsel/desktop, indikator rasio kontras WCAG AA, riwayat & tombol pulihkan revisi, serta penerapan tampilan terbit opt-in pada shell dan Beranda.
- `tests/msa-appearance.test.mjs`, `tests/emulator/msa-appearance.test.mjs`, `tests/msa-portal-focus.test.mjs` (`381dfde`): unit test, emulator HTTP test, dan penambahan binding runtime 5C pada VM harness `msa-portal-focus.test.mjs`.

### 5D — Katalog templat terkonfigurasi (`6e0a70f`)
- `backend/msa-templates.mjs`, `backend/msa-auth.mjs`, `backend/msa-route.mjs`, `backend/msa-access.mjs`: layanan di balik `ABC_MSA_TEMPLATES=1` + M3 + `test-*` di koleksi `msaCoreOrganizations/{org}/msaTemplates/{id}` untuk 4 jenis (`inventory-category`, `receipt-category`, `communication-template`, `operational-checklist`). ID internal dan `kind` immutable, arsip-only (tidak pernah menghapus), `expectedRevision` + idempotency `requestId` + `msaTemplateAudit`, isolasi baca organisasi vs tulis `programs:write`.
- `msa-templates.html`, `msa-templates.js`, `ui/msa-templates.css`, `admin-server.mjs`, `msa-session.js`: UI 4 tab jenis templat, filter aktif/arsip, tombol salin teks untuk templat komunikasi (juga tersedia untuk pembaca read-only), serta dialog `<dialog>` tambah/ubah/arsipkan/aktifkan kembali.
- `tests/msa-templates.test.mjs`, `tests/emulator/msa-templates.test.mjs`: unit test validasi & siklus hidup serta emulator HTTP test isolasi organisasi & modul portal.

## Kontrak yang berubah (mandatory, for other agents)
- **Feature flags baru (default off → 503, hanya `test-*` + M3):**
  - `ABC_MSA_APPEARANCE=1` (5C Appearance Editor)
  - `ABC_MSA_TEMPLATES=1` (5D Configurable Templates)
- **Endpoint baru:**
  - `GET /api/portal/roles/accounts[?q=]`
  - `GET /api/portal/roles/accounts/:uid`
  - `POST /api/portal/roles/accounts/:uid/grants`
  - `POST /api/portal/roles/accounts/:uid/restrictions`
  - `POST /api/portal/access/accounts/:uid/organizations/:org/simulate`
  - `GET /api/portal/appearance`, `POST /api/portal/appearance/draft`, `POST /api/portal/appearance/publish`, `POST /api/portal/appearance/restore`, `POST /api/portal/appearance/revert`, `GET /api/portal/appearance/published`
  - `GET /api/stage9a/organizations/:org/templates[?kind=&status=]`, `POST /api/stage9a/organizations/:org/templates/:templateId`
- **Halaman & aset statis baru (`admin-server.mjs` & `msa-session.js` Kelola → Data & sistem):**
  - `/msa-appearance.html` (`msa-appearance.js`, `msa-appearance-runtime.js`, `ui/msa-appearance.css`)
  - `/msa-templates.html` (`msa-templates.js`, `ui/msa-templates.css`)
- **Perluasan respons & DOM:**
  - `GET /api/stage9a/organizations/:org/home`: menambah `today.office`, `personal.activeLoans`, `custody`, `leader`, serta jenis tugas `receipt-fix`, `my-loan-overdue`, `unit-incoming` dan aksi `stock-record`.
  - `msa-portal.html`: menambah `<section id="portal-leader" class="portal-leader" hidden aria-labelledby="portal-leader-title"></section>`.
  - `GET /api/portal/access/accounts/:uid/organizations/:org`: menambah field `preview` (tetap mempertahankan 1 transaksi & semua field lama).
  - `tests/msa-portal-focus.test.mjs`: menambah binding mock `applyWidgetVisibility`, `getPublishedAppearance`, `loadPublishedAppearance` pada VM context (tanpa mengubah asersi).

## Kebutuhan integrasi (for the integrator)
- `sw.js` cache version: no (halaman portal/admin aktif tidak dilayani oleh legacy `sw.js`).
- New modules in `server.mjs`: no (semua rute baru terpasang di `backend/msa-portal-session.mjs`, `backend/msa-route.mjs`, dan aset statis di `admin-server.mjs`).
- Proposed `PROJECT_STATUS.md` index line: `29 Desember 2026 (3) — Fase 4E dan Fase 5 (5B-1, 5B-2, 5C, 5D): IMPLEMENTED di balik flag dalam lingkup test-* (lokal, belum di-push sesudah 3f381a5); Produksi: NO-GO.`

## Actual verification
- `npm.cmd run check`: PASS (379/379 JS/MJS files).
- `npm.cmd test`: PASS (532/532 unit tests across `tests/*.test.mjs`, setelah perbaikan VM harness `tests/msa-portal-focus.test.mjs`).
- `node --test tests/msa-roles-browser.mjs tests/ui-state-markup.test.mjs`: PASS (2/2).
- `node --test tests/msa-phase5-browser.mjs`: PASS (3/3 — Chromium Playwright di 360 px & 1365 px, 0 horizontal overflow, touch target ≥44 px, 0 `pageerror` untuk tab simulasi `msa-access.html`, editor `msa-appearance.html`, dan katalog `msa-templates.html` mode pengelola + hanya-baca).
- Targeted Firestore & Auth emulator regression via `run-targeted-emulator.mjs`: PASS (13/13):
  - `tests/emulator/msa-home-summary.test.mjs`: 3/3 PASS
  - `tests/emulator/msa-roles.test.mjs`: 2/2 PASS (termasuk verifikasi ulang setelah perbaikan diff review Codex Astra)
  - `tests/emulator/msa-appearance.test.mjs`: 1/1 PASS
  - `tests/emulator/msa-templates.test.mjs`: 1/1 PASS
  - `tests/emulator/msa-authz-acceptance.test.mjs`: 6/6 PASS (termasuk 1G migration `legacy-*`)
- `git diff --check`: bersih (hanya peringatan CRLF bawaan Windows).
- **Not tested:**
  - Perangkat HP fisik, Safari/iOS, dan pembaca layar (TalkBack/VoiceOver).
  - Uji browser penuh berbasis emulator `tests/msa-access-browser.mjs` dan `tests/msa-portal-browser.mjs` (belum dijalankan ulang untuk paket 5B-2/5C/5D).
  - Fitur tertunda sesuai keputusan A2: unggah foto nota (Firebase Storage P2), proyeksi tulis Google Sheets, integrasi WhatsApp Cloud API / email (H1).

## Risks and open questions
- Pembatas percobaan K5 (`consumeAttempt`) tetap per proses memori lokal (belum terdistribusi untuk produksi).
- Indeks komposit dan aturan TTL produksi Firestore belum pernah diterapkan ke proyek produksi; status tetap `Production: NO-GO`.
- Perubahan lokal pra-sesi di `.claude/launch.json` dan berkas tak terlacak `screenshots/*` tidak disentuh dan tidak di-commit.

## Serah terima
- Task author and turn status: selesai dan di-push ke `origin/development` atas persetujuan pengguna.
- Baseline commit: `e6a0480` (origin sebelumnya `3f381a5`); commits paket ini: `788f369`, `e5281e9`, `d25e4ba`, `2e29d52`, `6e0a70f`, `381dfde`, `1a9eca6`, plus commit uji browser `tests/msa-phase5-browser.mjs`.
- Local changes of other tasks that are kept: `.claude/launch.json` (modified), `screenshots/*` (untracked).
- Remaining work, cross-area needs, or unresolved conflicts: verifikasi perangkat fisik/Safari/TalkBack, ulangan suite emulator browser penuh, dan keputusan lanjut untuk item tertunda (Storage/Sheets/WhatsApp).
- The receiving agent reads the status, the diff and the latest file content again, as `AGENTS.md` requires, before it starts to write.

## For the reviewer
- Requested focus: guard last-Superadmin lintas model (5B-1), read-only boundary pada `simulate` (5B-2), validasi kontras/allowlist & isolasi draf (5C), isolasi organisasi & immutability ID templat (5D), serta layout 360 px pada `msa-appearance.html` dan `msa-templates.html`.
- Diff: `git diff e6a0480..381dfde` (semua berkas baru sudah ter-commit di branch `development`). Do not switch branches for a review.

## Answers to the review
Review read-only kolaborator Codex Astra (`gpt-6.3-astra`) dijalankan dua kali untuk paket berisiko tinggi 5B-1 (rencana `codex-c98bab40-e3f4-4e9b-941f-2992cce37dbf` dan diff `codex-aa1856fa-6906-4fce-a0a1-87ce2388da29`):
- Plan review (Blocker/High/Medium/Low): seluruh temuan — termasuk serialisasi lintas model `msa-accounts.mjs` & `msa-roles.mjs` pada `msaSecurity/roleChanges`, urutan route `/accounts` sebelum `/:roleId`, batas aktif 200 per akun, dan fail-closed R3 — diterapkan sebelum implementasi. Verified in the code: yes.
- Diff review (0 Blocker, 2 High, 3 Medium, 1 Low): seluruh temuan diterima dan diperbaiki pada `e5281e9` (pemisahan query aktif vs dicabut pada `accountDetail`, batas global 200 Superadmin pada `saveGrant`, validasi `permissionCatalog[p].allowedScopes` pada `saveRestriction`, helper ketat `strId`, serta pemisahan `virtualId` vs `reserved` agar grant migrasi `legacy-*` tetap terbaca dan bisa dicabut). Verified in the code: yes (unit 14/14 & emulator 2/2 PASS).
