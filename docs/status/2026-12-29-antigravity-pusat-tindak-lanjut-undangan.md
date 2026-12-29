# Fase 6B — pusat tindak lanjut undangan lintas pelayanan dan integrasi Beranda (Perlu tindakan)

Agent: Antigravity (orchestrator) + Codex Astra High (`gpt-6.3-astra`, high, read-only reviewer) · Branch: development · Base: development @ ae9ea56 · Date: 2026-12-29
Status: IMPLEMENTED · Production: NO-GO

## Summary
Melanjutkan Fase 6 Communication Center sesuai grand plan: 4 commit lokal (`d651c04..ae9ea56`) di-push ke `origin/development`, lalu ditambahkan endpoint baca-saja `GET /api/stage9a/organizations/:org/invitations/follow-ups`, kartu tugas `invitations-followup` di Beranda (`Perlu tindakan`), serta tampilan antrean lintas pelayanan `msa-invitations.html?org=<org>&view=queue`. Rancangan dan diff ditinjau read-only oleh Codex Astra High dan seluruh temuannya diperbaiki serta diuji hingga Android Emulator API 35.

## Changes
- `backend/msa-invitations.mjs`: mengekspor `followUpKind(inv, event, at)` yang selaras dengan `invitationFollowUp()` di klien; menambah metode transaksional baca-saja `followUps(actor, org)` yang memindai event terbuka mendatang lewat index komposit existing `(organizationId[, programId], status, startDate)` di `firestore.indexes.json`, memvalidasi konsistensi `raw.id === doc.id`, mengevaluasi `invitations:send` per event aktual (mendukung grant tingkat organisasi maupun program-scoped dengan isolasi program), menyelesaikan boundary `startDate` sebelum sort `startAt`, membatasi jendela baca ke 25 event berizin tanpa membocorkan keberadaan event terlarang lewat `more`, serta mengembalikan hitungan agregat ketat tanpa kontak, UID/nama Volunteer, tempat, catatan, atau identitas staf.
- `backend/msa-auth.mjs`: mendaftarkan `followUps` pada wrapper `api.invitations`.
- `backend/msa-route.mjs`: menambah rute `GET /api/stage9a/organizations/:org/invitations/follow-ups` (menolak parameter query `400`, metode selain GET `405`, dan header `x-msa-organization` yang tidak cocok `403`).
- `backend/msa-home-summary.mjs`: menambah `invitations:send` pada `PERMISSIONS`, mendukung grant program-scoped `invitations:send` pada kedua gate organisasi, mengikat `api.invitations.followUps`, mengisolasi galat `409` agar tidak memutus kartu Beranda lain, serta menghasilkan tugas `invitations-followup` yang mengarah langsung ke `?org=...&event=...&filter=follow` (1 pelayanan) atau `?org=...&view=queue` (banyak pelayanan / `more`).
- `backend/msa-access.mjs`: menghitung capability `canInvite` (organisasi aktif atau grant program aktif) di `evaluateOrgContext()`, menampilkannya di `buildPreview()` (`invitations`, `canTasks`, `accessible`) dan menyertakan `invitations: true` pada `profile.organizations[]` tanpa mengubah `org.modules` atau memberi jalan pintas `events:read`.
- `msa-session.js`: membatasi `profilePaths()` untuk `/msa-invitations.html` ke organisasi target (`?org=` atau `activeOrg`) saat `profile.organizations` tersedia, sehingga akun `invitations:send` tanpa `/msa-events.html` dapat membuka halaman undangan dan pencabutan akses organisasi A segera terdeteksi saat revalidation meski organisasi B masih aktif.
- `msa-portal.js`: menambah entri `invitations-followup` pada peta `TASKS` Beranda (`Perlu tindakan`).
- `msa-invitations.js`, `ui/msa-invitations.css`: menambah mode `?view=queue` (antrean lintas pelayanan berprioritas pesan gagal → jadwal terdekat → pembaruan terlama, lencana ikon + teks, batas `hasEventsModule` per organisasi target agar tidak menampilkan tautan `Detail pelayanan` tanpa izin, panah kembali ke `/` bila tidak memegang modul Pelayanan, serta tetap mempertahankan pesan galat bare `?org=` untuk uji regresi lama).
- `tests/msa-invitations.test.mjs`, `tests/msa-home-summary.test.mjs`, `tests/msa-invitations-browser.mjs`, `tests/emulator/msa-invitations.test.mjs`, `tests/emulator/msa-home-summary.test.mjs`: menambah unit test, Playwright browser test (360/768/1365 px, multi-org, pencabutan org), dan emulator HTTP test (termasuk index komposit nyata, staf program-scoped, dan integrasi `/home`).

## Kontrak yang berubah (mandatory, for other agents)
- Endpoint baru: `GET /api/stage9a/organizations/:org/invitations/follow-ups` (read-only, hanya hitungan per pelayanan berizin, tanpa data pribadi).
- `GET /api/stage9a/organizations/:org/home`: menambah jenis tugas `invitations-followup` (`count`, `more`, `href`).
- `GET /api/portal/session` (`profile.organizations[]`): menambah boolean opsional `invitations: true` bila akun memegang `invitations:send` pada organisasi aktif (tidak mengubah `modules[]`). `inspect()`/`simulate()` `preview` menambah `invitations: boolean`.
- `msa-invitations.html`: mendukung query opsional `view=queue` (`?org=<org>&view=queue` atau `?view=queue`). Bare `?org=<org>` tanpa `event` dan tanpa `view=queue` tetap menampilkan pesan `"Buka halaman ini dari detail pelayanan."`.

## Kebutuhan integrasi (for the integrator)
- `sw.js` cache version: no
- New modules in `server.mjs`: no
- Proposed `PROJECT_STATUS.md` index line: `29 Desember 2026 — Fase 6B pusat tindak lanjut undangan lintas pelayanan & integrasi Beranda Perlu tindakan (backend index-aware, capability invitations, review Codex Astra High, uji Android Emulator API 35): IMPLEMENTED di lingkup test-*; Produksi: NO-GO.`

## Actual verification
- `git push origin development`: berhasil (`b7d0897..ae9ea56`, 4 commit).
- `node tests/check.mjs`: PASS (379/379 berkas JS/MJS).
- `node --test tests/msa-invitations.test.mjs tests/msa-home-summary.test.mjs tests/msa-access.test.mjs tests/msa-portal-focus.test.mjs`: PASS (28/28).
- `node tests/msa-invitations-browser.mjs`: PASS (`UI 2E smoke: OK`, mencakup `?view=queue`, `more`, multi-org tanpa `/msa-events.html`, pencabutan org target, target ≥48 px, 0 overflow di 360/768/1365 px).
- `node tests/stage3.mjs --invitations`: PASS penuh (sintaks 379/379, regresi unit Stage 1–6 534/534, API undangan 1/1 pada Firebase Auth & Firestore Emulator termasuk program-scoped `/invitations/follow-ups` + `/home` + `profile.invitations`, Chrome undangan 1/1).
- Emulator Firebase terisolasi (`msa-home-summary.test.mjs` + `msa-authz-acceptance.test.mjs`): PASS 10/10 (4/4 home-summary termasuk 1-event direct href & 2-event queue href + 6/6 authz acceptance).
- Android Emulator `Luna_API35` (`-read-only -no-snapshot-save`), Android 15, `Chrome/124.0.6367.219` via ADB reverse & CDP, Mode Uji lokal (`local-test-build.mjs`, data fiktif): PASS.
  - Dua pelayanan mendatang disiapkan (`Pelayanan PIC Fiktif` menunggu jawaban, `Pelayanan Kedua Gagal` pesan gagal).
  - Masuk sebagai akun non-Superadmin **`Budi Staf Uji`** (memegang `invitations: true` tanpa `/msa-events.html`): Beranda `Perlu tindakan` menampilkan `2 tindak lanjut undangan` → ketuk `Tinjau` membuka `?org=fictional-abc-movement&view=queue` dengan urutan prioritas `Pelayanan Kedua Gagal` lebih dulu, tanpa tombol `Detail pelayanan`, panah kembali ke `/`, nol kebocoran kontak/tempat/UID di DOM.
  - Layout antrean pada lebar 412 CSS px: 0 horizontal overflow pada teks 100% (`scrollWidth: 412`) maupun teks 200% (`scrollWidth: 412`).
  - Ketuk `Buka tindak lanjut (1)` → catat `Bersedia` → kembali ke Beranda → kartu turun menjadi `1 tindak lanjut undangan` dengan tautan langsung ke `event=fictional-pic-upcoming&filter=follow` → catat `Bersedia` → kembali ke Beranda → tugas hilang, 0 `pageerror`. Mode Uji dan AVD ditutup bersih.
- `git diff --check`: bersih.
- Not tested: HP fisik, Safari/iOS, TalkBack, pengiriman WhatsApp/email eksternal.

## Risks and open questions
- `followUps()` memindai hingga 5 batch × 100 event per status (dibatasi 25 event berizin per tampilan) agar bacaan Firestore tetap terkendali; bila organisasi memiliki >25 pelayanan terbuka mendatang sekaligus, `more: true` muncul dengan arahan membuka daftar Pelayanan.
- Paket Fase 6 lanjutan yang menunggu arahan pengguna:
  1. Integrasi templat komunikasi 5D ke pratinjau undangan (`ABC_MSA_TEMPLATES=1`, opsional) atau pengingat terjadwal (menunggu kebijakan waktu & kanal resmi).
  2. Kajian privasi & hukum identifikasi berbantuan foto, riset aset 3D, dan kesiapan multi-tenant/komersialisasi.

## Serah terima
- Task author and turn status: Antigravity, selesai.
- Baseline commit: `ae9ea56` (`origin/development`); task scope/paths: `backend/msa-invitations.mjs`, `backend/msa-auth.mjs`, `backend/msa-route.mjs`, `backend/msa-home-summary.mjs`, `backend/msa-access.mjs`, `msa-session.js`, `msa-portal.js`, `msa-invitations.js`, `ui/msa-invitations.css`, `tests/msa-invitations.test.mjs`, `tests/msa-home-summary.test.mjs`, `tests/msa-invitations-browser.mjs`, `tests/emulator/msa-invitations.test.mjs`, `tests/emulator/msa-home-summary.test.mjs`, `docs/status/2026-12-29-antigravity-pusat-tindak-lanjut-undangan.md`.
- Local changes of other tasks that are kept: `.claude/launch.json`, `screenshots/*`.
- Remaining work: konfirmasi push commit 6B dan pemilihan paket Fase 6 berikutnya; uji perangkat fisik / Safari / TalkBack.
- The receiving agent reads the status, the diff and the latest file content again, as `AGENTS.md` requires, before it starts to write.

## For the reviewer
- Requested focus: isolasi organisasi pada `profilePaths()` & `hasEventsModule()`, pagination boundary `startDate` & penghapusan leak `more`, serta konsistensi `raw.id === doc.id` di `backend/msa-invitations.mjs`.
- Diff: `git diff ae9ea56 -- backend/msa-invitations.mjs backend/msa-auth.mjs backend/msa-route.mjs backend/msa-home-summary.mjs backend/msa-access.mjs msa-session.js msa-portal.js msa-invitations.js ui/msa-invitations.css`.

## Answers to the review
Dua tinjauan read-only oleh Codex Astra High (`gpt-6.3-astra`, effort `high`):
- **Plan review (`codex-c89b7824-232d-4aaa-bb57-7bcb203c47de`):** seluruh 4 temuan (capability `invitations: true` tanpa memberi `events:read`, dua gate program-scoped di `msa-home-summary.mjs`, pagination pasca-otorisasi berbasis index `programId` + isolasi `409`, serta batas 25 event & allowlist respons) diterapkan sebelum implementasi. Verified in the code: yes.
- **Diff review (`codex-60f22524-261d-4f70-97fb-504a747e6a30`, 2 High, 3 Medium):**
  - H1 (`msa-session.js` revalidation lintas org): accepted. `profilePaths()` untuk `/msa-invitations.html` kini hanya mengevaluasi organisasi target (`?org=` atau `activeOrg`) tanpa union lintas org dari `profile.modules`. Verified in the code: yes (`tests/msa-invitations-browser.mjs`).
  - H2 (`backend/msa-invitations.mjs` `scanTruncated` leak `more`): accepted. `more` kini hanya `authorized.length > MAX_FOLLOWUP_EVENTS`, tidak pernah dipicu oleh event terlarang. Verified in the code: yes (`tests/msa-invitations.test.mjs`, 505 event diblokir → `more: false`).
  - M1 (`backend/msa-invitations.mjs` boundary `startDate` sebelum sort `startAt`): accepted. `scanQuery()` menuntaskan seluruh event pada `cutoffDate` sebelum berhenti lalu mengurutkan berdasarkan `startAt`. Verified in the code: yes (`tests/msa-invitations.test.mjs`, `z-early`).
  - M2 (`backend/msa-invitations.mjs` konsistensi `raw.id === doc.id`): accepted. Memakai `raw.id !== doc.id` seperti `gate()`. Verified in the code: yes (`tests/msa-invitations.test.mjs`, `corrupt-doc`).
  - M3 (`msa-invitations.js` `hasEventsModule` lintas org): accepted. Dibatasi ke organisasi target ketika `profile.organizations` tersedia. Verified in the code: yes (`tests/msa-invitations-browser.mjs`).
