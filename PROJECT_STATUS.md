# ABC Ministry Service App (MSA) — status revisi

## 29 Desember 2026 (3) — Fase 4E dan Fase 5 (5B-1, 5B-2, 5C, 5D)

**4E (dasbor per tanggung jawab), 5B-1 (kelola peran per akun, pembatasan R3, dan guard last-Superadmin lintas model), 5B-2 (simulasi visual akses read-only), 5C (editor tampilan berbasis token + WCAG AA), dan 5D (katalog templat terkonfigurasi per organisasi) (lokal `788f369`..`381dfde`, belum di-push sesudah `3f381a5`): IMPLEMENTED; verifikasi HP fisik / Safari / TalkBack / browser UI halaman baru: belum.** Semua fitur baru tetap di lingkup `test-*` dan di balik opt-in flag (`ABC_MSA_APPEARANCE`, `ABC_MSA_TEMPLATES`, serta flag M3/R10 yang ada; default off → 503).

- **4E (`788f369`):** `backend/msa-home-summary.mjs` dan `msa-portal.html`/`msa-portal.js` menambah status absensi kantor hari ini, tindak lanjut nota pribadi (`receipt-fix`), pinjaman pribadi terlambat (`my-loan-overdue`), mode kustodian murni berlingkup lokasi (`custody`, `stock-record`, `unit-incoming`, `loan-overdue`), dan kartu ringkasan bulanan Pemimpin (`#portal-leader`, hitungan saja, multi-badan hukum tidak dijumlahkan).
- **5B-1 (`e5281e9`, direview read-only Codex Astra rencana + diff):** `GET/POST /api/portal/roles/accounts[/:uid/(grants|restrictions)]` dengan K5 re-auth, idempotency, batas 200 aktif per akun & global Superadmin, fail-closed R3, serta guard last-Superadmin lintas model (`backend/msa-authz-store.mjs`, `backend/msa-accounts.mjs`, `backend/msa-roles.mjs`); tab `Peran per akun`, preset, duplikasi peran, dan restore revisi ke draf di `msa-roles.js`.
- **5B-2 (`d25e4ba`):** `inspect()` menambah `preview` read-only (tetap 1 transaksi) dan endpoint baru `POST /api/portal/access/accounts/:uid/organizations/:org/simulate` mengevaluasi delta izin what-if di memori tanpa menulis data; tab `Simulasi tampilan` di `msa-access.js`.
- **5C (`2e29d52`, `381dfde`):** `backend/msa-appearance.mjs` dan `msa-appearance.html`/`msa-appearance.js`/`msa-appearance-runtime.js` (di balik `ABC_MSA_APPEARANCE=1` + izin `system:appearance:manage`) memvalidasi kontras WCAG AA ≥4.5:1 di server, allowlist tema/font, teks merek/sambutan, penyesuaian per organisasi, visibilitas widget Beranda, serta draf/publikasi/rollback teraudit dan endpoint publik read-only `GET /api/portal/appearance/published`.
- **5D (`6e0a70f`):** `backend/msa-templates.mjs`, rute `/api/stage9a/organizations/:org/templates[/:templateId]`, dan `msa-templates.html`/`msa-templates.js` (di balik `ABC_MSA_TEMPLATES=1`) mengelola 4 jenis katalog templat dengan ID & jenis immutable, arsip-only, isolasi organisasi, dan tombol salin teks komunikasi. Laporan lengkap: [2026-12-29-antigravity-fase4-fase5.md](docs/status/2026-12-29-antigravity-fase4-fase5.md).
- **Tes (dijalankan 29 Des):** `npm.cmd run check` 378/378; `npm.cmd test` 532/532; `tests/msa-roles-browser.mjs` + `tests/ui-state-markup.test.mjs` 2/2; emulator terisolasi 13/13 (`msa-home-summary` 3/3, `msa-roles` 2/2, `msa-appearance` 1/1, `msa-templates` 1/1, `msa-authz-acceptance` 6/6).
- **Push:** `origin/development` di `3f381a5`; 7 commit lokal (`e6a0480`..`381dfde`) + laporan status ini masih lokal.
- **Belum diuji / ditangguhkan:** HP fisik, Safari/iOS, TalkBack, uji Playwright untuk halaman baru (`msa-appearance.html`, `msa-templates.html`, tab simulasi `msa-access.html`) dan ulangan `msa-portal-browser`/`msa-access-browser`; item tertunda sesuai persetujuan pengguna: unggah foto nota Firebase Storage (P2), proyeksi tulis Google Sheets, integrasi resmi WhatsApp/email (H1).

Produksi: NO-GO.

## 29 Desember 2026 (2) — Flag pilot O2, filter nota badan hukum O3, konsolidasi `actor.check()`, dan paginasi `orgMonth()`

**O2 (3 flag satu organisasi di unified pilot & Mode Uji), O3 (filter nota per badan hukum API + UI), konsolidasi `resolveMsaActor` di seluruh rute, dan paginasi `orgMonth()` (lokal, belum di-push sesudah `3f381a5`): IMPLEMENTED; verifikasi HP fisik / Safari / TalkBack: belum.** Semua tetap di lingkup `test-*`.

- **O2:** `local-auth-pilot.mjs` (`unified: true`) kini menyalakan `ABC_MSA_FINANCE_ENTITIES`, `ABC_MSA_INVENTORY_FUNDING`, dan `ABC_MSA_EVENT_CONTENT_TYPE`; `tests/emulator/msa-test-build.mjs` menambah `ABC_MSA_EVENT_CONTENT_TYPE` (`tests/auth-pilot.test.mjs` diperbarui).
- **O3:** `GET /api/stage9a/organizations/:org/finance-receipts?legalEntity=` tersedia saat `ABC_MSA_FINANCE_ENTITIES='1'`, saling eksklusif dengan `status`/`receiptId` (tanpa composite index baru); `msa-finance.js` menambah chip filter "Badan hukum" di `#rc-filter` dengan hitungan filter aktif dan fokus terjaga (`backend/msa-route.mjs`, `backend/msa-finance-receipts.mjs`, `msa-finance.js`).
- **Hardening:** `resolveMsaActor` diekspor dari `backend/msa-http.mjs` dan menggantikan sembilan salinan `catch{return false;}` di `backend/msa-route.mjs` dengan logging allowlist aman; `orgMonth()` di `backend/msa-inventory-stock.mjs` memaginasi `inventoryStockPresence` per 500 dokumen dengan batas pasangan (1.000) dan batas scan penanda (10.000) terpisah (setelah review read-only Codex Astra). Laporan: [2026-12-29-antigravity-o2-o3-hardening.md](docs/status/2026-12-29-antigravity-o2-o3-hardening.md).
- **Tes (dijalankan 29 Des):** `node tests/check.mjs` 369/369; `npm.cmd test` 520/520; emulator terisolasi 20/20 (`msa-finance-receipts` 3/3, `msa-finance-cash` 3/3, `msa-finance-ui` 1/1, `msa-inventory-stock` 5/5 diulang pasca review, `msa-org-reports` 3/3, `msa-event-content-type` 4/4, `msa-event-content-type-ui` 1/1); `ABC_PORTAL_PART=pic msa-portal-browser` 1/1 lulus di unified pilot.
- **Push:** `origin/development` di `3f381a5`; commit paket ini masih lokal.
- **Belum diuji / terbuka:** `msa-portal-browser` bagian `owner`/`auth`, HP fisik, Safari/iOS, TalkBack; keputusan O1 (nama tampilan organisasi tunggal), O4–O5, unggah nota, serta pilihan paket besar berikutnya (dasbor per tanggung jawab Fase 4 / Fase 5).

Produksi: NO-GO.

## 29 Desember 2026 — Audit UI/UX, paket teks besar Codex, 6 perbaikan lanjutan, dan cek Android 15

**Audit UI/UX & 6 perbaikan server (17–28 Des, `4100783..d0a4a45`, sudah di-push ke `origin/development`): IMPLEMENTED; paket teks besar Codex (`5bf6893`, lokal): IMPLEMENTED; 6 perbaikan backend/UI lanjutan (`b89fc79`, lokal): IMPLEMENTED; cek emulator Android 15 (`Luna_API35`): PASS 6/6; verifikasi HP fisik / Safari / TalkBack: belum.** Semua tetap di lingkup `test-*` dan flag yang ada.

- **17–28 Desember 2026 (rangkuman commit hingga `d0a4a45`, di-push):** paket satu organisasi di balik flag (keuangan per badan hukum `ABC_MSA_FINANCE_ENTITIES`, sumber dana inventaris `ABC_MSA_INVENTORY_FUNDING`, jenis materi pelayanan `ABC_MSA_EVENT_CONTENT_TYPE`, lihat [rencana satu organisasi](docs/status/2026-12-18-claude-rencana-satu-organisasi.md)); laporan aktivitas 5A + ekspor XLSX; sinkronisasi satu arah rundown dari Google Sheets dan alur absensi Mentor lebih singkat ([laporan](docs/status/2026-12-22-claude-sync-sheet-absen.md)); perbaikan keyboard Android di Peran, Volunteer, Pengguna, Keuangan, dan Susunan acara (`6ba394a`, `85aaf07`, `91b186e`); isian aman, jumlah tim di Rekap, dan filter sumber dana aset (`31e15d5`…`8446960`); audit masuk/peran/data (24 masalah) dan 6 perbaikan server termasuk PIC Program buat pelayanan, validasi angka & nomor baris impor riwayat, check-in sesudah izin ditolak, undangan pelayanan batal/mulai, serta tombol template rundown (`86164a6`…`d0a4a45`, lihat [update 28 Des](docs/status/2026-12-28-claude-update-development.md)).
- **Paket teks besar Codex (`5bf6893`, diverifikasi ulang dan di-commit lokal):** penyesuaian dropdown/form di Peran, Volunteer, Pengguna, dan Keuangan pada lebar 320 px dengan skala teks 200%, plus helper `tests/fixtures/msa-large-text.mjs` ([laporan](docs/status/2026-12-27-codex-ui-teks-besar.md)).
- **6 perbaikan backend/UI lanjutan (`b89fc79`, lokal; ditinjau read-only Codex Astra):** nomor baris spreadsheet aktual untuk impor siswa (`xlsx-reader.js`, `backend/msa-xlsx.mjs`); retry "Terima" kustodian lokasi tujuan pada unit aset (`backend/msa-inventory-units.mjs`, termasuk saat unit kembali dikirim/dipindah); lepas tag arsip yang masih terpasang (`backend/msa-tags.mjs` `canRevoke`, `msa-assignments.js`); pencatatan galat tak terduga `actor.check()` hanya dengan kode/status/nama allowlist tanpa bocor token/pesan (`backend/msa-auth.mjs`, `backend/msa-http.mjs`); fokus tab Keuangan tetap terjaga saat memuat (`msa-finance.js`); Beranda PIC Program menampilkan pelayanan terbit mendatang dan draf programnya (`backend/msa-events.mjs`, `backend/msa-scheduling.mjs`) memakai composite index `msaServiceEvents` yang sudah ada di `firestore.indexes.json` ([laporan](docs/status/2026-12-29-antigravity-tindak-lanjut-dev.md)).
- **Tes (dijalankan 29 Des):** `node tests/check.mjs` 369/369; `npm.cmd test` 520/520; `msa-roles-browser` + `msa-volunteers-browser` 2/2; `stage3 --a1 --part=ui` 1/1; `stage3 --finance-ui --part=ui` 2/2; emulator terisolasi `msa-inventory-units` 3/3, `msa-assignments` 7/7, `msa-program-pic` 5/5, `msa-stage9b2` 11/11, `msa-program-pic-ui` 1/1, `msa-finance-ui` 1/1; `msa-assignments-browser` 1/1; emulator Android 15 (`Luna_API35`, Chrome 124 via CDP, Mode Uji) 6/6 PASS tanpa horizontal overflow atau `pageerror`.
- **Push:** `origin/development` di `d0a4a45`; commit lokal `5bf6893`, `b89fc79`, dan pembaruan status ini belum di-push.
- **Belum diuji / terbuka:** HP fisik, Safari/iOS, TalkBack/pembaca layar, berbagi WhatsApp, sinkronisasi Google Sheets nyata; keputusan pengguna O1–O5 (nama organisasi tunggal, menyalakan 3 flag di pilot, filter nota per badan hukum, perlakuan data lama, unggah nota, data donor, label QR, index & TTL produksi); batas data besar lama.

Produksi: NO-GO.

## 15–16 Desember 2026 — Overhaul redesign UI/UX R0–R11, tindak lanjut, dan editor peran R10

**Overhaul redesign R0–R11: IMPLEMENTED (R10 menyusul sebagai paket terpisah, juga IMPLEMENTED); tindak lanjut review Codex R4/R5, tugas "Kelompok tanpa Mentor", penghapusan daftar Modul aktif: IMPLEMENTED. Verifikasi manual di perangkat: belum.** Semua tetap di lingkup `test-` dan flag yang sudah ada; R10 menambah flag `ABC_MSA_ROLES` (mati secara default).

Riset aplikasi sejenis, mockup redesign lengkap (`mockup ui_ux/redesign/`, layar 01–08) dan [rencana overhaul](docs/status/2026-12-15-claude-rencana-overhaul-redesign.md) dengan keputusan K-R1–K-R5 disetujui Ofler (`c843440`…`a7dee0c`). Setiap paket punya laporan `docs/status/2026-12-15-claude-r*.md`.

- **R0–R1** (`0ef47a4`, `6488de3`): komponen dan ikon redesign; menu Modul diganti bilah bawah dan lembar Kelola. Tombol tengah berisi aksi dari semua peran akun (K-R1).
- **R2–R3** (`4a36681`, `538346a`): endpoint baca-saja `GET /api/stage9a/organizations/:org/home` ("Perlu tindakan" + aksi tombol tengah per izin); kartu Hari ini dan Perlu tindakan di Beranda.
- **R4** (`c117b5e`): Absensi Mentor pilih-lalu-tandai dari bilah bawah, satu `save` per tandai. Review Codex: tanpa temuan.
- **R5** (`74862e9`, `683b336`): telusur stok per lokasi (`GET inventory-stock?locationId=`, izin `inventory:stock:read`). Review Codex menghasilkan 3 perbaikan: batas 300 dihitung per pasangan barang–lokasi, saldo dibaca paralel, teks kosong tidak menyiratkan izin tulis. Nama demo: "Castle", "Gudang Anak Panah" (K-R5).
- **R6–R9** (`c05befd`, `bf77796`, `49f897f`, `1a178cb`): kartu hari ini di Absensi kantor; nota yang perlu dilengkapi di atas dan saldo kas sebagai hero di Keuangan; chip status di daftar Pelayanan; keadaan "Tidak ada tugas" di Beranda.
- **R10 Peran** (`b06216e`, `ac677d1`; sesi terpisah): `GET/POST /api/portal/roles[/:id]` dan halaman `msa-roles.html`. Baca/tulis hanya Superadmin absolut; peran khusus hanya cakupan organisasi tanpa `system:*`; peran bawaan read-only; setiap simpan wajib ketik ulang kata sandi (K5), membuat revisi `msaRoleRevisions` dan audit (termasuk penolakan). Rencana dan diff direview Codex ([rencana](docs/status/2026-12-15-claude-r10-peran-plan.md), [laporan](docs/status/2026-12-15-claude-r10-peran.md)).
- **R11 audit** (`cc55f3c`): `.ui-state`, `.ui-student-row`, `.ui-savebar` kini memakai warna tinta sendiri (teks sebelumnya putih di atas putih di latar gelap/merah).
- **Tindak lanjut:** tugas `group-no-mentor` di ringkasan Beranda untuk `assignments:manage`, dihitung dari API Mentor yang sudah ada (`94cbd98`); daftar "Modul aktif di organisasi ini" dihapus dari kartu organisasi Beranda karena sama dengan menu Kelola (`7d821be`); asersi konkuren stok kini mencetak isi respons saat gagal (`13fe31f`).
- **Kontrak yang berubah:** endpoint baru `/home`, `inventory-stock?locationId=`, `/api/portal/roles`; jenis tugas `group-no-mentor`; `#event-status` baru di `msa-events.html`; `#portal-mod-title` dihapus. Teks tes lama → baru dicatat di laporan tiap paket.
- **Tes (dijalankan saat ini):** `npm.cmd run check` 345 berkas; `npm.cmd test` 460/460. Suite emulator penuh (`*.test.mjs` + `*-ui.mjs`) 241/241 setelah R11 (4 tes backend perlu env runner `ABC_FIRESTORE_NAMESPACE`/`ABC_STAGE3_TEST_PORTS`); `msa-portal-browser.mjs` dan `msa-access-browser.mjs` PASS setelah tindak lanjut terakhir; emulator R10 12/12 (dari laporan sesi R10, tidak dijalankan ulang).
- **Push:** `origin/development` masih di `b6079bf`; semua commit di atas belum di-push.
- **Belum diuji / terbuka:** perangkat fisik, Safari/iOS, pembaca layar; pemeriksaan kontras halaman yang butuh login; penanda "Tim lengkap / Kelompok tanpa Mentor" di kartu Pelayanan (pelayanan baru belum terhubung ke Kelompok); tes race stok kadang gagal (1 dari 42 run, penyebab belum terbukti); pembatas audit 429 R10 per proses (`shortcut:`).

Produksi: NO-GO.

## 14 Desember 2026 (2) — Kustodian per lokasi, absensi kantor 4D, demo Inventaris, audit UI/UX

**3H kustodian per lokasi (K32–K34, K46, K49) dan 4D absensi kantor (4D-1 API, 4D-1b izin/cuti, 4D-2 UI, A5 pengecualian): IMPLEMENTED (lingkup `test-` + flag, semua mati secara default); demo Inventaris terisolasi (K50): IMPLEMENTED; verifikasi manual di perangkat: belum.** Bagian 14 Desember di bawah ini adalah riwayat: 3H dan 4D tidak lagi menunggu keputusan.

Ofler memilih opsi (b) untuk K19 dan menyetujui usulan A1–A8 SPEC-4D apa adanya, juga rekomendasi K41–K50. Alasan dan cara membatalkan setiap keputusan: [log keputusan](docs/status/2026-12-14-claude-keputusan-fase3.md).

- **3H kustodian** (`b43136a`, `8625d7b`, `1e2509d`; flag `ABC_MSA_INVENTORY_CUSTODIAN`): penugasan `inventory-custodian` per lokasi, berlaku untuk sublokasi; paket sempit baca/catat stok dan opname, ditambah serah dan periksa kembali peminjaman yang sudah disetujui (K46). Persetujuan tetap di tingkat organisasi. `msa-inventory.html` punya mode kustodian (tab Stok, Opname, Pinjam; lokasi terbatas) lewat `GET inventory-stock?custody=1` (K49).
- **4D absensi kantor** (`5d99458`, `3e5a6e5`, `8625d7b`; flag `ABC_MSA_OFFICE_ATTENDANCE`): check-in/out dengan jarak dihitung server, satu catatan per staf per hari, koordinat mentah terpisah dengan `expiresAt` +30 hari (K37), tinjauan supervisor, koreksi, izin/sakit/cuti (K45). Halaman `msa-office.html`: tab Absensi saya, Tinjauan, Titik kantor, Pengecualian (Superadmin, K47/K48).
- **TTL koordinat (K42):** `fieldOverrides` TTL pada `officeAttendanceRaw.expiresAt` di `firestore.indexes.json`; belum diterapkan ke produksi (tidak ada proyek produksi dan Firebase CLI di mesin ini).
- **Demo Inventaris (K50)** (`8eaacbe`, `933398e`): `Demo Inventaris.cmd` menyalakan emulator terisolasi dengan data fiktif dan membuka halaman mulai dengan login satu klik per peran (Pengelola, Penyetuju, Penjaga Gudang). `Start MSA.cmd` tidak berubah.
- **Audit UI/UX dan logic frontend (Antigravity, `bc16dd1`):** perbaikan render `sr-only` dan persetujuan privasi per `uid` di `msa-office.js`, guard race condition dan crash `sortLocations()` di `msa-inventory.js`, nota >5 baris di `msa-finance.js`, pesan modul palsu dan tautan `undefined/` di `msa-portal.js`, penutupan demo bersih pada Ctrl+C, hover hanya untuk pointer halus, `dvh`, `overscroll-behavior` ([laporan](docs/status/2026-12-14-antigravity-ui-ux-demo-audit.md)). Kunci `localStorage` berubah: `msa-office-notice` → `msa-office-notice:<uid>`.
- **Perapian tampilan (`b6079bf`):** bilah ringkasan penuh di Inventaris/Keuangan, baris riwayat buku, permukaan kartu `.ptn-card`, chevron `.ui-select`, lebar konten desktop maks. 960 px. Tidak ada laporan status atau tes tercatat untuk commit ini.
- **Tes (dari laporan):** full regression `node tests/stage3.mjs` di `5d99458` dan `3e5a6e5` PASS; setelah K46–K49 `npm.cmd test` 444/444, `--inventory-counts`, `--inventory-loans`, `--inventory-ui`, `--finance-ui` PASS. Audit Antigravity melaporkan `npm.cmd run check` 338 berkas, `npm.cmd test` 444/444, `tests/pil-browser.mjs` 424 asersi, `--inventory-ui` dan `--finance-ui` PASS; tidak dijalankan ulang saat entri ini ditulis.
- **Push:** `origin/development` berada di `b6079bf`; commit dokumen setelahnya belum di-push.
- **Belum diuji / terbuka:** perangkat fisik dan GPS nyata, Safari/iOS, pembaca layar; TTL dan composite index produksi (K43; query sublokasi kustodian kemungkinan perlu indeks); transfer/opname barang ber-batch (K14); aset per unit (K15–K16); unggah nota (K23); dasbor per tanggung jawab Fase 4; `window.confirm` saat geolokasi gagal di `msa-office.js`.

Produksi: NO-GO.

## 14 Desember 2026 — Fase 3 Inventaris MVP dan Fase 4 keuangan (nota, kas kecil, UI)

**Fase 3 (3A–3G API, 3I UI): IMPLEMENTED (lingkup `test-` + flag per fitur, semua mati secara default); 4A nota, 4B kas kecil, 4C UI Keuangan: IMPLEMENTED; verifikasi manual: belum. 3H dan 4D absensi kantor menunggu keputusan pengguna.**

Pengguna menyerahkan akses dev dan keputusan kreatif kepada orkestrator Claude (13–14 Des). Setiap keputusan beserta alasan dan cara membatalkannya ada di [log keputusan](docs/status/2026-12-14-claude-keputusan-fase3.md) (K1–K31), menunggu review.

- **3B katalog, 3C buku besar stok, 3D transfer** (Codex, `c5b82fa`): saldo = jumlah pergerakan, tidak pernah ditimpa; transfer dengan status dalam perjalanan, penerimaan sebagian dan laporan selisih; penerima ≠ pengirim.
- **3E stock opname** (`1429b71`): hitung per lokasi, varians, penyetuju ≠ penghitung, penyesuaian atomik bertanda `countId`; ditolak bila stok bergerak setelah dihitung.
- **3F batch/kedaluwarsa/FEFO** (`d1f703d`, skenario 7): `expiryTracked` untuk barang habis pakai; rekomendasi batch paling awal kedaluwarsa, pengecualian FEFO teraudit, batch kedaluwarsa hanya keluar sebagai pemusnahan, peringatan ≤ 30 hari.
- **3G peminjaman** (`fe8a16a`): permintaan → persetujuan → keluar → kembali dengan inspeksi baik/rusak/hilang; peminjam tidak dapat menyetujui/mengeluarkan/menginspeksi pinjamannya sendiri; "terakhir dipakai oleh" dari pengembalian terverifikasi.
- **3I UI** `msa-inventory.html` (`f5da6e0`, `144ea71`): tab Stok (saldo, batch FEFO, riwayat, catat masuk/keluar), Transfer, Opname, Pinjam, Barang, Lokasi; modul portal "Inventaris" muncul hanya dengan flag dan izin baca inventaris.
- **4A nota pembelian** (`a84b706`): status diajukan → kurang lengkap → menunggu verifikasi → disetujui/ditolak → dicocokkan; total dihitung server; hitungan tindak lanjut. Tanpa unggah berkas (K23).
- **4B kas kecil** (`852df7d`): buku besar per dana (saldo awal, isi ulang, bayar nota, penyesuaian); hanya nota disetujui yang dapat dibayar dan langsung `reconciled` (tanpa hitung ganda); selisih hitung kas mengunci dana sampai orang lain memutuskan.
- **4C UI** `msa-finance.html` (`9d2a10c`): tab Nota (tindak lanjut, filter status, alur) dan Kas kecil (buku kas, bayar nota, hitung kas, keputusan selisih); modul portal "Keuangan". Jawaban 409 kini memuat ulang data di halaman Keuangan dan Inventaris.
- **4D absensi kantor:** hanya [draf spesifikasi](docs/msa-plan/SPEC-4D-absensi-kantor-DRAF.md) dengan usulan A1–A8 (radius, retensi koordinat, pengecualian); tidak diimplementasikan (K30).
- **Perbaikan tes** (`0a05433`): fixture `msa-event-workbook.test.mjs` memakai `validUntil` jam dinding yang melewati batas `eventGraceDays` sejak 13 Des; kini dikunci ke tanggal event fiktif.
- **Tes (dijalankan orkestrator, 14 Des):** regresi penuh kedua `node tests/stage3.mjs` setelah 4A–4C: unit 442/442, integrasi 211/211, Chrome 13/13, portal 2/2, cold lifecycle PASS. Regresi penuh pertama setelah seluruh Fase 3: sintaks PASS, unit 442/442, integrasi 207/207, Chrome 13/13, portal 2/2, cold lifecycle PASS. Suite fitur: `--inventory-ui` (HTTP 15/15 + Chrome 2/2 di 360/768 px), `--finance-ui` (HTTP 4/4 + Chrome 1/1), unit authz 35/35.
- **Catatan proses:** delegasi ke Codex `gpt-6.3-astra` gagal 2× (`SCOPE_CONFLICT`, reservasi worktree milik shell orkestrator sendiri); orkestrator mengerjakan 3E–4C sendiri (K29). Commit tanpa push (D7).
- **Belum diuji / terbuka:** 3H kustodian per lokasi (K19, perlu pilihan a/b); transfer/opname barang ber-batch (K14); aset per unit; unggah nota; perangkat fisik, Safari/iOS, pembaca layar; indeks produksi Firestore.

Produksi: NO-GO.

## 7 Desember 2026 — Rapikan 2D/2E dan uji penerimaan Fase 2

**Rapikan 2D/2E (`dec165f`): IMPLEMENTED (lingkup `test-` + flag `ABC_MSA_AUTHZ`/`ABC_MSA_AUTHZ_M3`); uji penerimaan Fase 2: PASS 10/10; verifikasi manual: belum.**

- **Relawan:** `GET …/volunteers` dan `…/volunteers/:uid` mengirim `canWrite` (hasil evaluasi `volunteers:write`). "Tambah relawan", "Simpan profil" dan "Simpan kontak" hanya tampil bila `canWrite:true`. Penolakan tetap ditegakkan server (403).
- **Undangan:** `GET …/events/:eventId/invitations` mengirim `event:{id,name,startDate}` (tanpa venue atau kontak). Judul halaman menampilkan "Nama pelayanan · tanggal".
- **Uji penerimaan Fase 2:** `stage3` untuk partners, stories, assignments, program-pic, rundown, imports, recap, workbook, volunteers dan invitations PASS. Dua perbaikan test:
  - `tests/emulator/msa-program-pic.test.mjs`: ekspektasi modul portal PIC program kini memuat `/msa-recap.html`. Link itu sudah ditambahkan sejak 2H-c-2 (`8f9adc3`), tetapi test belum diperbarui.
  - `tests/emulator/msa-invitations-ui.mjs`: race di teardown. Browser ditutup saat `GET …/rundown/field` masih berjalan, lalu `db.terminate()` macet sampai timeout. Helper `detail()` kini menunggu `networkidle`; tidak ada timeout atau assertion yang dilonggarkan.
- **Tes (dijalankan orkestrator, 7 Desember):** `npm.cmd run check` PASS (309 berkas); unit relawan/undangan 11/11; smoke `tests/msa-volunteers-browser.mjs` dan `tests/msa-invitations-browser.mjs` OK; `npm.cmd test` 439/440 sebelum perbaikan test e2e (satu kegagalan di dialog WPF native yang flaky, lulus 3/3 saat diulang; tidak dijalankan ulang setelahnya). `node_modules` sempat terhapus di tengah run dan dipulihkan dengan `npm.cmd ci` dari lockfile.
- **Catatan proses:** worker Antigravity dan Codex masing-masing gagal 2× (respons kosong; transport terputus) tanpa mengubah berkas. Orkestrator mengambil alih. Commit tanpa push ([laporan](docs/status/2026-12-07-claude-2de-tidy.md)).
- **Belum diuji / terbuka:** varian mockup M4 belum dipilih pengguna; `tests/msa-portal-browser.mjs` tidak dijalankan (pilot interaktif). Test e2e lain yang menutup browser saat request masih berjalan bisa terkena race teardown yang sama. Perangkat fisik, Safari/iOS dan pembaca layar belum diuji.

Produksi: NO-GO.

## 6 Desember 2026 — 2D/2E UI: halaman Relawan dan Undangan relawan

**2D/2E UI dan verifikasinya: IMPLEMENTED (lingkup `test-` + flag `ABC_MSA_AUTHZ`/`ABC_MSA_AUTHZ_M3`); verifikasi manual: belum.** API 2DR (`7523adb`) dan undangan + RSVP manual (`401b7e3`) sudah ada sebelumnya; paket ini menambah layarnya.

- **UI (`a18b30c`):** `msa-volunteers.html` (menu "Relawan" bila ada `volunteers:read`): jumlah relawan aktif, filter, kartu dengan status ikon + teks, detail `#relawan=<uid>` dengan riwayat penugasan dan undangan, kontak hanya dimuat setelah "Tampilkan kontak", form profil/kontak dengan alasan + konfirmasi, "Tambah relawan". `msa-invitations.html?org=&event=` (dibuka dari detail pelayanan, "Kelola undangan"): ringkasan status, empat status terpisah Pesan/Undangan/Penugasan/Kehadiran, aksi hanya bila status mengizinkan, alur "Undang relawan" dengan pratinjau per orang; "Buka WhatsApp/email" membuka pesan di perangkat staf dan URL tidak ditulis ke halaman. MSA tidak mengirim pesan ([laporan UI](docs/status/2026-12-06-claude-2d2e-ui.md)).
- **Verifikasi (`3985a23`):** e2e Chrome emulator untuk kedua halaman lewat `stage3 --volunteers` dan `--invitations`. Bug yang ditemukan dan diperbaiki: `/msa-invitations.html` dengan query string mendapat 404 (`admin-server.mjs`), dan halaman ditolak klien karena belum terdaftar sebagai sub-halaman Pelayanan (`msa-session.js`) ([laporan verifikasi](docs/status/2026-12-06-claude-2d2e-verify.md)).
- **Tes (dijalankan orkestrator, 6 Desember):** `npm.cmd run check` PASS (309 berkas); `npm.cmd test` 439/439; smoke `tests/msa-volunteers-browser.mjs` dan `tests/msa-invitations-browser.mjs` OK; `stage3 --volunteers`, `--invitations`, `--rundown` PASS.
- **Catatan proses:** halaman Relawan dan e2e-nya oleh worker Antigravity; halaman Undangan dan e2e-nya oleh worker Codex (percobaan pertama berhenti karena batas waktu, test ditulis di percobaan kedua). Diff dibaca, test diperbaiki dan dijalankan ulang oleh orkestrator; commit tanpa push.
- **Belum diuji / terbuka:** varian mockup M4 belum pernah dipilih pengguna (halaman mengikuti pola Mitra/Rekap); form edit Relawan tampil untuk semua pembaca dan halaman Undangan belum menampilkan nama pelayanan (keduanya diperbaiki 7 Desember, `dec165f`); perangkat fisik, Safari/iOS, pembaca layar; `tests/msa-portal-browser.mjs` tidak dijalankan (pilot interaktif).

Produksi: NO-GO.

## 6 Desember 2026 — 2G impor riwayat, 2H-c rekap riwayat, 2H-b workbook per pelayanan

**2G (1–5), 2H-c (1–3) dan 2H-b (1–2): IMPLEMENTED (lingkup `test-` + flag `ABC_MSA_AUTHZ`/`ABC_MSA_AUTHZ_M3`; rekap juga `ABC_MSA_STAGE9A`); verifikasi manual: belum.** Entri ini merangkum commit sejak 2 Desember.

- **2G impor riwayat (4 Desember; `bbf870c`, `699b5a2`, `b8fbdc4`, `ef5eed9`, `1fb4431`):** pembaca XLSX semua tab dengan flag tersembunyi dan batas keras, parser dan pemetaan riwayat, API pratinjau/commit/pembatalan dengan izin `history:import`, wizard `msa-import.html`, verifikasi emulator dan Chrome (`stage3 --imports` PASS). Kontak mitra tidak pernah disimpan dari impor ([laporan 2G-5](docs/status/2026-12-04-antigravity-2g5-verify.md)).
- **2H-c rekap riwayat (6 Desember; `22c5a58`, `8f9adc3`, `9194073`, `75ee668`):** `GET …/recap` dan `/recap/export` (`rekap-riwayat.xlsx`, kolom A:W, kolom H kontak selalu kosong); halaman `msa-recap.html` dengan filter, total kosong ≠ nol, lencana "Hasil impor", kartu per tahun di ponsel dan tabel di desktop; kontak mitra hanya di JSON dengan `partner-contact:read`. Keputusan pengguna 6 Desember: pemegang `history:import` (Pengelola) boleh membaca rekap seluruh organisasi tanpa `events:read`. `stage3 --recap` PASS ([spesifikasi](docs/msa-plan/SPEC-2H-c-rekap.md), laporan [API](docs/status/2026-12-06-claude-2hc1-recap-api.md), [UI](docs/status/2026-12-06-claude-2hc2-recap-ui.md), [verifikasi](docs/status/2026-12-06-claude-2hc3-recap-verify.md)).
- **2H-b workbook per pelayanan (6 Desember; `602a818`, `e42f642`):** keputusan pengguna 6 Desember memilih workbook terisi per pelayanan. `GET …/events/:eventId/rundown/workbook[?source=published]` mengisi template perencanaan (RINGKASAN, RUNDOWN, KELOMPOK, TIM, KEBUTUHAN, REKAP) dengan rumus tetap utuh; editor mendapat draf, pembaca dan halaman Field mendapat versi terbit; status selalu `DRAF`; TIM hanya dengan `team:read`; kontak tidak pernah diekspor. Tombol "Unduh workbook (XLSX)" di Master dan Field. Bug yang ditemukan uji emulator: `workbook` belum ada di wrapper `api.rundown` (`backend/msa-auth.mjs`), sudah diperbaiki. `stage3 --workbook` dan `--rundown` PASS ([spesifikasi](docs/msa-plan/SPEC-2H-b-workbook.md), [laporan](docs/status/2026-12-06-claude-2hb-workbook.md)).
- **Tes (dijalankan orkestrator, 6 Desember):** `npm.cmd run check` PASS (301 berkas); `npm.cmd test` 439/439; `stage3 --recap`, `--workbook`, `--rundown` PASS.
- **Catatan proses:** 2H-c dan 2H-b dikerjakan worker Claude (Sonnet) dari brief orkestrator; diff dibaca dan tes dijalankan ulang oleh orkestrator; commit dan push ke `origin/development` atas izin pengguna.
- **Belum diuji:** membuka workbook dan ekspor rekap di Excel/Google Sheets secara manual (hitung ulang rumus, dropdown); file workbook riwayat asli; perangkat fisik, Safari/iOS, pembaca layar. Blok Persiapan di workbook dihitung dari agenda "Persiapan Tim", sedangkan MSA memakai batas persiapan pilihan (shortcut spesifikasi).

Produksi: NO-GO.

## 2 Desember 2026 — Tindak lanjut UI S1–S4: halo Mentor, `.ui-state` dan rekonsiliasi BRIEF

**Halo login Mentor (`0d6c581`), `.ui-state` users/core (`15fdf5e`) dan access (`368247c`), rekonsiliasi BRIEF (`a0611d3`): IMPLEMENTED (tampilan dan tes saja); verifikasi manual: belum.** Menutup temuan terbuka dari entri S1–S4. Tidak ada perubahan `backend/`, auth, hook, teks, route atau API.

- **Halo login Mentor:** satu aturan `.ui-auth :is(.ui-btn,input,select):focus-visible` di `ui/msa-auth.css`; terukur di Chrome pada kata sandi, tombol tampilkan kata sandi dan tombol masuk. Kolom nama pengguna belum dibaca ulang setelah transisi; lebar 360 px dan dasbor Mentor belum diukur ([laporan](docs/status/2026-11-30-claude-mentor-login-focus-halo.md)).
- **`.ui-state` untuk `msa-users` dan `msa-core`:** status memuat, galat, kosong dan ditolak. Satu edit tes: syarat tunggu `tests/msa-portal-browser.mjs:202` menjadi `#msa-list [data-user]` agar status memuat tidak meloloskannya terlalu dini. `msa-portal-browser`, `stage3 --stage8` dan tes data terburuk PASS ([laporan](docs/status/2026-11-30-claude-ui-state-users-core.md)).
- **`.ui-state` untuk `msa-access` (Codex gpt-6.2-sol):** empat status memuat/kosong; tes penjaga statis baru `tests/ui-state-markup.test.mjs` untuk enam halaman; `msa-access-browser` PASS ([laporan](docs/status/2026-12-01-codex-sol-ui-state-access.md)).
- **BRIEF:** `docs/ui-overhaul/BRIEF.md` disesuaikan dengan entri ini (tabel fase dengan kolom Status, token Hero/Subjudul, halaman legacy yang sudah dihapus, modul grafik operasional); audit 4–5 ditutup untuk halaman aktif ([laporan](docs/status/2026-12-01-antigravity-hydrogen-brief-reconcile.md)).
- **Tes (dijalankan orkestrator, 1 Desember):** `npm.cmd run check` PASS (287 berkas); `npm.cmd test` 411/411; `git diff --check` bersih.
- **Catatan proses:** worker Antigravity yang memanggil tool shell membatalkan seluruh run dan menghasilkan "empty response" (tiga run 1 Desember gagal karena brief memuat perintah akseptasi); prompt yang melarang shell berhasil. `delegate.mjs` harus dipanggil sebagai satu perintah polos agar tidak terkena `SCOPE_CONFLICT`.
- **Keputusan pengguna (2 Desember 2026, menyusul entri ini):** semua usul di [daftar keputusan terbuka](docs/status/2026-12-02-claude-keputusan-terbuka.md) diterima (ATT-2 A1–A3, H2 B1–B6, workbook C1–C3 sebagai pertanyaan usulan karena teks asli tidak ditemukan, D1–D7). Isi, alasan dan cara mengubah tiap keputusan: [register keputusan](docs/msa-plan/KEPUTUSAN.md). Keputusan bukan izin implementasi; 2G dan 2H-c tetap memerlukan persetujuan paket.
- **D2 arsip prototipe (Codex gpt-6.2-sol, diff dibaca orkestrator):** `ui-absen.html`, `ui-review.html`, `ui/absen*`, `ui/review*`, font Geist, `tests/review.test.mjs` dan `tests/review-browser.mjs` dipindah dengan `git mv` ke `archive/ui-prototypes/` (README berisi cara memulihkan; satu `git revert` mengembalikan semuanya). `server.mjs` tidak lagi menyajikannya; `tests/absen-preview.test.mjs` dan `tests/pil.test.mjs` kini menegaskan 404 untuk berkas itu. Konsolidasi grafik tidak diperlukan lagi (tersisa `ui/pil-charts.js`, dikunci ke `.taste/app-kit/charts.js`). [Laporan](docs/status/2026-12-02-codex-sol-decisions-archive.md).
- **Tes setelah arsip (dijalankan orkestrator, 2 Desember):** `npm.cmd run check` PASS (285 berkas); `npm.cmd test` 408/408 (411 dikurangi 3 tes `review.test.mjs` yang diarsipkan); `node tests/pil-browser.mjs` PASS (424 asersi); `git diff --check` bersih.
- **Tes penjaga `.ui-state` diperkuat (setelah review Codex Astra, read-only):** `tests/ui-state-markup.test.mjs` kini memeriksa per halaman `ui-state__text`, tidak ada `msa-empty` dalam bentuk apa pun, `ui-state--error` dan `alert?'alert':'status'` untuk halaman dengan status galat, serta `ui-spinner` untuk halaman dengan status memuat. Empat mutasi (role alert dicopot, `msa-empty` ditambahkan, spinner dan kelas galat diganti) semuanya digagalkan tes pada salinan sementara. Dua temuan Astra lain (tautan Pil ke BRIEF/C10 dan halo di latar putih) diperiksa dan tidak berlaku.
- **Terbuka:** tidak ada keputusan baru; push tidak dilakukan (D7).
- **Belum diuji:** tampilan visual status baru, perangkat fisik, Safari/iOS, pembaca layar.

Produksi: NO-GO.

## 29 November 2026 (2) — Tahap UI S1–S4 (Antigravity)

**Tahap UI S1–S4 (`44bd724`; ringkasan `7f1e2a9`): IMPLEMENTED (tampilan dan tes saja); verifikasi manual: belum.** Dikerjakan Antigravity (Neon dan Hydrogen) dari [brief handoff](docs/status/2026-11-29-claude-opus-handoff-agy-ui-stages.md); diff dibaca ulang oleh orkestrator Claude.

- **S1 halo fokus:** halo putih 2 px pada `:focus-visible` di halaman portal aktif (`msa-shell.css`, `ui/msa-admin.css`, `ui/msa-rundown.css`); `.rdn-scroll` memakai `--focus-ring`; baris `docs/ui-overhaul/BRIEF.md` 140 dan 142 diperbarui. Audit 4 dan 5 ditutup untuk halaman aktif.
- **S2 markup status:** status non-ready `msa-accounts`, `msa-devices`, `msa-dashboard` memakai `.ui-state`; teks, `data-*`, `id` dan role tidak berubah; inventaris status semua `msa-*.js` ada di laporan.
- **S3 dan S4:** tes browser 2B/2F mencakup 768×1024 (tanpa overflow, tanpa target di bawah 48 px, tanpa konten tertutup); tes data terburuk mencakup tiga halaman 2B/2F pada 360, 768 dan 1365 px. Tidak ada perubahan CSS di S3 dan S4.
- **Tes:** `npm.cmd run check` PASS (286 berkas), `npm.cmd test` 410/410 (dijalankan ulang orkestrator, 29 November); `git diff --check` bersih. Tes browser (`msa-portal-browser`, `stage3 --rundown/--stories/--visual`, data terburuk ×3) dilaporkan PASS oleh Antigravity dan tidak dijalankan ulang oleh orkestrator.
- **Kontrak:** tidak ada perubahan hook, teks, route atau API; hanya tes yang bertambah. `sw.js` tidak ada di repo, jadi tidak ada cache yang perlu dinaikkan.
- **Catatan proses:** Antigravity melakukan commit dan push ke `origin/development` walau brief melarangnya; push itu ikut membawa commit dokumen `f7ac77c`..`fbda309`.
- **Terbuka (keputusan pengguna):** halo fokus `mentor-account.html` (`ui/msa-auth.css:191` mengatur `box-shadow:none`, body tanpa `.ui-root`); migrasi `.ui-state` untuk `msa-users.js` dan `msa-core.js`; nilai `--type-body`; teks catatan ATT-2.
- **Belum diuji:** perangkat fisik, Safari/iOS, pembaca layar, Firebase produksi.
- **Laporan:** [S1](docs/status/2026-11-29-antigravity-s1-focus-halo.md), [S2](docs/status/2026-11-29-antigravity-s2-state-markup.md), [S3](docs/status/2026-11-29-antigravity-s3-tablet-768.md), [S4](docs/status/2026-11-29-antigravity-s4-worst-data-2b2f.md), [ringkasan](docs/status/2026-11-29-antigravity-handoff-claude-ui-stages-summary.md).

Produksi: NO-GO.

## 29 November 2026 — ATT-2, 2C, 2B, 2F Rundown dan penggantian guard

**ATT-2, 2C, 2B dan 2F (1–5): IMPLEMENTED (lingkup `test-` + flag AUTHZ untuk modul baru); verifikasi manual: belum.** Entri ini merangkum commit sejak 21 November (`7c3848b`).

- **ATT-2 (`bc2950d`):** siswa Belum Diabsen dicatat Tidak Hadir saat absensi diselesaikan; riwayat memakai field `autoAbsentStudentIds` di `backend/attendance.mjs`. Keputusan terbuka untuk pengguna: teks catatan dan kata konfirmasi di `secure-mentor.js` belum final ([catatan](docs/status/2026-11-21-claude-haiku-scan-fase1-sisa.md)).
- **2C (`95c6f7b`, `ee3e882`):** pemetaan Kelompok ke program oleh Admin dan katalog supervisor program dengan `canChange` per kelompok.
- **2B (`dcf273b`, `b0b72d4`, `a1d93e9`):** field event diperluas, katalog cerita, formulir dan halaman `msa-stories.html`; `stage3 --stories` PASS.
- **2F Rundown (spesifikasi `23b50be`; `5f5b4f7`, `da1f340`, `d8925ba`, `655725b`, `9c49684`):** backend inti, salin dari pelayanan sebelumnya dan template, UI Master, halaman Field dan berbagi, lalu verifikasi emulator dan Chrome. `stage3 --rundown` PASS (unit, HTTP, Chrome 360×800 dan 1365×900); `admin-server.mjs` tidak lagi menolak halaman statis dengan query string.
- **Guard (`0f16635`):** guard kolaborasi lokal diganti aturan global agent-collab; `tests/collab-hooks.test.mjs` dan 5 tes terkait dihapus, sehingga hitungan tes lama (456/452) tidak berlaku lagi.
- **Tes (dijalankan orkestrator, 29 November):** `npm.cmd run check` PASS (286 berkas JS/MJS); `npm.cmd test` 410/410, 0 gagal.
- **Belum diuji:** perangkat fisik, Safari/iOS, pembaca layar, pengukuran kontras, serta berbagi dan cetak native untuk 2F.
- **Laporan:** [ATT-2](docs/status/2026-11-21-claude-sonnet-att2.md), [2C](docs/status/2026-11-21-claude-sonnet-2c.md), [2B](docs/status/2026-11-22-claude-sonnet-2b-verify.md), [2F-1](docs/status/2026-11-27-claude-sonnet-2f-1.md), [2F-2](docs/status/2026-11-28-claude-sonnet-2f-2.md), [2F-3](docs/status/2026-11-28-claude-sonnet-2f-3.md), [2F-4](docs/status/2026-11-28-claude-sonnet-2f-4.md), [2F-5](docs/status/2026-11-28-codex-sol-2f-5.md), [catch-up dokumen](docs/status/2026-11-29-claude-sonnet-docs-catchup.md).

Produksi: NO-GO.

## 21 November 2026 — Perbaikan mock authz dan nama PIC

**Perbaikan mock authz dan nama PIC (`7c3848b`): IMPLEMENTED.** Dua item "Terbuka (Codex)" dari entri 20 November ditutup: nama PIC dari API dan repositori tiruan tanpa `.where`. Dengan ini regresi P10 menjadi 7/7.

- **Nama PIC:** `picName` di `backend/msa-events.mjs` menelusuri keanggotaan → `msaAccounts.fullName ?? username`, dengan cadangan ID yang disamarkan, dan hanya mengembalikan nama. Dipakai di agenda kalender, detail, dan opsi PIC draf.
- **Mock tes:** repositori tiruan di `tests/msa-authz.test.mjs` dan `tests/msa-authz-store.test.mjs` mendukung `where/limit`.
- **Tes:** `npm.cmd test` 418/418; `npm.cmd run check` PASS; seluruh tes unit dengan `ABC_MSA_AUTHZ=1 ABC_MSA_AUTHZ_M3=1` 418/418; `stage3 --assignments` dengan kedua flag PASS; `stage3 --stage9b2` PASS.
- **Belum diuji:** nama PIC tampil di browser sungguhan.
- **Laporan:** [scan](docs/status/2026-11-20-claude-haiku-scan-authz-pic.md) dan [perbaikan](docs/status/2026-11-20-claude-sonnet-fix-authz-pic.md).

Produksi: NO-GO.

## 20 November 2026 — UI/UX overhaul P10 (penutupan)

**P10 implementasi: IMPLEMENTED; regresi akhir: PARTIAL (6 dari 7 perintah PASS).** Paket S1–S4 dan H3 mengikuti [rencana penutupan P10](docs/status/2026-11-19-claude-p10-rencana-penutupan.md). H2 dibatalkan: inventaris H1 tidak menyisakan penggantian mekanis (hex `#fff` pada cincin fokus dan `#f8f8f8` di `ui-review.html` dibiarkan dengan alasan di rencana); tidak ada laporan H2.

- **S1 kepala halaman dan residu P7 (`5202388`): IMPLEMENTED.** Tombol akun `msa-core` dan `msa-events` memakai pola `ui-btn`; summary "Program (opsional)" berwarna tinta; baris anggota `msa-core` dirapatkan; detail PIC menampilkan "PIC belum bernama", bukan potongan ID. Tes: `npm.cmd run check` 279 berkas, `npm.cmd test` 416/416, `stage3 --stage9b2` PASS. Tangkapan dari harness statis, bukan emulator. Laporan: [S1](docs/status/2026-11-19-claude-sonnet-p10-s1.md).
- **S2 target sentuh dan audit layar P7b (`215bae0`): IMPLEMENTED.** Target sentuh portal, formulir Visual Studio, dan tautan intake naik dari 44 px ke 48 px; summary "Administrasi platform" dan "Program (opsional)" berwarna tinta. Tes portal menunggu kunci gulir (race, lihat [diagnosis](docs/status/2026-11-19-claude-sonnet-p10-diagnosis-portal.md)). Tes: `npm.cmd test` 417/417, `msa-portal-focus-browser` 2/2, `msa-portal-browser` 1/1 setelah perbaikan. `stage3 --visual` gagal pada S2 dan baru lulus setelah S2b. Laporan: [S2](docs/status/2026-11-19-claude-sonnet-p10-s2.md).
- **S2b kunci gulir filter, galat isian, tes visual (`9c6eb3c`): IMPLEMENTED.** Lembar filter ponsel mengunci gulir dan fokus kembali saat ditutup; formulir pelayanan memakai `novalidate` dengan pesan Indonesia inline; tes visual menunggu rect gambar stabil. Tes: `npm.cmd run check` lulus, `npm.cmd test` 417/417, `stage3 --visual` PASS, `stage3 --stage9b2` 22/22, `msa-portal-browser` 1/1 pada run kedua (run pertama gagal di `#admin-devices`, lihat Celah). Laporan: [S2b](docs/status/2026-11-19-claude-sonnet-p10-s2b.md).
- **S3 kartu akun dan data terburuk (`29c8c0e`): IMPLEMENTED.** Kartu akun `msa-users` menjadi satu kolom di lebar ≤720 px dengan pematahan teks panjang; padding dasbor mencegah kapsul organisasi menimpa judul. Tes baru `tests/emulator/msa-worst-data-ui.mjs` (mock API di browser, bukan emulator) memeriksa lima halaman dengan data kosong dan 50 baris pada 360 dan 1365 px. Tes lulus tiga kali berturut-turut; `stage3 --from-browser` PASS. Tidak ada `<table>` di lima halaman itu. Laporan: [S3](docs/status/2026-11-19-claude-sonnet-p10-s3.md).
- **S4 tombol aksi ke `ui-btn` (`908e885`): IMPLEMENTED.** 22 tombol aksi di `msa-users`, `msa-core`, `msa-devices`, `msa-accounts`, `msa-dashboard`, dan `msa-registration-ui` memakai `ui-btn--primary` atau `ui-btn--secondary`; id, teks, dan handler tetap. Aturan `.btn` lama dipertahankan karena masih dipakai halaman lain. Tes: `msa-worst-data-ui` 1/1, `stage3 --from-browser` lulus, `msa-portal-browser` 1/1; `npm.cmd test` 417/417 dijalankan sebelum perbaikan CSS dialog perangkat. Laporan: [S4](docs/status/2026-11-19-claude-sonnet-p10-s4.md).
- **Regresi akhir H3: PARTIAL.** Hasil: `npm.cmd run check` PASS; `npm.cmd test` PASS; `stage3 --from-browser` PASS; `stage3 --visual` PASS; `msa-access-browser` dengan `ABC_MSA_AUTHZ=1` PASS; `msa-portal-browser` PASS. `stage3 --assignments` dengan `ABC_MSA_AUTHZ=1` dan `ABC_MSA_AUTHZ_M3=1` GAGAL: tujuh tes `tests/msa-authz.test.mjs` gagal dengan `root.collection(...).where is not a function` di `backend/msa-authz-store.mjs:26`, karena repositori tiruan tidak punya `.where`. P10 tidak mengubah `backend/` maupun tes authz, sehingga kegagalan ini diserahkan ke Codex. Laporan: [H3](docs/status/2026-11-19-claude-haiku-p10-h3-regresi.md).

**Terbuka (Codex):**
- Katalog penugasan untuk supervisor program (API menerima `programId`).
- `canChange` per kelompok di tab Mentor M3C.
- CSP `img-src data:` di halaman Mentor (kini dihindari dengan ikon CSS).
- ATT-2 "Belum diabsen".
- `local-msa-setup.mjs` belum menyajikan token/komponen; `local-account-setup` (P4d halaman keenam) menunggu brief UI.
- Root/probe Mentor `/` di `tests/emulator/local-demo.test.mjs` dan `mentor-attendance-ui.mjs` (404 sejak `1658bf7`).
- Pesan server yang merujuk admin lama: `local-demo.mjs:302` (teks log, prioritas rendah).
- Keputusan menyalakan `ABC_MSA_AUTHZ` dan `ABC_MSA_AUTHZ_M3` di luar pilot.
- Repositori tiruan di `tests/msa-authz.test.mjs` (tanpa `.where`) agar `stage3 --assignments` dengan flag AUTHZ lulus (temuan H3).
- Nama PIC dari API (`backend/msa-calendar.mjs:26`) agar label PIC tidak anonim.

**Terbuka (pengguna):** uji perangkat fisik, Safari/iOS, dan pembaca layar.

**Celah tercatat:** tombol "Salin kode" di `msa-devices` belum tertangkap layar (muncul setelah kode aktivasi terbit); tes data terburuk memakai mock API dan tidak membuktikan kontrak server; `msa-portal-browser` pernah gagal di `#admin-devices` (flake; diagnosis S5 tidak mereproduksinya, dan H3 lulus pada percobaan pertama); tangkapan S1 memakai harness statis.

Produksi: NO-GO.

## 19 November 2026 — UI/UX overhaul P3c–P9 dan UI M1–M3

**P3c (nada umpan balik): IMPLEMENTED.** Laporan mencatat `check` 249 berkas, `npm.cmd test` 274/274, dan `stage3 --a2-2`, `--a2-3`, `--a2-4a`, `--a2-4b` PASS. Ikon galat Mentor yang belum tampil diperbaiki di P9 S4; `.brand-copy` 10 px di tiga halaman intake dinaikkan ke 12 px (`246f391`). Belum diuji: perangkat fisik, Safari/iOS, pembaca layar. Laporan: [P3c](docs/status/2026-11-10-claude-p3c-orkestrasi.md), [S4](docs/status/2026-11-19-claude-sonnet-s4-sisa-p3c.md).

**P4–P7: P4a–P4c IMPLEMENTED; P4d PARTIAL; audit P7 PARTIAL.** P4d memakai komponen Pil di lima dari enam halaman pengelolaan; `local-account-setup` ditunda. P5-B/C menyajikan `/msa-devices.html` dan `/msa-accounts.html` untuk akun berwenang; cutover penuh ditunda. P6b, P6b2 (akses Mentor dan Admin/PIC) dan P6c dasbor kehadiran IMPLEMENTED; tinjauan adversarial P6 diterima dan diperbaiki. P7 mencatat `npm.cmd test` 323/323 dan `stage3 --visual` PASS; lima layar belum dilihat. Belum diuji: indeks komposit Firestore produksi, pembaca layar. Laporan: [P4d](docs/status/2026-11-10-claude-p4d-orkestrasi.md), [P5-C2](docs/status/2026-11-12-claude-p5c-c2-orkestrasi.md), [P6c](docs/status/2026-11-14-claude-p6c-dasbor-kehadiran.md), [P7](docs/status/2026-11-14-claude-p7-jeda-serah-terima.md).

**P8a–P8c: IMPLEMENTED.** Kosmetik sisa P7: judul vonis `migration-readiness` tidak patah di tanda hubung, dan kartu `identity-review` memakai bayangan, bukan aksen atas. Cakupan tes browser portal ditambah di P8b. Tercatat `check` 260 dan 262 berkas; `tests/msa-portal-browser.mjs` PASS 1/1 (685 dtk). Tangkapan 360/390/768/1365 untuk P8a belum dijalankan. Laporan: [P8a](docs/status/2026-11-15-claude-p8a-kosmetik.md), [P8b](docs/status/2026-11-15-claude-p8b-tes-ui.md).

**M1 (organisasi dan Akses efektif): IMPLEMENTED di balik `ABC_MSA_AUTHZ=1`.** `tests/msa-access-browser.mjs` PASS tiga kali; `check` 266 berkas; `npm.cmd test` 369 lulus, 1 gagal pada `tests/collab-hooks.test.mjs` karena perubahan hook lain, bukan M1. Keadaan "Memuat organisasi…" dan galat jaringan dilengkapi di P9 S1. Laporan: [M1](docs/status/2026-11-16-claude-m1-ui-integrasi.md).

**M2/M3 (Mitra, Jenis mitra, Penugasan): IMPLEMENTED di balik `ABC_MSA_AUTHZ=1` dan `ABC_MSA_AUTHZ_M3=1`.** `check` 283 berkas; `msa-partners-browser` dan `msa-assignments-browser` PASS; emulator `--partners`, `--assignments`, `--authz` PASS; `npm.cmd test` 405 lulus, 1 gagal pada `collab-hooks`. Overflow halaman Pengguna di `tests/msa-portal-browser.mjs` diperbaiki di `20a0b13`; timeout lanjutan di `#admin-devices` didiagnosis di P9 S5. Laporan: [M2/M3](docs/status/2026-11-17-claude-m2-m3-ui-integrasi.md).

**Pensiun admin lama: PARTIAL.** `admin.html`, `secure-admin.js`, dan `styles.css` dihapus; rute `/`, `/username.html`, dan aset lama di mode non-portal menjawab 404. Setelah perubahan tercatat `check` 280 berkas dan `node --test tests/*.test.mjs` 414/414. Belum: pesan server yang merujuk "halaman Admin" belum diperiksa; celah cakupan tes dicatat di laporan. Laporan: [pensiun](docs/status/2026-11-18-claude-sonnet-pensiun-admin-lama.md).

**P9 (tindak lanjut 19 November): S1, S2, S3 (ATT-1), S4 dan H1 IMPLEMENTED; S5 diagnosis.** S1: kapsul "Memuat organisasi…" dan galat dengan "Coba lagi" di halaman yang memanggil `resumeMsaSession`; urutan Divisi/Tag dengan tombol Naik/Turun. S2: tab Mentor Penugasan (M3C) dapat mengubah Mentor tetap dan pengganti per sesi lewat API 2D; izin, tanggal dan konflik diputuskan server. S3 (ATT-1): tes ukur 72 siswa fiktif di 360 dan 390 px, tanpa overflow horizontal dan semua ambang lulus; tanpa perubahan kode. S4: ikon galat Mentor diganti ikon CSS karena CSP memblokir `data:`; Pemulihan dan `identity-review` tanpa overflow di 360–1365 px. H1: tombol ganda "Pilih akun lain" dihapus. Tes ATT-1 masuk daftar browser `stage3`. S5: timeout `msa-portal-browser` di `#admin-devices` tidak tereproduksi (run lulus 674 dtk); kegagalan awal karena emulator tidak naik akibat port dipakai run lain. Verifikasi orkestrator: `npm.cmd run check` 279 berkas; unit 414/414; `msa-access-browser` 1/1; `msa-assignments-browser` 1/1; `stage3 --assignments`, `--a2-4b`, `--a2-3`, dan `--from-browser` PASS, termasuk ATT-1 72 siswa. Terbuka: katalog penugasan untuk supervisor program (API, Codex); `canChange` per kelompok (Codex); CSP `img-src data:` untuk Mentor (Codex); ATT-2 "Belum diabsen" (Codex); timeout `msa-portal-browser` belum tereproduksi. Laporan: [S1](docs/status/2026-11-19-claude-sonnet-s1-tindak-lanjut-m1-m3.md), [S2](docs/status/2026-11-19-claude-sonnet-s2-tab-mentor-m3c.md), [ATT-1](docs/status/2026-11-19-claude-sonnet-att1-absensi-72.md), [diagnosis](docs/status/2026-11-19-claude-sonnet-diagnosis-portal-browser.md).

Produksi: NO-GO.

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
