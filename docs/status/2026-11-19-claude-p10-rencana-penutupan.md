# P10 — rencana penutupan UI/UX overhaul

Agen: Claude (Opus, orkestrator; sesi perencanaan saja) · Branch: development · Basis: development @ dc7e1b0 · Tanggal: 2026-11-19
Status: PLANNED / NOT IMPLEMENTED · Produksi: NO-GO

## Ringkasan
Sisa overhaul dari entri `PROJECT_STATUS.md` 19 November dipecah menjadi tiga paket Sonnet dan lima paket Haiku, semua effort low. Prompt siap tempel: [P10-sonnet.md](../ui-overhaul/prompts/P10-sonnet.md) dan [P10-haiku.md](../ui-overhaul/prompts/P10-haiku.md). Eksekusi di sesi lain; sesi ini tidak menyunting kode.

## Sisa pekerjaan dan pembagian
| Sisa (sumber) | Paket | Worker | Alasan pilihan |
|---|---|---|---|
| Residu P7: kepala halaman `msa-core`/`msa-events` tidak seragam, "Program (opsional)" merah, ruang kosong baris anggota, label PIC anonim ([P7](2026-11-10-claude-p7-audit-p4.md)) | S1 | Sonnet | Perlu menilai tampilan dan memastikan data PIC dari API |
| P7 "lima layar belum dilihat" + daftar periksa P7b; tangkapan P8a 360–1365 belum dijalankan ([P7](2026-11-10-claude-p7-audit-p4.md), [P8a](2026-11-15-claude-p8a-kosmetik.md)) | S2 | Sonnet | Audit visual, kontras dan fokus butuh penilaian |
| P4d: tabel-menjadi-kartu dan data terburuk belum dikerjakan ([P4d](2026-11-10-claude-p4d-orkestrasi.md)) | S3 | Sonnet | Tes browser baru dan CSS responsif |
| Rujukan admin lama di pesan server belum diperiksa ([pensiun](2026-11-18-claude-sonnet-pensiun-admin-lama.md)); hex, `theme-color`, label isian | H1 | Haiku | Scan baca-saja dengan bukti baris |
| Penggantian hex → token persis, `theme-color` | H2 | Haiku | Dibatalkan setelah H1 (lihat keputusan) |
| 22 tombol aksi tanpa `ui-btn` (H1 c-1) | S4 | Sonnet | Ubah kelas dan layout tombol di beberapa halaman, perlu tinjauan visual |
| Regresi akhir semua suite | H3 | Haiku | Hanya menjalankan dan melapor |
| Entri `PROJECT_STATUS.md` P10 | H4 | Haiku | Ringkasan fakta dari laporan |
| Commit per paket | H5 | Haiku | Worker khusus commit sesuai `AGENT_WORKFLOW.md` butir 6 |

## Urutan
Satu penulis aktif di workspace bersama (`AGENTS.md`), jadi paket penulis berjalan berurutan.

1. Gelombang 0: **H1** (baca-saja), boleh bersamaan dengan S1.
2. Gelombang 1: **S1** → tinjau diff → **H5** commit S1.
3. Gelombang 2: **S2** → tinjau tangkapan dan diff → **H5** commit S2 → **S2b** → **H5** commit S2b.
4. Gelombang 3: **S3** → tinjau → **H5** commit S3.
5. Gelombang 4: **S4** → **H5** commit S4 → **H3** regresi → **H4** PROJECT_STATUS → **H5** commit H4.

Setiap gelombang ditutup dengan tinjauan: baca laporan, `git diff`, dan tangkapan di `.emulator-data/p10/`. Worker effort low cenderung melewatkan sisa C10 dan salah ukur, jadi tangkapan wajib dilihat sebelum commit. Bila tinjauan menemukan cacat, kirim ronde perbaikan ke worker yang sama dengan daftar temuan.

## Keputusan orkestrator atas H1 dan S1 (19 November)
- H1 b (`#fff` di `ui/msa-components.css:6,207`): dibiarkan. Celah putih pada cincin fokus memang disengaja (BRIEF: cincin fokus biru bercelah putih) dan tidak boleh ikut berubah bila token permukaan berganti.
- H1 d (`ui-review.html` `#f8f8f8`): dibiarkan, karena halaman galeri/prototipe dan di luar `msa-*.html`.
- H1 a: tiga baris README hanya mencatat bahwa halaman lama sudah dipensiunkan, dan itu benar. `local-demo.mjs:302` hanya teks log (Codex, prioritas rendah). Komentar di `msa-accounts.js:13` dibiarkan.
- Akibatnya **H2 dibatalkan**: tidak ada penggantian mekanis yang tersisa.
- H1 c-1 (22 tombol aksi tanpa `ui-btn` di `msa-users`, `msa-devices`, `msa-accounts`, `msa-dashboard`, `msa-core` form/login, `msa-registration-ui`) menjadi paket baru **S4 (Sonnet)** setelah S3. c-2 (chip, tab, baris daftar) dikecualikan karena memang komponen khusus.
- S1: diff ditinjau dan diterima. Perubahan satu baris di `msa-intake.css` (di luar lingkup tulis) diterima karena aturan warnanya memang ada di sana. `summary` "Administrasi platform" yang masih merah di `msa-core` ikut masuk S2. Tangkapan S1 memakai harness statis (DOM fiktif), bukan emulator.
- `tests/msa-portal-browser.mjs` gagal juga di baseline (`The client has already been terminated`, ±130 dtk). Diagnosis ([laporan](2026-11-19-claude-sonnet-p10-diagnosis-portal.md)): race di tes baris 164, karena asersi kunci gulir dibaca sebelum `toggle` terpicu; galat Firestore hanya akibat susulan. Perbaikan `waitForFunction` digabung ke S2. S1 di-commit `5202388`.
- S2 ([laporan](2026-11-19-claude-sonnet-p10-s2.md)): diff diterima, yaitu target 44 → 48 px, dua `summary` jadi tinta, dan tes portal tahan race; `msa-portal-browser` lulus. T3 (`--visual` "not stable") sedang diisolasi terhadap HEAD penuh sebelum commit. T1 (lembar filter ponsel tidak mengunci gulir) dan T2 (galat isian memakai gelembung bawaan browser berbahasa Inggris) menjadi paket **S2b (Sonnet)** di `msa-events.js`, dijalankan setelah S2 di-commit.
- S2b ([laporan](2026-11-19-claude-sonnet-p10-s2b.md), 20 November): diff dan tangkapan 360 px diterima. Filter ponsel mengunci gulir, formulir pelayanan memakai `novalidate` dengan pesan Indonesia inline, dan tes visual menunggu rect gambar stabil; `--visual` PASS. Flake `#admin-devices` (S5) tetap terbuka dan masuk catatan H3.
- S3 ([laporan](2026-11-19-claude-sonnet-p10-s3.md)): halaman MSA tidak memakai tabel, jadi P4d "tabel-menjadi-kartu" cukup dengan pembungkusan CSS kartu akun. Tes baru `tests/emulator/msa-worst-data-ui.mjs` (mock API, bukan emulator) memeriksa lima halaman, data kosong dan 50 baris, 360/1365 px. Tes itu juga menemukan heading dasbor tertutup `#msa-org`, dan cacat itu diperbaiki. Commit `29c8c0e`.
- S4 ([laporan](2026-11-19-claude-sonnet-p10-s4.md)): 22 tombol aksi memakai `ui-btn ui-btn--primary`/`--secondary`; id, teks, dan handler tetap. `.btn` dipertahankan karena `admin-server.mjs` menyuntik tautan "Beranda MSA". Tombol abu-abu dialog perangkat diperbaiki setelah tangkapan ulang. Commit `908e885`. Celah: tombol "Salin kode" belum tertangkap layar.
- H3 ([laporan](2026-11-19-claude-haiku-p10-h3-regresi.md), 20 November): 6/7 PASS. Yang gagal hanya `stage3 --assignments` dengan `ABC_MSA_AUTHZ=1 ABC_MSA_AUTHZ_M3=1`: tujuh tes `tests/msa-authz.test.mjs`, `root.collection(...).where is not a function` di `backend/msa-authz-store.mjs:26` (repositori mock tanpa `.where`). P10 tidak mengubah `backend/` maupun tes authz (`git diff --name-only dc7e1b0 HEAD`), jadi diserahkan ke Codex. `msa-portal-browser` lulus di percobaan pertama.
- H2 dibatalkan (lihat di atas); H4 dijalankan atas persetujuan pengguna 20 November.

## Definisi selesai overhaul
- S1–S3, H2 IMPLEMENTED atau tiap butir yang tidak dikerjakan punya alasan dan pemilik.
- H3: semua suite di daftar PASS, atau kegagalan dibuktikan di luar UI dan diserahkan.
- Sisa yang tercatat hanya milik Codex atau pengujian manual pengguna (di bawah).

## Di luar lingkup worker P10
Kebutuhan Codex (tidak didelegasikan dari rencana ini):
- Katalog penugasan untuk supervisor program (API menerima `programId`).
- `canChange` per kelompok di tab Mentor M3C.
- CSP `img-src data:` di halaman Mentor (kini dihindari dengan ikon CSS).
- ATT-2 "Belum diabsen".
- `local-msa-setup.mjs` menyajikan token/komponen agar `local-account-setup` bisa dirapikan (P4d halaman keenam; brief UI dibuat setelah itu).
- Root/probe Mentor `/` di `tests/emulator/local-demo.test.mjs` dan `mentor-attendance-ui.mjs` (404 sejak `1658bf7`).
- Pesan server yang merujuk admin lama (daftar dari H1 bagian a).
- Keputusan menyalakan `ABC_MSA_AUTHZ` dan `ABC_MSA_AUTHZ_M3` di luar pilot.
- Perbaiki repositori mock `tests/msa-authz.test.mjs` (tanpa `.where`) agar `stage3 --assignments` lulus dengan flag AUTHZ (temuan H3).
- Nama PIC dari API (`backend/msa-calendar.mjs:26`) agar label PIC tidak anonim.

Pengguna: uji perangkat fisik, Safari/iOS, dan pembaca layar.

## Kontrak yang berubah
Tidak ada. Hanya dokumen perencanaan.

## Kebutuhan integrasi
- Versi cache `sw.js`: tidak. Modul baru di `server.mjs`: tidak.
- Baris indeks `PROJECT_STATUS.md`: ditulis H4 setelah P10 selesai.

## Verifikasi aktual
Tidak ada tes dijalankan; sesi ini hanya membaca status dan memeriksa path yang dirujuk prompt (`ls`, `grep` daftar browser `tests/stage3.mjs`).

## Risiko dan pertanyaan terbuka
- Effort low untuk S2/S3 berisiko audit dangkal; mitigasi lewat tinjauan tangkapan.
- `tests/msa-portal-browser.mjs` lama (±11 menit) dan rentan bentrok port bila dua sesi menjalankan emulator bersamaan.
- Perubahan lokal tugas lain (`.agents/hooks/collab-guard.mjs`, `AGENTS.md`, `docs/ui-overhaul/prompts/00-aturan-worker.md`, `tests/collab-guard.test.mjs`) harus tetap tidak ter-stage oleh worker P10.

## Serah terima
- Penulis: Claude Opus, selesai. Eksekusi oleh sesi worker yang dibuka pengguna.
- Baseline: `dc7e1b0`. Path tugas ini: dua prompt P10 dan laporan ini.
- Perubahan lokal milik tugas lain dipertahankan: empat berkas di atas.

## Usulan commit
Summary: docs(ui): rencana dan prompt worker P10 penutupan overhaul
Description: Sisa overhaul (residu P7, layar P7b, tangkapan P8a, data terburuk P4d, inventaris admin lama) dipecah menjadi paket Sonnet S1–S3 dan Haiku H1–H5, effort low, berurutan satu penulis. Daftar kebutuhan Codex dan uji manual pengguna dicatat terpisah.
