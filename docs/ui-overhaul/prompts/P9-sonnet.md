# P9 — prompt worker Sonnet (sisa overhaul setelah P8c/M1–M3)

Disusun orkestrator 19 November 2026 dari baca status `a2e0e6b`. Satu prompt = satu sesi worker. Urutan wajib karena berkas bertumpang tindih: **S1 → S2**, **S3 → S4**. S5 baca-saja dan bisa paralel. Model: Sonnet 5.5, effort medium (S2 dan S3: high).

## Aturan bersama (tempel di awal setiap prompt)

```
Workspace: D:\Work\ABC Ministry Service App\abc-ministry-service-app, branch development. Baca AGENTS.md dan docs/ui-overhaul/BRIEF.md.
Mulai: git rev-parse --show-toplevel; git branch --show-current; git status --short. Berkas di "mockup ui_ux/" milik pengguna: jangan sentuh.
Tulis HANYA berkas di "Lingkup tulis". Jangan ubah backend/, *-server.mjs, firestore.rules, model data/absensi. Bila akar masalah di sana: berhenti, catat di laporan sebagai kebutuhan Codex.
Pertahankan id, name, data-*, ARIA, rute hash. Teks yang dipakai assertion hanya diubah bersama tesnya (catat lama → baru).
Mobile-first 360/390/768/1365 px, target sentuh ≥48 px, fokus terlihat, status ikon + teks, teks UI bahasa Indonesia. Data fiktif saja, namespace test-*.
Selesai: npm.cmd run check, npm.cmd test, plus tes browser yang disebut. Tulis docs/status/2026-11-19-claude-sonnet-<tugas>.md (template docs/status/_TEMPLATE.md; wajib "Kontrak yang berubah", "Kebutuhan integrasi", "Serah terima") dengan hasil tes aktual. Tanpa commit/push.
```

## S1 — Tindak lanjut M1/M3 (S–M)

Lingkup tulis: `msa-session.js`, `msa-assignments.js`, `ui/msa-assignments.css`, `tests/msa-access-browser.mjs`, `tests/msa-assignments-browser.mjs`, laporan status.

1. Kapsul organisasi (`msa-session.js`): tambahkan keadaan "Memuat organisasi…" selama daftar organisasi dimuat dan keadaan galat jaringan dengan tombol "Coba lagi". Sumber: `docs/status/2026-11-16-claude-m1-ui-integrasi.md` bagian "Belum / penyimpangan"; acuan `docs/ui-overhaul/SPEC-M1-organisasi-akses-efektif.md`.
2. Katalog Penugasan (`msa-assignments.js` fungsi `boot`, panggilan `call('/assignments/catalog')` tanpa `programId`): supervisor berizin program kini melihat keadaan ditolak. Baca kontrak endpoint di backend (baca saja), kirim `programId` yang benar. Bila API tidak menerima parameter yang diperlukan: berhenti, catat untuk Codex.
3. Dialog kandidat: tambahkan "Coba lagi" saat gagal memuat. Urutan divisi/tag: tambahkan tombol naik/turun (≥48 px, aria-label) di samping input angka; angka tetap ada.
Cek: `node tests/msa-access-browser.mjs` dan `node --test tests/msa-assignments-browser.mjs` dengan `ABC_MSA_AUTHZ=1` dan `ABC_MSA_AUTHZ_M3=1`; `node tests/stage3.mjs --assignments`. Tambah assertion untuk tiap keadaan baru.

## S2 — Tab Mentor M3C dapat diubah (L, setelah S1 selesai)

Lingkup tulis: `msa-assignments.js` (bagian `tabMentor`), `ui/msa-assignments.css`, `tests/msa-assignments-browser.mjs`, laporan status.

Tab Mentor kini baca-saja (`/* Tab Mentor (M3C, baca-saja) */`). API mutasi Mentor ada sejak `309262a` (paket 2D); baca handler dan pesan galatnya di backend (baca saja). Ikuti `docs/ui-overhaul/SPEC-M2-M3.md` §3 dan mockup M3 pengguna (`mockup ui_ux/MSA UI UX overhaul · Mockup M2 dan M3.html`, baca saja). Wajib: tetapkan mentor tetap per kelompok dan pengganti per sesi sesuai aturan MASTER_BRIEF, tanggal efektif, konfirmasi sebelum simpan, pesan galat server ditampilkan apa adanya, tombol nonaktif disertai alasan. UI tidak boleh menawarkan aksi yang ditolak API untuk peran pengguna.
Cek: tes browser penugasan dengan kedua flag; tambah kasus berhasil, ditolak 403, konflik revisi. Tangkapan 360 dan 1365 px di `.emulator-data/`.

## S3 — ATT-1 absensi Mentor 72 siswa (M)

Lingkup tulis: `mentor-attendance.js`, `mentor-account.css`, tes browser baru `tests/emulator/mentor-attendance-72.mjs` (atau nama setara), laporan status.

Sumber: `docs/ui-overhaul/PLAN-M2-M3-ATT.md` paket 9 dan `docs/status/2026-11-17-claude-m2-m3-audit.md` (ATT-0). Tes ukur lama dihapus di `a927335`; tulis baru dengan fixture fiktif 72 siswa. Ukur di 360 dan 390 px: tanpa overflow horizontal, CTA simpan tidak menutupi baris terakhir, pencarian dan tab segmen terjangkau, baris ≥64 px, centang ≥48 px. Perbaiki tampilan saja; logika simpan dan data absensi tidak diubah (ATT-2 "Belum diabsen" milik Codex, jangan dikerjakan).
Cek: tes baru lulus; `node --test tests/mentor-attendance.test.mjs`.

## S4 — Sisa P3c dan tangkapan setelah P8 (S, setelah S3 selesai)

Lingkup tulis: `mentor-account.js`, `mentor-account.css`, `account-recovery.*` (hanya tampilan), laporan status.

1. Periksa dulu apakah masih terbuka (laporan `docs/status/2026-11-10-claude-p3c-orkestrasi.md` bagian Status): ikon galat di halaman Mentor, tinjauan visual Pemulihan dan ruang peninjau. Perbaiki yang masih terbuka; yang sudah beres cukup dicatat dengan bukti.
2. Ambil tangkapan 360/390/768/1365 px untuk `identity-review` dan `migration-readiness`, dan ukur `.brand-copy` (harus 12 px setelah `a2e0e6b`) lewat computed style. Hanya bukti; perbaikan di luar lingkup tulis dicatat sebagai temuan.
Cek: runner pilot/emulator yang ada; tangkapan di `.emulator-data/`.

## S5 — Diagnosis timeout `msa-portal-browser` (baca-saja, M)

Lingkup tulis: hanya `docs/status/2026-11-19-claude-sonnet-diagnosis-portal-browser.md`.

`node --test tests/msa-portal-browser.mjs` (±7 menit, jalankan di latar) timeout di `#admin-devices` (sekitar baris 186), walau overflow diperbaiki di `20a0b13`. Sumber: `docs/status/2026-11-18-claude-id-ganda-msa-org.md` bagian Risiko; dugaan di `backend/msa-portal-session.mjs:44-45`. Temukan akar masalah dengan bukti (log, langkah reproduksi, baris kode). Jangan memperbaiki apa pun. Laporan: akar masalah, apakah UI atau backend, usulan perbaikan minimal, dan siapa pemiliknya (Claude UI atau Codex).
