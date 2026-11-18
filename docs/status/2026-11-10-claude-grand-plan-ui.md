# Grand plan UI/UX MSA: orkestrasi multi-agen P3c–P7

Agen: Claude (orkestrator) · Branch: development · Basis: 9b1468a (sama dengan `origin/development`) · Tanggal: 2026-11-10
Status: PLANNED / NOT IMPLEMENTED (rencana dan prompt saja, tanpa perubahan kode) · Produksi: NO-GO
Rencana ini bukan izin implementasi atau delegasi. Tiap stage dimulai atas persetujuan pengguna.

## 1. Posisi sekarang

| Fase | Status | Bukti |
|---|---|---|
| P0 acuan Pil | selesai, di-commit | `0269a4d` |
| P1 komponen bersama + galeri | selesai, di-commit | `10c880e`, `1686188` |
| P2 + P2b jalur Mentor (D1/D2 terpisah, kartu fokus, cincin) | selesai, di-commit | `7610b50` |
| P3 masuk, daftar, pemulihan | sebagian: F1–F3, F5–F7 selesai | `2d9eea8`, `9b1468a` |
| P4 Portal Admin, P5 migrasi Admin B/C/E, P6 dasbor | belum dimulai | — |

Yang masih menggantung (diperiksa 10 November):
- `account-recovery.js` **belum di-commit**, padahal isinya bagian P3 (`data-tone`, ikon status antrean, `aria-busy`). CSS di `2d9eea8` bergantung padanya. Perubahan lokal lain (`coord.mjs`, `AGENTS.md`, skill, `collab-hooks.test.mjs`, laporan Codex) adalah pemulihan operator Codex, juga belum di-commit.
- Sisa P3: `msa-portal.js` dan `mentor-account.js` menulis info dan galat tanpa `tone`, sehingga info bergaya galat; alasan tombol nonaktif belum ditulis; Pemulihan dan ruang peninjau belum ditinjau visual oleh orkestrator.
- `PROJECT_STATUS.md` berhenti di 5 November; P0–P3 belum tercatat.
- Delapan worktree agen lama masih ada di `abc-msa-wt/` dan `.claude/worktrees/`.
- Sisa warna hard-coded (jumlah hex): `visual-studio.css` 48, `msa-visual.css` 31, `msa-shell.css` 23 (termasuk satu krem), `msa-intake.css` 19, `mentor-account.css` 14.
- `styles.css` kini hanya dipakai `admin.html`; `local-account-setup.html` hanya memuat `msa-shell.css`.

## 2. Pembagian peran

| Peran | Agen | Dipakai untuk | Batas yang sudah terbukti |
|---|---|---|---|
| Orkestrator | Claude Opus/Fable | Rencana, brief, potongan mockup, tinjauan visual tangkapan, putaran perbaikan, `git apply` ke workspace utama, suite penuh, laporan status | Tidak mengerjakan stage besar sendiri; perbaikan kecil pasca-tinjauan boleh |
| Worker UI utama | Claude Sonnet 5.5, effort medium | Markup, CSS, kode render di JS; stage yang butuh browser dan tes | Jangan pakai `isolation: worktree` Agent tool (basis salah `c42ef29`); worker tidak bisa menulis laporan ke workspace utama |
| Worker logika dan peninjau | Codex 6.1 Sol Medium | `backend/`, `*-server.mjs`, tes, cutover, rancangan API, tinjauan read-only | Kuota 5 jam; `delegate.mjs` default 180 detik terlalu pendek, beri `--timeout` ≥ 600 |
| Worker mekanis | Antigravity (`agy`) | Sapuan CSS tanpa keputusan desain, tanpa tes | Headless: tanpa shell, tanpa baca di luar worktree; pernah mengubah assertion tes dan menambah ±1.400 baris; kuota mingguan (habis 8 November) |

Aturan tetap: satu penulis aktif pada satu waktu; worker di worktree `../abc-msa-wt/<id>` lewat `.agents/bin/delegate.mjs`; stage berjalan berurutan, bukan paralel, kecuali stage read-only (P5-0, P6a, P7a) yang boleh berjalan saat worker lain menulis di worktree terpisah.

## 3. Gerbang tiap stage (dijalankan orkestrator)

1. **Siap:** baca ulang `git status`/diff; jalankan suite baseline stage di commit dasar dan simpan hasilnya; sediakan potongan mockup; periksa data yang benar-benar tersedia untuk tiap elemen mockup.
2. **Delegasi:** `00-aturan-worker.md` + prompt stage; lingkup berkas dikunci lewat `--scope`.
3. **Tinjau:** diff di luar lingkup → tolak seluruhnya. Lihat sendiri tangkapan 360/390/768/1365 (worker kerap melewatkan sisa gaya lama dan bug ukuran).
4. **Perbaiki:** maksimal dua putaran perbaikan ke worker yang sama; setelah itu orkestrator memutuskan memperbaiki sendiri atau membatalkan stage.
5. **Integrasi lokal:** `git apply` ke workspace utama tanpa commit; `check`, `npm.cmd test`, suite stage; bandingkan dengan baseline.
6. **Laporan:** `docs/status/<tanggal>-claude-<stage>-orkestrasi.md` dengan kontrak berubah, kebutuhan integrasi, serah terima, usulan commit. Commit hanya atas izin pengguna.

Stage dianggap gagal bila: assertion dilemahkan, hook hilang tanpa catatan, ada data karangan, atau suite yang lulus di baseline menjadi gagal.

## 4. Urutan stage

| Stage | Tujuan satu kalimat | Worker | Prasyarat | Risiko | Prompt |
|---|---|---|---|---|---|
| **S0 Rapikan** | Baseline bersih sebelum pekerjaan baru | Orkestrator + pengguna | — | rendah | (tanpa prompt, lihat bagian 5) |
| **P3c** | Info dan galat dibedakan; alasan nonaktif tertulis | Sonnet | S0 | rendah | [P3c](../ui-overhaul/prompts/P3c-sisa-masuk.md) |
| **P4a** | CSS lama memakai token, krem hilang | Antigravity (cadangan: Sonnet) | S0 | rendah | [P4a](../ui-overhaul/prompts/P4a-sapu-token.md) |
| **P4b** | Kerangka nav Pil dan Beranda Admin (D5, D10) | Sonnet | P4a | sedang | [P4b](../ui-overhaul/prompts/P4b-portal-beranda.md) |
| **P4c** | Pelayanan dan Kalender (D8, D8b, D8c) | Sonnet | P4b | sedang | [P4c](../ui-overhaul/prompts/P4c-pelayanan-kalender.md) |
| **P4d** | Halaman pengelolaan memakai komponen Pil | Sonnet | P4b | sedang | [P4d](../ui-overhaul/prompts/P4d-halaman-pengelolaan.md) |
| **P5-0** | Fakta untuk Fase D dan kontrak beku B/C | Codex (read) | boleh sejak S0 | rendah | [P5-0](../ui-overhaul/prompts/P5-0-investigasi-admin-legacy.md) |
| **P5-B** | Perangkat & kode di `msa-devices.html` | Sonnet lalu Codex | P5-0, P4b | sedang | [P5-B](../ui-overhaul/prompts/P5-B-perangkat-kode.md) |
| **P5-C** | Akun dan kalender Admin lama di portal | Sonnet lalu Codex | P5-B, P4c | sedang | [P5-C](../ui-overhaul/prompts/P5-C-akun-kalender.md) |
| **P5-E** | Portal menjadi satu-satunya antarmuka Admin; legacy dihapus | Codex | P5-C, keputusan Fase D | tinggi | [P5-E](../ui-overhaul/prompts/P5-E-cutover.md) |
| **P6** | Dasbor dari data server (D3, D4, D11) | Codex lalu Sonnet | keputusan pengguna atas P6a | tinggi (privasi siswa) | [P6](../ui-overhaul/prompts/P6-dasbor.md) |
| **P7** | Audit akhir, perbaikan, pensiun prototipe | Codex (read) lalu Sonnet | P4 selesai | rendah | [P7](../ui-overhaul/prompts/P7-audit-akhir.md) |

Aturan bersama semua worker: [00-aturan-worker.md](../ui-overhaul/prompts/00-aturan-worker.md).

Jalur tercepat menuju hasil yang terlihat pengguna: S0 → P3c → P4a → P4b → P4c → P4d → P7. P5 dan P6 berjalan sesudahnya dan bergantung pada keputusan di bagian 6.

## 5. S0 Rapikan (tanpa worker)

1. Pengguna memutuskan commit untuk dua kelompok perubahan lokal: (a) `account-recovery.js` sebagai lanjutan P3; (b) pemulihan operator Codex. Dua commit terpisah.
2. Integrator menambah entri `PROJECT_STATUS.md` untuk P0–P3 (aditif).
3. Pengguna menyetujui penghapusan worktree agen lama (`agent/codex-p0-*`, `codex-p1-*`, `agy-p2-*`, `claude-p3-masuk`); tidak dihapus tanpa izin.
4. Orkestrator menjalankan baseline penuh di `9b1468a` dan mencatat kegagalan yang sudah ada (`stage9b2`, `device-management-ui`, `auth-pilot-browser` 300 detik).
5. Orkestrator mengekstrak potongan mockup D5, D8, D8b, D8c, D10 untuk P4.

## 6. Keputusan yang dibutuhkan dari pengguna

1. Setujui urutan di bagian 4 dan mulai dari S0?
2. `msa-portal.js` dan `mentor-account.js` (berkas campuran) di P3c: dikerjakan Sonnet sebatas render, atau Codex? Usulan: Sonnet.
3. P4a memakai Antigravity (kuota mingguannya perlu dicek) atau langsung Sonnet?
4. Fase D (enam tab dasbor data lama): diputuskan setelah laporan P5-0.
5. P6: izinkan Codex menulis rancangan endpoint agregat (P6a, dokumen saja)?
6. Nasib `ui-absen.html`, `ui-review.html`, dan `index.html` prototipe setelah P4.

## Kontrak yang berubah
Tidak ada. Hanya dokumen baru.

## Kebutuhan integrasi
- `server.mjs`, `backend/`: tidak.
- Baris `PROJECT_STATUS.md` yang disarankan: "10 November 2026 — Grand plan UI/UX P3c–P7 dengan pembagian worker Sonnet/Codex/Antigravity. PLANNED. [laporan](docs/status/2026-11-10-claude-grand-plan-ui.md)."

## Verifikasi aktual
- Dibaca: `git log` (25 commit), `git status`, `git diff --stat` dan diff `account-recovery.js`, `BRIEF.md`, `PLAN-migrasi-admin.md`, `PROJECT_STATUS.md`, rencana 6 November, laporan orkestrasi P2/P2b/P3, laporan kegagalan kolaborasi, laporan pemulihan Codex.
- Dipetakan dengan grep: CSS per halaman, jumlah hex per berkas CSS, flag `tests/stage3.mjs`, titik `admin.html` di `admin-server.mjs`, nav di `msa-session.js`.
- `origin/development` dibandingkan lewat `git status -sb` tanpa fetch baru; tidak ada commit lokal yang belum di-push menurut ref lokal.
- Tidak menjalankan tes dan tidak membuka browser: tidak ada perubahan kode.
- Belum diperiksa: isi mockup D5/D8/D10, markup halaman P4 baris per baris, apakah endpoint yang ada cukup untuk "pelayanan terdekat" di Beranda Admin (prompt P4b mewajibkan worker memeriksanya), sisa kuota Codex dan Antigravity.

## Risiko dan pertanyaan terbuka
- Prompt P4–P5 menyebut hook dan suite dari laporan lama; worker wajib memetakan ulang sebelum menyunting.
- P5-B/C membuat halaman yang belum disajikan server sampai langkah Codex selesai, jadi tinjauan visual langkah pertama memakai harness statis.
- Kuota worker dapat memutus stage di tengah; hasil parsial tidak diintegrasikan.

## Serah terima
Penulis: Claude, selesai. Baseline 9b1468a. Berkas baru: laporan ini dan `docs/ui-overhaul/prompts/` (12 berkas). Perubahan lokal pihak lain tidak disentuh. Tidak ada commit, push, delegasi, atau deploy.

## Usulan commit
Summary: `docs(ui): grand plan P3c–P7 dan prompt worker per stage`
Description: Rencana orkestrasi multi-agen untuk sisa UI/UX overhaul (Sonnet, Codex, Antigravity sebagai worker), gerbang tinjauan per stage, dan dua belas berkas prompt dengan tujuan serta kriteria selesai.
