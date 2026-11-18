# ABC Ministry Service App (MSA) — status revisi

## 16 November 2026 — 1C-M2 `msa-authz` dipasang di balik flag

**IMPLEMENTED / TESTED pada emulator `test-*`, flag default mati.** Codex menambah `backend/msa-authz-store.mjs` (snapshot transaksional tanpa cache) dan cabang `ABC_MSA_AUTHZ==='1'` pada `member` (`msa-core.mjs`) dan `access` (`msa-events.mjs`); kode lama utuh saat flag mati, kontrak HTTP/pesan/data tidak berubah. Diverifikasi orkestrator: `npm.cmd run check` 262 berkas, `npm.cmd test` 361/361, `test:stage8`/`stage9a`/`stage9b1`/`stage9b2` PASS dengan flag mati dan hidup. Belum: `platform()`/A1, koleksi M3 + R3, step-up, penjaga Superadmin. Laporan: [1C-M2](docs/status/2026-11-15-codex-1c-m2-pasang-authz.md). Brief mockup M1: `docs/msa-plan/mockup/M1-organisasi-akses-efektif.md`. Produksi: NO-GO.

## 15 November 2026 — H3 kamus Sheets dan template v2; ADR-001 disetujui

**IMPLEMENTED (H3, alat bantu di luar aplikasi) / PLANNED (ADR-001).** Codex menambah kamus `docs/msa-plan/schema-sheets-v1.md`, tiga template Google Sheets v2 kosong di Drive pengguna, `backend/msa-sheet-templates.mjs`, generator `generate-msa-templates.mjs` dan perluasan `xlsx.js` (banyak sheet, tipe, rumus, dropdown, freeze, cetak). Diverifikasi orkestrator: `npm.cmd run check` 257 berkas, `npm.cmd test` 327/327. Belum: peralihan data v1 → v2, uji cetak/Excel desktop. Laporan: [H3](docs/status/2026-11-15-codex-h3-template-sheets.md). ADR-001 model izin disetujui pengguna dan dikoreksi dari tinjauan adversarial 1B ([tinjauan](docs/reviews/2026-11-15-codex-1b-adr-001.md)); brief implementasi 1C: `docs/msa-plan/prompts/1C-codex-msa-authz.md`. Produksi: NO-GO.

## 14 November 2026 — Arah baru MSA dan grand plan Fase 0–6

**PLANNED / NOT IMPLEMENTED.** Brief terkonsolidasi pengguna didaftarkan sebagai [docs/msa-plan/BRIEF.md](docs/msa-plan/BRIEF.md). Roadmap lama (Stage 10–13 dan workstream AUTH-UX/SESSION/GOOGLE) di `MSA_PRODUCT_VISION.md` bagian 11, `MASTER_BRIEF.md`, README dan `MSA_ACCOUNT_ARCHITECTURE.md` diganti rujukan ke Fase 0–6. Audit baca-saja: [laporan audit](docs/status/2026-11-14-claude-audit-brief-msa.md); rencana, siklus paket dan antrean: [grand plan MSA](docs/status/2026-11-14-claude-grand-plan-msa.md). Tidak ada kode yang diubah; baseline `npm.cmd test` 323/323 dan `npm.cmd run check` 254 berkas pada `e939077` dengan perubahan P7 lokal. Audit akhir UI P7 berjalan terpisah. Produksi: NO-GO.

## 10 November 2026 — UI/UX Pil P0–P3 dan grand plan P3c–P7

**IMPLEMENTED (lapisan tampilan) untuk P0–P2b; P3 PARTIAL; P4–P7 PLANNED / NOT IMPLEMENTED.** Pil menjadi satu-satunya arah visual (C10 historis). P0: `BRIEF.md` diselaraskan. P1: komponen bersama `ui/msa-*` dan galeri mengikuti Pil. P2/P2b: halaman Mentor lepas dari `styles.css`; Beranda, Absensi dan Perangkat menjadi layar terpisah dengan kartu fokus dan cincin. P3: layar masuk, daftar dan pemulihan tanpa krem, galat/info berikon; sisa (nada umpan balik di `msa-portal.js`/`mentor-account.js`, alasan tombol nonaktif) masuk P3c. Rincian dan hasil tes per fase: [P0–P1](docs/status/2026-11-06-claude-p1-orkestrasi.md), [P2](docs/status/2026-11-08-claude-p2-orkestrasi.md), [P2b](docs/status/2026-11-08-claude-sonnet-p2b-layar-mentor.md), [P3](docs/status/2026-11-09-claude-p3-orkestrasi.md). Rencana lanjutan dan prompt worker: [grand plan](docs/status/2026-11-10-claude-grand-plan-ui.md); baseline S0: [laporan S0](docs/status/2026-11-10-claude-s0-baseline.md). Belum diuji: perangkat fisik, Safari/iOS, screen reader. Produksi: NO-GO.

## 5 November 2026 — Lock otomatis dan koordinasi sesi agent

**IMPLEMENTED / TESTED pada hook lokal dan fixture Windows.** Lock workspace per sesi, penolakan stale edit, lifecycle pelepasan setelah tool selesai, dan pemulihan operator bertoken ditambahkan. Skill koordinasi dibagi oleh Claude/Codex; state runtime diabaikan Git. Unit 249/249, native tambahan 3/3 dan pemeriksaan sintaks/import 249 berkas lulus. Aktivasi/trust pada dua sesi AI interaktif baru belum diuji; tinjau `/hooks` sebelum pemakaian. Batas dan bukti: [laporan workspace lock](docs/status/2026-11-05-codex-workspace-lock.md). Produksi aplikasi: NO-GO.

## 5 November 2026 — Kebijakan ignore dan aturan agent bersama

**IMPLEMENTED / TESTED untuk kebijakan Git dan regresi hook.** Sumber desain/lisensi tetap tracked; hasil alat lokal diabaikan melalui daftar pengecualian eksplisit. `AGENTS.md`, workflow Claude dan template serah terima diselaraskan untuk satu penulis aktif. Tes ignore/hook 6/6 dan pemeriksaan sintaks/import 247 berkas lulus; validator resmi skill belum berjalan karena PyYAML tidak tersedia. Bukti dan batas: [laporan kebijakan agent](docs/status/2026-11-05-codex-agent-ignore-policy.md). Tidak ada file lock otomatis; produksi tetap NO-GO.

## 5 November 2026 — Konsolidasi workspace Claude dan Codex

**IMPLEMENTED untuk integrasi non-destruktif; cleanup destruktif ditunda.** Workspace aktif tunggal `abc-ministry-service-app`; API XLSX pilot, absensi P1, fixture regresi dan pratinjau fiktif digabungkan tanpa mengubah branch/index atau sumber. Hook bersama di `.agents/hooks/`, `CLAUDE.md` mengimpor `AGENTS.md`. Cache v17. Verifikasi dan batas aktual: [laporan konsolidasi](docs/status/2026-11-05-codex-workspace-consolidation.md). Produksi: NO-GO.

## 5 November 2026 — UI-OVERHAUL U6a + U6b: beranda portal, pelayanan, kalender, modul pengelolaan

**IMPLEMENTED (lapisan tampilan saja).** U6a: beranda portal, pelayanan, kalender. U6b: modul pengelolaan (render saja) dan polish komponen bersama. Rincian dan hasil tes: `docs/status/2026-11-04-claude-u6a-beranda-pelayanan-kalender.md`, `docs/status/2026-11-04-claude-u6b-modul-pengelolaan.md`, `docs/status/2026-11-04-claude-polish-komponen-bersama.md`. `sw.js` cache naik ke `abc-school-v16`. `auth-pilot-browser` belum terbukti lulus; kegagalan lama di `development` tetap. Produksi: NO-GO.

## 4 November 2026 — UI-OVERHAUL U4 + U5: kerangka portal; beranda Mentor dan absensi

**IMPLEMENTED (lapisan tampilan saja); diuji pada emulator dan Chrome.** U4: sidebar/nav bawah + FAB, menu akun, banner pilot. U5: beranda Mentor (sapaan, strip hari pelayanan, kartu pelayanan + Mulai absensi, chip perangkat, kartu cadangan) dan absensi (x/y hadir, pencarian, tab segmen, baris siswa ≥64 dengan centang 48, CTA lengket, banner offline). Rincian, kontrak yang berubah dan hasil tes: `docs/status/2026-11-03-claude-u4-kerangka-portal.md` dan `docs/status/2026-11-04-claude-u5-beranda-absensi.md`. `sw.js` cache naik ke `abc-school-v15`. Kegagalan lama di `development` (bukan dari U4/U5): 7 tes `msa-stage9b2.test.mjs`, `device-management-ui`, `msa-stage9b2-ui`. Produksi: NO-GO.

## 3 November 2026 — UI-OVERHAUL U3: layar Welcome, Masuk, Masuk Mentor, Daftar, permintaan pemulihan

**IMPLEMENTED (lapisan tampilan saja); diuji pada pilot emulator dan Chrome.** Layar memakai komponen `ui-*` (U2) lewat `ui/msa-auth.css` (baru): ponsel = foto slot Visual Studio full-bleed di atas dan sheet putih radius-xl; desktop = foto latar penuh dan kartu ±760px (form kiri, panel Petunjuk Mentor kanan). Logika autentikasi, endpoint, rute hash, id dan name tidak diubah. Penggantian string server (`<body class="mentor-account">`, `id="account-login" class="panel"`, `<!--MENTOR_SESSION_OPTION-->`, `</form>` pertama) tetap cocok. Slot foto `welcome` tetap satu elemen: pada layar masuk, `#portal-welcome` dirender (tinggi 0) hanya untuk fotonya, sebab slot ganda membuat `msa-visual.test.mjs` gagal.

**Hook/teks yang berubah:** tidak ada hook dipindah. Kelas lama `.secondary` pada `#portal-show` dan `.btn` pada `#account-show-password` diganti `ui-btn`; kelas `primary` pada tombol Masuk Mentor dipertahankan. Teks: tautan Welcome `Buat Akun Mentor` -> `Daftar sebagai Volunteer`; tombol sandi Mentor `Tampilkan kata sandi` -> `Tampilkan` (aria-label tetap lengkap; `mentor-account.js`). Kelas CSS lama khusus layar auth dihapus dari `msa-visual.css`, `msa-shell.css`, `mentor-account.css`, `msa-intake.css`; aturan generik portal diberi `:not(.ui-btn)`/`:not(.ui-input)`. `ui/msa-components.css`: reduced-motion kini `transition-duration:0s` (diminta `msa-portal-browser.mjs:165`).

**Verifikasi aktual:** `npm.cmd run check` 239 berkas; `npm.cmd test` 224/224. `node tests/stage3.mjs --a2-2`, `--a2-3`, `--a2-4b`, `--visual` lulus. `node --test tests/msa-portal-focus-browser.mjs` dan `tests/msa-portal-browser.mjs` lulus (tangkapan 360/390/768/1365 di `.emulator-data/`). `tests/auth-pilot-browser.mjs`: seluruh alur UI lulus ("PASS pilot browser"), tetapi blok `finally` gagal karena `Stop MSA.cmd` keluar kode 1 (tes baris 83); belum dibandingkan dengan `ui/overhaul` bersih.

**Belum diuji / batas:** perangkat fisik, screen reader, browser selain Chrome. Halaman pemulihan: hanya bagian permintaan yang dirombak (ruang peninjau masih gaya lama, tanpa foto/sheet). Foto memakai placeholder `msa-visual-default.jpg`.
## Arsip

Entri sebelum 3 November 2026 (AUTH-SESSION 1A dan sebelumnya) dipindahkan utuh ke [docs/status/archive/PROJECT_STATUS_RIWAYAT.md](docs/status/archive/PROJECT_STATUS_RIWAYAT.md). Baca hanya bila perlu bukti historis.
