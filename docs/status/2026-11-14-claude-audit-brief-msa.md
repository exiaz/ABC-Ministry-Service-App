# Audit awal baca-saja terhadap brief MSA terkonsolidasi (Claude)

Agen: Claude (orkestrator) · Branch: development · Baseline: e939077 · Tanggal: 2026-11-14
Sumber permintaan: brief "ABC Ministry Service App (MSA) — Consolidated Master Brief" (berkas di luar repositori: `Downloads/Reference/MSA 1.md`).
Status: **audit selesai; tidak ada berkas sumber yang diubah.** Satu-satunya berkas baru adalah laporan ini. Produksi: NO-GO.

Laporan ini memisahkan tiga hal: **fakta terverifikasi** (dibaca dari kode/Git pada sesi ini), **klaim laporan lama** (dikutip, tidak diuji ulang) dan **usulan** (belum disetujui, bukan izin implementasi).

## 1. Ringkasan eksekutif

- Repositori adalah aplikasi absensi anak (Goes to School) yang sedang tumbuh menjadi portal MSA. Seluruhnya berjalan **lokal pada Firebase Emulator dengan data fiktif**; tidak ada deployment, `firestore.rules` menolak semua akses klien.
- Dari 12 area fitur di brief, yang sudah punya kode hanyalah: absensi anak, akun/sesi, fondasi organisasi-program-keanggotaan (Stage 8), event pelayanan dan kalender (Stage 9), dasbor kehadiran, serta Visual Studio (sebagian kecil dari Appearance Editor). **Inventaris, donasi/FEFO, keuangan, direktori mitra, direktori relawan, undangan/RSVP, absensi kantor staf, Role Editor dan Assignment Manager belum ada sama sekali.**
- Otorisasi sudah ditegakkan di server dan diperiksa ulang per permintaan (pola yang baik untuk brief), tetapi tersebar di **empat model izin terpisah yang ditanam di kode**. Ini hambatan utama untuk Role Editor: peran belum berupa data.
- Pekerjaan UI overhaul fase P7 **sedang dijeda dengan lima berkas belum di-commit dan satu tes (`--visual`) gagal**. Ini harus selesai sebelum pekerjaan baru menyentuh berkas tampilan.
- Brief bertentangan dengan aturan repositori di tiga tempat (lihat bagian 8). Ketiganya butuh keputusan pengguna sebelum fase 1.

## 2. Arsitektur saat ini (terverifikasi)

| Lapisan | Fakta |
|---|---|
| Frontend | HTML/CSS/ES modules vanilla, tanpa framework, bundler atau build step. Halaman aktif `msa-*.html/js`; gaya `msa-shell.css`, `msa-visual.css`, `ui/msa-{tokens,components,admin,auth}.css` |
| Server | Node.js: `server.mjs`, `admin-server.mjs`, `mentor-server.mjs`, `local-*.mjs`; 45 modul di `backend/` |
| Data | Firestore + Auth Emulator (`firebase.json`, loopback). Namespace `test-*`. Satu dependensi runtime: `firebase-admin` |
| Sesi portal | Cookie HttpOnly SameSite=Strict, sesi di memori proses, 30 menit (`backend/msa-portal-session.mjs`) |
| Pengaktifan fitur | 15 flag lingkungan `ABC_MSA_*` (A1, A2_2…A2_4C, SESSION_1A, STAGE8, STAGE9A/9B1/9B2, VISUAL_V1A, XLSX, UI_GALLERY, USERNAME_PILOT), mati secara default |
| Tes | `npm test` 323 tes unit; tes emulator dan browser dijalankan terpisah lewat `tests/stage3.mjs` dan `tests/*-browser.mjs` |
| Ukuran | 476 berkas terlacak; ±110 berkas di root |

### Model izin yang ada (empat, terpisah)

| # | Model | Lokasi | Isi |
|---|---|---|---|
| 1 | Admin legacy | `backend/admin-accounts.mjs` | Peran `superadmin`/`pic`; tindakan PIC `pairing:read/issue/revoke`; Superadmin `accounts:manage`; cakupan sekolah-kelompok-sesi |
| 2 | Akun personal A1 | `backend/msa-accounts.mjs`, kontrak di `MSA_ACCOUNT_ARCHITECTURE.md` §AUTH A1 | Peran `superadmin`/`admin`/`pic`/`volunteer`; grant `(role, scope)` dengan organisasi wajib dan program/event opsional; status `active/revoked`; beberapa peran per UID; penjaga Superadmin terakhir |
| 3 | Keanggotaan organisasi Stage 8 | `backend/msa-core.mjs` | Peran `owner`/`manager`/`viewer` dengan daftar izin beku `coreRoles`; grant platform `organizations:manage` |
| 4 | Grant event Stage 9 | `backend/msa-events.mjs`, `msa-calendar.mjs` | Daftar izin per (organisasi, UID): `events:read/create/edit/pic`, `events:calendar:read/publish/cancel`; diberikan lewat setup terminal tepercaya, tanpa rute HTTP |

Yang sudah sesuai dengan brief: penegakan di server; pemeriksaan ulang dalam transaksi; revisi akun mengikat grant sehingga sesi lama ditolak setelah perubahan; audit dan receipt idempoten; pemisahan organisasi (keanggotaan eksplisit per organisasi); daftar modul portal dihitung server dari izin nyata (`describe()` di `msa-portal-session.mjs`), bukan dari klaim browser.

Yang belum: peran sebagai data yang dapat diedit; ID peran tetap terpisah dari label; masa berlaku grant (tidak ditemukan pada berkas yang dibaca); cakupan kelompok/gudang/sumber daya di model MSA; penugasan PIC/mentor oleh supervisor lewat UI; pratinjau izin efektif. `describe()` juga mengirim `role` (`superadmin`/`pic`/`volunteer`) ke klien, yang perlu ditinjau terhadap syarat "peran teknis tersembunyi".

## 3. Inventaris fitur terhadap brief

Status: **ADA** (kode + tes), **SEBAGIAN**, **TIDAK ADA**.

| Bagian brief | Status | Catatan |
|---|---|---|
| §2 Organisasi/workspace | SEBAGIAN | Organisasi, program, keanggotaan ada (Stage 8, fiktif). Pemilih organisasi lintas dasbor, branding per organisasi, pelaporan gabungan: tidak ada |
| §3 Peran dan izin | SEBAGIAN | Empat model di atas. Role Editor, Assignment Manager, grant berjangka: tidak ada |
| §4 Manajemen pelayanan | SEBAGIAN | Event: nama, waktu/zona, tempat (label), PIC internal, program, draf/terbit/batal, seri ≤12, kalender, ekspor ICS. Mitra, kontak, tema, cerita boneka, rundown, kebutuhan inventaris, jumlah peserta, evaluasi: tidak ada |
| §4 Direktori mitra, katalog cerita, impor Sheets | TIDAK ADA | Hanya impor/ekspor XLSX siswa (pilot) |
| §5 Relawan dan komunikasi | TIDAK ADA | Yang ada: pendaftaran pending + tinjauan identitas + tautan Mentor (A2.2), bukan direktori atau undangan |
| §6 Absensi anak | ADA | Sekolah/kelompok/mentor, revisi, cadangan sementara, dasbor kehadiran. Foto profil anak: tidak ada |
| §6 Absensi relawan, absensi kantor staf | TIDAK ADA | |
| §7–8 Inventaris, pinjaman, transfer, donasi, FEFO | TIDAK ADA | |
| §9 Nota, kas kecil, riwayat pembelian | TIDAK ADA | |
| §10 Dasbor per peran | SEBAGIAN | Beranda portal berbasis izin, beranda Mentor, dasbor kehadiran. Tidak ada dasbor PIC/staf/inventaris/keuangan/pemimpin |
| §11A Role Editor, pratinjau akses | TIDAK ADA | `msa-users.html` mengelola peran A1 tetap untuk akun uji, bukan penyunting peran |
| §11B Tampilan dan branding | SEBAGIAN | Visual Studio: gambar/teks slot layar masuk, draf/terbit, revisi, khusus Superadmin. Tema, warna, font, logo, visibilitas widget: tidak ada |
| §11C Template terkonfigurasi | TIDAK ADA | |
| §12 3D | TIDAK ADA | Riset opsional, sesuai brief |

Usang/legacy yang masih ada: `admin.html`, `styles.css`, `secure-admin.js`, `secure-mentor.js`, modul `admin-*.js`, `data.js` (demo), `local-demo.mjs`. Sisa cutover Admin lama (P5-E) ditunda menunggu keputusan pengguna.

## 4. Peta konflik pengembangan aktif

| Area | Keadaan | Dampak bagi pekerjaan baru |
|---|---|---|
| P7 audit akhir UI (dijeda) | Belum di-commit: `identity-review.html`, `msa-dashboard.js`, `msa-session.js`, `msa-shell.css`, `tests/msa-portal-browser.mjs`. `node tests/stage3.mjs --visual` gagal dua kali di `tests/emulator/msa-visual.test.mjs:111`; penyebab belum diketahui (klaim laporan `2026-11-14-claude-p7-jeda-serah-terima.md`, tidak diuji ulang) | Jangan menyentuh lima berkas ini atau menambah halaman portal sebelum P7 hijau dan ter-commit |
| Berkas milik UI overhaul | `ui/`, `msa-*.css`, markup `msa-*.html`, `docs/ui-overhaul/` | Modul baru memakai komponen `ui-*` dan token Pil yang ada; tidak membuat sistem gaya kedua |
| Navigasi inti | `msa-session.js` (kerangka navigasi), `msa-portal.js`, daftar modul di `msa-portal-session.mjs`, daftar berkas di `server.mjs` | Setiap modul baru menambah entri di sini: titik tabrakan bersama, satu penulis, integrator yang menerapkan |
| Backend/auth | Default milik Codex menurut `AGENTS.md` | Claude merancang dan meninjau; implementasi model peran diserahkan lewat pengguna |
| Koordinasi | `coord.mjs status`: hanya sesi ini yang aktif saat audit | Tidak ada penulis lain |

## 5. Dependensi antarmodul (usulan urutan)

1. **Model peran/izin terpadu** mendahului semua modul baru. Inventaris, keuangan, undangan dan Assignment Manager semuanya butuh izin bercakupan; membangunnya di atas empat model sekarang berarti model kelima.
2. **Organisasi/keanggotaan** (sudah ada) adalah induk semua entitas baru.
3. **Direktori mitra dan relawan** mendahului undangan/RSVP dan field mitra pada event.
4. **Lokasi dan registri aset** mendahului pinjaman, transfer, stok per batch dan FEFO.
5. **Event pelayanan** adalah titik kait untuk pemakaian inventaris, pengeluaran dan penugasan relawan; ID event sudah stabil.
6. **Nota** mendahului kas kecil (kas kecil merujuk nota).
7. **Role Editor UI** bergantung pada butir 1; **Assignment Manager** bergantung pada butir 1 dan pada event/kelompok.
8. Semua yang memakai data nyata (foto anak, lokasi staf, dokumen keuangan, kontak relawan) terhalang gate Production Readiness dan keputusan pemilik data yang tercatat di `MSA_PRODUCT_VISION.md` §12.

## 6. Register utang teknis

| # | Temuan (terverifikasi kecuali disebut) | Tingkat | Usulan |
|---|---|---|---|
| T1 | Empat model izin terpisah, peran ditanam di kode | Tinggi | ADR model terpadu sebelum modul baru |
| T2 | `PROJECT_STATUS.md` terakhir 10 November dan masih menyebut P4–P7 PLANNED, padahal commit P4–P6 sudah ada | Sedang | Pembaruan aditif oleh integrator |
| T3 | Root datar ±110 berkas, legacy bercampur dengan `msa-*` | Sedang | Tunda sampai cutover P5-E; pemindahan berkas mengubah URL dan daftar di `server.mjs` |
| T4 | `charts.js` 59 KB identik empat kali (SHA-1 sama): `ui/absen-charts.js`, `ui/pil-charts.js`, `ui/review-charts.js`, `.taste/app-kit/charts.js` | Rendah | Bergantung pada keputusan pengguna soal halaman pratinjau `ui-absen.html`/`ui-review.html`/`ui/pil*` (masih terbuka dari P7) |
| T5 | Tes browser/emulator tidak ikut `npm test`; `--visual` kini merah | Sedang | Selesaikan P7; dokumentasikan satu perintah baseline lengkap |
| T6 | 15 flag lingkungan, pemeriksaan tersebar per modul | Rendah | Biarkan; jangan menambah pola baru untuk modul berikutnya tanpa rancangan |
| T7 | Kueri dibatasi 200 baris dengan galat eksplisit, tanpa paginasi | Rendah sekarang, tinggi untuk inventaris | Rancang paginasi di modul berdata banyak |
| T8 | Sesi portal di memori proses | Rendah (lokal) | Masuk gate Production Readiness |
| T9 | `AGENTS.md` masih menyebut `sw.js`; berkasnya sudah tidak ada (hanya muncul di tes 404) | Rendah | Perbaiki saat `AGENTS.md` disunting berikutnya |
| T10 | Dokumen besar tumpang tindih: `README.md` 146 KB, `MSA_ACCOUNT_ARCHITECTURE.md` 117 KB, `MASTER_BRIEF.md` 59 KB | Sedang | Jangan tambah dokumen induk baru; brief baru cukup satu berkas rujukan |
| T11 | `package.json` bernama `abc-goes-to-school-prototype`; `SKILL.md` dan `eval.md` terlacak di root (isi tidak dibaca) | Rendah | Periksa saat pembersihan |
| T12 | `development` 3 commit di depan `origin`; `main` masih di prototipe awal | Info | Push/merge hanya atas izin pengguna |

## 7. Kandidat pembersihan Git (TIDAK ADA yang dihapus)

- **24 branch `agent/*` beserta worktree di `../abc-msa-wt/`**: semuanya sudah termuat di `development` (`git branch --merged`). Kandidat hapus worktree lalu branch.
- **Sudah termuat, tanpa worktree:** `claude/u6a-portal-pelayanan-kalender`, `codex/msa-xlsx-import-export`.
- **Belum termuat, perlu ditinjau isinya dulu:** `chore/pre-commit-hook`, `claude/absensi-p1`, `claude/codex-legacy-optimization-15a997` (punya worktree di `.claude/worktrees/`), `claude/collab-workflow`, `claude/legacy-cleanup`, `claude/u6b-modul-admin`, `codex/git-workflow-permissions`, `codex/legacy-migration` (1 commit belum di-push), `codex/regression-stabilization`, `codex/setup`. `AGENTS.md` menyebut branch historis dipertahankan.
- **Remote saja, sudah termuat:** `origin/claude/collab-*`, `origin/claude/setup`, `origin/claude/u5-mentor-attendance`, `origin/claude/ui-overhaul-inventory-9d07d6`, `origin/claude/msa-collaboration-workflow-6a6d1e`, `origin/ui/overhaul`, `origin/wip/msa-session1a-20261102`. Belum diperiksa: `origin/ccr-32dcad08-gdzv0f`.
- **Worktree terkunci milik alat lain:** `orca/workspaces/.orca-preparing/…` pada `c42ef29`. Jangan disentuh.
- Dilindungi: `main`, `development`.

## 8. Pertentangan brief dengan aturan repositori (butuh keputusan pengguna)

1. **Paralelisme.** Brief meminta delapan worker (A–H). `AGENTS.md` mengizinkan satu penulis aktif di workspace bersama; kerja paralel butuh pengaturan terpisah. Yang realistis dan sudah terbukti di P0–P6: satu worker penulis per tahap di worktree terisolasi, orkestrator merencanakan, meninjau dan mengintegrasikan. Riset dan rancangan (worker H, sebagian F/G) bisa berjalan baca-saja.
2. **Urutan roadmap.** `MSA_PRODUCT_VISION.md` §11 menetapkan Stage 10 Rundown/BibleMax → 11 Sheets → 12 Relawan → 13 Program khusus, didahului AUTH-UX/SESSION/GOOGLE. Brief baru menetapkan Fase 1 peran → 2 pelayanan/relawan → 3 inventaris → 4 administrasi → 5 konfigurasi dan tidak menyebut Rundown Builder sebagai modul. Mana yang berlaku?
3. **Kedudukan dokumen.** Brief menyatakan menggantikan prompt roadmap lama; `AGENTS.md` menetapkan `MASTER_BRIEF.md` sebagai acuan kebutuhan dan visi sebagai rencana. Brief belum ada di repositori. Mendaftarkannya adalah tugas integrator yang butuh izin.
4. **Batas lingkungan.** Brief membahas data nyata (foto anak, lokasi staf, keuangan). Repositori khusus emulator dan data fiktif. Fase 1–5 bisa dibangun fiktif; pemakaian operasional tetap menunggu gate tersendiri.

## 9. Delapan skenario penerimaan terhadap kode sekarang

| Skenario | Hasil terhadap kode saat ini |
|---|---|
| 1 Staf multi-peran tanpa ubah kode | Tidak terpenuhi. Banyak grant per UID ada (A1), tetapi tidak ada izin inventaris dan peran tidak dapat dikonfigurasi |
| 2 Supervisor menugaskan mentor | Tidak terpenuhi. Mentor tetap dikelola admin; tidak ada peran supervisor atau Assignment Manager |
| 3 PIC sementara satu event | Sebagian. PIC per event ada dan butuh grant `events:pic`; tidak ada kedaluwarsa, dan grant berlaku per organisasi, bukan per event |
| 4 Pencabutan izin | Sebagian besar terpenuhi pada pola yang ada: pemeriksaan per permintaan dan revisi akun menolak sesi lama tanpa deploy. Perlu dipertahankan di model baru |
| 5 Pemisahan organisasi | Terpenuhi untuk Stage 8/9 (keanggotaan eksplisit per organisasi, diuji di `msa-stage8.test.mjs` menurut laporan lama). Keuangan belum ada |
| 6 Transfer inventaris | Tidak terpenuhi (modul tidak ada) |
| 7 FEFO | Tidak terpenuhi (modul tidak ada) |
| 8 Eskalasi hak oleh supervisor | Sebagian. Tidak ada rute HTTP untuk memberi grant event; A1 menolak promosi diri dan hanya Superadmin yang mengubah peran. Pencatatan penolakan belum diperiksa |

## 10. Arah model peran (USULAN, belum disetujui)

Satu model aditif yang menggantikan keempatnya secara bertahap, tanpa pewarisan ala Discord:

- **Katalog izin** tetap ditanam di kode (konstanta). Role Editor hanya menyalakan/mematikan izin yang ada.
- **Peran** sebagai data: ID tetap, label dapat diubah, daftar izin, status aktif/arsip, revisi. Empat set peran sekarang menjadi peran sistem bawaan.
- **Pemberian peran**: (UID, ID peran, cakupan, mulai/berakhir, status, revisi). Izin efektif = gabungan pemberian aktif yang cakupannya mencakup sumber daya; tolak secara default; tanpa prioritas numerik.
- **Penugasan tanggung jawab** (PIC event, mentor kelompok, pemeriksa gudang) terpisah dari peran: tiap jenis penugasan membawa paket izin tetap yang terikat sumber dayanya. Supervisor hanya dapat membuat penugasan dari jenis yang diizinkan baginya, dalam cakupannya sendiri.
- Tetap dipakai dari kode sekarang: pemeriksaan ulang dalam transaksi, revisi untuk pencabutan, receipt idempoten, audit, penjaga Superadmin terakhir.

Rincian (skema, matriks izin, migrasi dari empat model, tes batas) belum ditulis; itu keluaran Fase 1.

## 11. Yang aman dikerjakan dan yang ditunda

**Aman sekarang (dokumen/riset, tanpa menyentuh sumber):**
1. ADR model peran/izin + matriks izin + model data (Claude).
2. Spesifikasi UX Role Editor dan Assignment Manager di atas komponen Pil yang ada (Claude).
3. Riset kelayakan: WhatsApp Business Platform, Gmail API, geofencing PWA, biaya Firebase (baca-saja).
4. Model data inventaris/FEFO dan keuangan sebagai usulan.

**Butuh koordinasi lebih dulu:**
- Menyelesaikan P7 (isolasi `--visual`, commit lima berkas).
- Implementasi model peran di `backend/` (Codex; setelah ADR disetujui dan, bila diminta, tinjauan adversarial).
- Halaman portal baru apa pun (menyentuh navigasi inti).

**Butuh izin eksplisit:**
- Penghapusan worktree/branch, push `development`, pendaftaran brief ke repositori dan perubahan `AGENTS.md`, dependensi baru, integrasi berbayar, pengiriman pesan nyata, data nyata.

## Verifikasi yang dijalankan pada sesi ini

- `npm.cmd run check`: 254 berkas JS/MJS lulus.
- `npm.cmd test`: **323/323 lulus** (136 dtk), pada workspace dengan lima berkas P7 yang belum di-commit.
- Tidak dijalankan: tes emulator, tes browser, `--visual` (status gagalnya berasal dari laporan jeda P7).
- Tidak dibaca penuh: `README.md`, `MASTER_BRIEF.md`, arsip status, `MSA_ACCOUNT_ARCHITECTURE.md` di luar §AUTH A1, isi branch yang belum termuat. Struktur Google Sheets historis tidak diperiksa.

## Kontrak yang berubah

Tidak ada.

## Kebutuhan integrasi

Tidak ada. `PROJECT_STATUS.md` tidak diperbarui (tugas integrator; lihat T2).

## Serah terima

Baseline `e939077`; perubahan lokal P7 dipertahankan tanpa disentuh; tidak ada proses latar belakang yang dijalankan selain tes unit yang sudah selesai. Tidak ada commit, push, merge atau deploy. Empat keputusan di bagian 8 dan urutan kerja berikutnya menunggu pengguna.
