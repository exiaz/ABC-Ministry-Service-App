# Fase 6C — integrasi templat pesan komunikasi 5D ke undangan dan pengingat Volunteer

Agent: Antigravity (orchestrator) + Codex Astra High (`gpt-6.3-astra`, high, read-only reviewer) · Branch: development · Base: development @ b6646ee · Date: 2026-12-29
Status: IMPLEMENTED · Production: NO-GO

## Summary
Melanjutkan Fase 6 Communication Center (opsi 6 bagian 1): mengintegrasikan katalog templat komunikasi 5D (`communication-template` di `backend/msa-templates.mjs`, opsional di balik flag `ABC_MSA_TEMPLATES=1`) ke pratinjau, pembuatan, pengingat, dan pembukaan pesan manual `msa-invitations` tanpa mengirim pesan otomatis atau menyimpan isi pesan/kontak di Firestore. Rancangan dan diff ditinjau read-only oleh Codex Astra High dan seluruh temuannya diperbaiki serta diverifikasi hingga Android Emulator API 35.

## Changes
- `backend/msa-invitations.mjs`:
  - Memperketat `renderMessage(kind, event, name, customTemplate)` memakai allowlist penanda `{nama}`, `{pelayanan}`, `{tanggal}`, `{jam}`, `{lokasi}` dengan `Object.hasOwn` (bebas prototype lookup seperti `{toString}`/`{constructor}`), substitusi single-pass, preservasi baris baru untuk `body`, fallback subjek bawaan untuk email, dan penolakan `409` bila isi terender kosong.
  - Menambah metode transaksional baca-saja `templates(actor, org, eventId)` yang memeriksa `gate(..., ['volunteers:read'])` terlebih dahulu sebelum flag `ABC_MSA_TEMPLATES`, lalu mengembalikan proyeksi allowlist templat `communication-template` aktif organisasi (tanpa `createdBy`/`updatedBy`/isi pesan).
  - Menambah `resolveTemplate()` dengan penguncian `templateRevision` dan `templateDigest` (hash `[channel, subject, body]`): pemilihan pada `create`/`remind`/`set-template` mewajibkan status aktif + revisi cocok; `open` memblokir drift teks/kanal (`409`) sambil tetap mengizinkan templat yang hanya diarsipkan/diubah label tanpa perubahan isi (menjaga jaminan archive-only 5D).
  - Menambah parameter opsional `kind` (`invitation` | `reminder`) dan `templateId` pada `preview()`, serta aksi `set-template` untuk memperbarui atau mereset templat ke bawaan sistem pada undangan `draft`/`failed` (membuka blokir drift bahkan saat flag dimatikan).
  - Memperketat replay `open` (memeriksa identitas dokumen, `old.revision === prior.result.revision`, `messageStatus === 'opened-by-staff'`, dan `obsoleteReminder`), mereset `templateId`/`templateRevision`/`templateDigest` menjadi `null` pada `remind` bawaan dengan `Object.hasOwn`, serta membatasi eksposur metadata templat (`templateId`, `templateLabel`, `history[].templateId`, `templateReset`) di `list()` hanya untuk akun yang memegang `TEMPLATE_READ_PERMISSIONS`.
- `backend/msa-auth.mjs`: mendaftarkan `templates` pada wrapper `api.invitations`.
- `backend/msa-route.mjs`: menambah rute terpisah `GET /api/stage9a/organizations/:org/invitations/templates?eventId=<eventId>` (menghindari tabrakan dengan `/:uid`, memeriksa header `x-msa-organization`, menolak non-GET `405` dan query tidak valid `400`), serta mengizinkan query opsional `templateId` dan `kind` pada `GET .../preview`.
- `msa-invitations.js`, `ui/msa-invitations.css`:
  - Menambah pemilih templat `<select>` (dengan `<label for>` eksplisit) + pratinjau pesan langsung pada langkah 2 `Undang Volunteer`, dialog `Siapkan pengingat`, dan dialog `Ubah templat`, lengkap dengan pengurut permintaan, validasi `templateRevision`, pemblokiran tombol submit saat pratinjau pending/gagal/tak lengkap atau setelah konflik revisi `409`, serta retry saat katalog templat gagal dimuat (tanpa menyamarkan galat jaringan sebagai templat arsip).
  - Menampilkan info templat pada kartu/tabel, dialog `Buka WhatsApp`/`Buka email`, dan entri `Riwayat tindak lanjut` (termasuk label netral saat `templateId` disaring izin).
- `msa-templates.js`: melengkapi petunjuk `#tpl-body-hint` menjadi `{nama}, {pelayanan}, {tanggal}, {jam}, {lokasi}`.
- `tests/emulator/msa-test-build.mjs`: mengaktifkan `ABC_MSA_TEMPLATES='1'` pada Mode Uji lokal (`test-auth-pilot-*`) dan menambahkan 2 seed fiktif `communication-template` (`undangan-pelayanan-ramah` dan `pengingat-h1-wa`).
- `tests/msa-invitations.test.mjs`, `tests/msa-invitations-browser.mjs`, `tests/emulator/msa-invitations.test.mjs`: menambah unit test 6C, Playwright browser test 6C (360/768/1365 px), dan emulator HTTP test 6C.

## Kontrak yang berubah (mandatory, for other agents)
- Endpoint baru: `GET /api/stage9a/organizations/:org/invitations/templates?eventId=<eventId>` (read-only; mengembalikan `{ enabled: boolean, templates: [{ id, label, description, channel, hasSubject, revision }] }` setelah otorisasi `invitations:send` + `volunteers:read`).
- `GET /api/stage9a/organizations/:org/events/:eventId/invitations/:uid/preview`: mendukung query opsional `templateId` dan `kind` (`invitation` | `reminder`); mengembalikan tambahan `templateId`, `templateLabel`, `templateRevision`, dan `templateVersion: 'org-template-v<N>'` saat memakai templat organisasi.
- `POST /api/stage9a/organizations/:org/events/:eventId/invitations/:uid`:
  - `create` dan `remind` menerima pasangan opsional `templateId` + `templateRevision` (keduanya wajib berpasangan; bila dihilangkan pada `remind`, templat direset ke bawaan sistem).
  - Menambah `action: 'set-template'` (dengan `templateId` + `templateRevision` opsional; menghilangkannya mereset ke bawaan sistem) untuk status `draft`/`failed` non-obsolete.
- `GET .../invitations` (`list`): menyertakan opsional `templateId`, `templateLabel`, serta `history[].templateId` / `history[].templateReset` hanya untuk akun pemegang `TEMPLATE_READ_PERMISSIONS`.

## Kebutuhan integrasi (for the integrator)
- `sw.js` cache version: no
- New modules in `server.mjs`: no
- Proposed `PROJECT_STATUS.md` index line: `29 Desember 2026 — Fase 6C integrasi templat pesan komunikasi 5D ke undangan & pengingat Volunteer (ABC_MSA_TEMPLATES=1 opsional, anti-drift revisi/digest, review Codex Astra High, uji Android Emulator API 35): IMPLEMENTED di lingkup test-*; Produksi: NO-GO.`

## Actual verification
- `node tests/check.mjs`: PASS (379/379 berkas JS/MJS).
- `node --test tests/msa-invitations.test.mjs tests/msa-templates.test.mjs tests/msa-home-summary.test.mjs tests/msa-access.test.mjs`: PASS (30/30).
- `node tests/msa-invitations-browser.mjs`: PASS (`UI 2E smoke: OK`, mencakup 2E/6A/6B/6C, blokir submit saat preview error/tanpa revisi, retry error katalog, konflik `409`, label riwayat tersaring, target ≥48 px, 0 overflow di 360/768/1365 px).
- `node tests/msa-phase5-browser.mjs`: `5B-2 browser` PASS, `5D browser` PASS (`msa-templates.html` tetap bersih); `5C browser` (`msa-appearance.html`, di luar lingkup 6C dan tidak disentuh) gagal pre-existing timeout `#apr-form`.
- `node tests/stage3.mjs --invitations`: PASS penuh (sintaks 379/379, regresi unit Stage 1–6 535/535, API undangan emulator 1/1 termasuk skenario 6C, Chrome undangan emulator 1/1).
- Android Emulator `Luna_API35` (`-read-only -no-snapshot-save`), Android 15, `Chrome/124.0.6367.219` via ADB reverse & CDP, Mode Uji lokal (`local-test-build.mjs` + `ABC_MSA_TEMPLATES=1`, data fiktif): PASS.
  - Verifikasi 2 seed templat 5D di `/msa-templates.html` sebagai Superadmin, lalu masuk sebagai akun non-Superadmin **`Budi Staf Uji`**.
  - Alur lengkap: `Undang Volunteer` (ganti live ke `Undangan ramah (WA / Email)`) → `Buka WhatsApp` (URL `wa.me/628123450000?text=...` memuat teks multiline kustom, nol teks/URL/nomor di DOM) → `Tandai sudah dikirim` → `Siapkan pengingat` (ganti live ke `Pengingat H-1 WhatsApp`) → `Ubah templat` (reset ke `Bawaan sistem`) → `Buka WhatsApp` (kembali ke teks pengingat bawaan) → `Riwayat tindak lanjut` menampilkan 6 langkah lengkap.
  - Layout pada lebar 412 CSS px: 0 horizontal overflow pada dialog maupun halaman pada teks 100% (`scrollWidth: 412`) dan 200% (`scrollWidth: 412`), seluruh kontrol terlihat ≥48 px, 0 `pageerror`. Mode Uji dan AVD ditutup bersih.
- `git diff --check`: bersih.
- Not tested: HP fisik, Safari/iOS, TalkBack, pengiriman WhatsApp/email eksternal, pengiriman terjadwal otomatis.

## Risks and open questions
- Integrasi bersifat opt-in penuh di balik `ABC_MSA_TEMPLATES=1` dan tetap manual (staf membuka tautan di perangkat sendiri); pengiriman otomatis via WhatsApp Business Platform / Gmail API tetap menunggu riset biaya, kebijakan pesan, dan gate Production Readiness.
- Pengamatan di luar lingkup: `5C browser` di `tests/msa-phase5-browser.mjs` (`msa-appearance.html`) gagal timeout `#apr-form` (bukan berkas yang diubah di 6C; dicatat terpisah agar tidak tertutup).
- Paket Fase 6 berikutnya yang menunggu arahan pengguna:
  1. Kajian privasi & hukum identifikasi berbantuan foto (dokumen riset, tanpa implementasi biometrik), riset kelayakan visualisasi aset 3D, atau desain kesiapan multi-tenant/komersialisasi.
  2. Push 2 commit lokal (`b6646ee` Fase 6B + commit Fase 6C) ke `origin/development` bila disetujui.

## Serah terima
- Task author and turn status: Antigravity, selesai.
- Baseline commit: `b6646ee` (`development`); task scope/paths: `backend/msa-invitations.mjs`, `backend/msa-auth.mjs`, `backend/msa-route.mjs`, `msa-invitations.js`, `ui/msa-invitations.css`, `msa-templates.js`, `tests/emulator/msa-test-build.mjs`, `tests/msa-invitations.test.mjs`, `tests/msa-invitations-browser.mjs`, `tests/emulator/msa-invitations.test.mjs`, `docs/status/2026-12-29-antigravity-integrasi-templat-undangan.md`.
- Local changes of other tasks that are kept: `.claude/launch.json`, `screenshots/*`.
- Remaining work: konfirmasi push commit 6B+6C, pemilihan paket Fase 6 berikutnya, dan uji perangkat fisik / Safari / TalkBack.
- The receiving agent reads the status, the diff and the latest file content again, as `AGENTS.md` requires, before it starts to write.

## For the reviewer
- Requested focus: penguncian `templateRevision` + `templateDigest`, validasi replay `open`, pemisahan izin baca metadata templat di `list()`/`history`, dan penanganan galat katalog + preview di `msa-invitations.js`.
- Diff: `git diff b6646ee -- backend/msa-invitations.mjs backend/msa-auth.mjs backend/msa-route.mjs msa-invitations.js ui/msa-invitations.css msa-templates.js tests/emulator/msa-test-build.mjs`.

## Answers to the review
Dua tinjauan read-only oleh Codex Astra High (`gpt-6.3-astra`, effort `high`):
- **Plan review (`codex-c80b1cd7-e3bb-4fac-86b3-e75b9caea6ad`):** seluruh 6 temuan (anti-drift `templateRevision`/`templateDigest` + `set-template`, validasi ketat `open` replay, guard `TEMPLATE_READ_PERMISSIONS` di `list`/`history`, reset eksplisit `Object.hasOwn`, blokir submit saat preview pending/error, dan endpoint terpisah `/invitations/templates?eventId=`) diterapkan sebelum implementasi. Verified in the code: yes.
- **Diff review (`codex-ccff99f8-4ce1-4ebf-952c-bfaa7c90b9dd`):**
  - High (existing 2E storage of UID in Firestore/audit & volunteer identity in `list`/`preview`): noted — kontrak 2E lama yang wajib dijaga; tidak ada kebocoran kontak/body/UID baru.
  - M1 (`msa-invitations.js` `loadTemplates` menyamarkan error jaringan sebagai katalog kosong): accepted. `loadTemplates()` kini mengembalikan `{ ok, enabled, templates, error }`; galat 5xx/timeout menampilkan retry tanpa klaim palsu templat arsip. Verified in the code: yes (`tests/msa-invitations-browser.mjs`).
  - M2 (`msa-invitations.js` konflik `409` menyisakan tombol submit aktif pada revisi lama): accepted. Konflik revisi undangan memanggil `setBlocked(true)` sambil menjaga teks alasan; konflik templat memicu refresh pratinjau otomatis. Verified in the code: yes (`tests/msa-invitations-browser.mjs`).
  - M3 (`msa-invitations.js` preview tanpa `templateRevision` valid jatuh diam-diam ke bawaan): accepted. `bindPreviewStates()` dan `onSubmit` kini menolak pratinjau templat tanpa `templateRevision >= 1` yang cocok. Verified in the code: yes (`tests/msa-invitations-browser.mjs`).
  - L1 (`backend/msa-invitations.mjs` & `msa-invitations.js` label `set-template` tersaring izin keliru jadi pengembalian ke bawaan): accepted. `historyView()` menambah flag eksplisit `templateReset: true` hanya saat `includeTemplate` aktif dan reset ke bawaan; entri tersaring menampilkan `'Templat pesan diperbarui'`. Verified in the code: yes (`tests/msa-invitations.test.mjs`, `tests/msa-invitations-browser.mjs`).
