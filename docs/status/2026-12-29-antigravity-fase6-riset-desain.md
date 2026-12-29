# Fase 6 Bagian 2 — Kajian privasi foto anak (6D), riset visualisasi 3D (6E), dan desain multi-tenant & komersialisasi (6F)

Agent: Antigravity (orchestrator) + Codex Astra High (`gpt-6.3-astra`, high, read-only audit) · Branch: development · Base: development @ 08ce11d · Date: 2026-12-29
Status: RESEARCH & DESIGN COMPLETE (NO CODE CHANGES) · Production: NO-GO

## Summary
Menyelesaikan paket riset dan rancangan tata kelola Fase 6 bagian 2 sesuai grand plan MSA (`docs/status/2026-11-14-claude-grand-plan-msa.md`) dan `docs/msa-plan/BRIEF.md` (§2, §3, §6, §12, §13, §16), berbasis audit langsung terhadap repositori aktual dan tinjauan read-only Codex Astra High pada 19 berkas kode, serta verifikasi pasal UU No. 27 Tahun 2022 tentang Pelindungan Data Pribadi (UU PDP). Tidak ada kode produksi/pilot, aturan keamanan, atau konfigurasi yang diubah.

## Changes
- `docs/msa-plan/RISET-6D-foto-anak-privasi.md`: kajian privasi, hukum UU PDP (Pasal 4 ayat 2, Pasal 25, Pasal 34, Pasal 46, Pasal 53 + Putusan MK No. 151/PUU-XXII/2024), audit 6 celah repositori aktual (termasuk permanensi snapshot `batch.records` di `backend/attendance.mjs`, selisih header `Cache-Control: no-cache` vs `no-store`, PNG-only sanitizer di `backend/msa-visual-image.mjs`, dan bypass Superadmin di `backend/msa-authz.mjs`), perbandingan non-biometrik vs biometrik, rekomendasi **NO-GO untuk pengenalan wajah biometrik** dan **GO bersyarat untuk Tahap 1 foto profil non-biometrik pasca Production Readiness**, serta keputusan terbuka `P6D-1..P6D-3`.
- `docs/msa-plan/RISET-6E-visualisasi-3d-inventaris.md`: evaluasi metode 3D (single-photo AI, photogrammetry multi-sudut, LiDAR eksternal vs foto 2D), audit 4 hambatan teknis repositori aktual (kebijakan zero-bundler/zero-CDN, strict CSP di `admin-server.mjs`/`server.mjs`, belum adanya bidang media pada `msa-inventory-items.mjs`/`msa-inventory-units.mjs`, dan beban ukuran/memori WebGL pada HP Android 360 px), rekomendasi **NO-GO untuk 3D pada inventaris harian** dengan prioritas **label QR unit (`/vendor/qrcode.mjs` sudah terpasang) + foto 2D multi-sudut**, serta pagar opsional masa depan.
- `docs/msa-plan/DESAIN-6F-multi-tenant-komersialisasi.md`: audit 6 celah Production Readiness (`P1–P6`) dan 6 celah isolasi multi-tenant (`T1–T6`) dengan rujukan `file:line` aktual (termasuk `test-*` gates di 25 berkas backend, sesi in-memory & cookie tanpa `Secure`, login limiter global 60/menit, `msaVolunteers`/`msaVolunteerContacts` ber-key `uid` global, `msaCorePrograms`/`msaRoles` global, `msaAppearanceState/global` maks. 20 org, dan absensi legacy tanpa `organizationId`), perbandingan isolasi Tier A vs Tier B, siklus tenant provisioning operator-assisted, pemisahan peran `tenant-admin` vs `platform-superadmin`, daftar gerbang Go/No-Go `G1–G6`, serta keputusan terbuka `P6F-1..P6F-3`.

## Kontrak yang berubah (mandatory, for other agents)
- Tidak ada kontrak API, rute HTTP, skema Firestore, atau perilaku UI yang berubah (paket riset & desain murni).

## Kebutuhan integrasi (for the integrator)
- `sw.js` cache version: no (`sw.js` sudah dihapus dari repositori)
- New modules in `server.mjs`: no
- Proposed `PROJECT_STATUS.md` index line: `29 Desember 2026 — Fase 6 Bagian 2 dokumen riset & tata kelola (RISET-6D foto anak & UU PDP, RISET-6E kelayakan 3D inventaris, DESAIN-6F multi-tenant & Production Readiness gap audit berbasis review Codex Astra High): RESEARCH/DESIGN COMPLETE (tanpa perubahan kode); Produksi: NO-GO.`

## Actual verification
- Audit kode langsung pada `backend/msa-core.mjs`, `backend/msa-roles.mjs`, `backend/msa-appearance.mjs`, `backend/msa-portal-session.mjs`, `backend/msa-volunteers.mjs`, `backend/msa-authz.mjs`, `backend/roster.mjs`, `backend/attendance.mjs`, `backend/msa-visual-image.mjs`, `backend/msa-inventory-items.mjs`, `admin-server.mjs`, `server.mjs`, `firestore.rules`, `firestore.indexes.json`, dan `package.json`.
- Audit read-only Codex Astra High (`codex-75570f94-500b-47a8-be25-e89c5334c844`, 19/20 berkas diperiksa; `sw.js` terkonfirmasi tidak ada).
- Verifikasi rujukan pasal UU No. 27 Tahun 2022 (Pasal 4, 25, 34, 46, 53 + Putusan MK No. 151/PUU-XXII/2024) melalui pencarian web; disclaimer non-nasihat hukum disertakan pada `RISET-6D`.
- `git diff --check`: bersih; `node tests/check.mjs`: tidak perlu dijalankan ulang karena nol berkas kode diubah (tetap akan dicek tautan & kebersihan git sebelum commit).
- Not tested: validasi hukum oleh konsultan hukum/DPO formal, uji runtime produksi (belum ada proyek produksi).

## Risks and open questions
- Ketiga dokumen bersifat **rencana/riset — bukan izin implementasi**; keputusan terbuka `P6D-1..3` dan `P6F-1..3` menunggu arahan pengguna.
- Angka estimasi biaya di `RISET-6E` / `DESAIN-6F` (merujuk `H1`) adalah kisaran indikatif yang wajib diverifikasi ulang sebelum menyalakan paket Blaze atau vendor eksternal.
- Di repositori masih ada 3 commit lokal belum di-push di `development` (`b6646ee` Fase 6B, `08ce11d` Fase 6C, dan commit dokumen Fase 6 bagian 2 ini) serta temuan terpisah pre-existing `5C browser` di `tests/msa-phase5-browser.mjs`.

## Serah terima
- Task author and turn status: Antigravity, selesai.
- Baseline commit: `08ce11d` (`development`); task scope/paths: `docs/msa-plan/RISET-6D-foto-anak-privasi.md`, `docs/msa-plan/RISET-6E-visualisasi-3d-inventaris.md`, `docs/msa-plan/DESAIN-6F-multi-tenant-komersialisasi.md`, `docs/status/2026-12-29-antigravity-fase6-riset-desain.md`.
- Local changes of other tasks that are kept: `.claude/launch.json`, `screenshots/*`.
- Remaining work: tinjauan pengguna atas keputusan terbuka `P6D-1..3` dan `P6F-1..3`, persetujuan push, serta penentuan langkah berikutnya (perbaikan `5C browser`, paket QR tag unit 3J, atau persiapan Production Readiness G1–G5).
- The receiving agent reads the status, the diff and the latest file content again, as `AGENTS.md` requires, before it starts to write.

## For the reviewer
- Requested focus: akurasi rujukan `file:line` pada `RISET-6D`, `RISET-6E`, dan `DESAIN-6F`, kelengkapan celah multi-tenant `T1–T6` dan Production Readiness `P1–P6`, serta kesesuaian batas `BRIEF.md` & `AGENTS.md`.
- Diff: `git show --stat HEAD` (4 berkas markdown baru).

## Answers to the review
Audit read-only Codex Astra High (`codex-75570f94-500b-47a8-be25-e89c5334c844`, 19 berkas):
- Ketiadaan `sw.js`, perbedaan `Cache-Control: no-cache` (`server.mjs:42`) vs `no-store` (`admin-server.mjs:114`), risiko permanensi snapshot `batch.records` (`backend/attendance.mjs:76–80, 129–131`), bypass Superadmin (`backend/msa-authz.mjs:189–194`), PNG-only sanitizer (`backend/msa-visual-image.mjs`), CSP & zero-bundler (`admin-server.mjs:103–114`, `package.json`), global login limiter 60/menit (`backend/msa-auth.mjs:36–52`), `msaCorePrograms` global (`backend/msa-core.mjs:43, 98`), `msaAppearanceState/global` maks. 20 override (`backend/msa-appearance.mjs:71, 102`), dan 3 index + 1 TTL (`firestore.indexes.json`) seluruhnya dimasukkan secara akurat ke `RISET-6D`, `RISET-6E`, dan `DESAIN-6F`. Ditambah verifikasi langsung `msaVolunteers`/`msaVolunteerContacts` ber-key `uid` global (`backend/msa-volunteers.mjs:48–66`).
