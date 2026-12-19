# Rencana: MSA satu organisasi

Claude · 18 Desember 2026 · branch `development` · status **PLANNED / NOT IMPLEMENTED**

## Keputusan pengguna (18 Des 2026)

- **Satu kantor, satu MSA.** ABC Movement dan Yayasan ABC bekerja dalam satu kantor, jadi tidak perlu pemilih organisasi dan tidak perlu modul terpisah.
- **Bentuk teknis:** satu organisasi "ABC". Data pilot masih fiktif, jadi belum ada migrasi data.
- **Keuangan tetap dipisah per badan hukum** (ABC Movement dan Yayasan ABC), karena kewajiban hukum dan pajaknya berbeda. Badan hukum menjadi field pada catatan keuangan, bukan organisasi.
- **Barang dan inventaris dipakai bersama.** Yang dibedakan adalah sumber dana pengadaan: hibah, operasional atau donasi. Untuk hibah dicatat juga nama program hibah dan tahunnya. Contohnya: peralatan yang dibeli dari dana hibah tahun lalu.
- **Pelayanan tidak dipisah ABC/Yayasan.** Pembedanya adalah jenis materi: Kristen atau umum.

Keputusan ini menggantikan keputusan sebelumnya:
- D1, laporan gabungan dua organisasi;
- absensi kantor bersama lewat `ABC_MSA_SHARED_OFFICES`, yang tidak diperlukan lagi bila hanya ada satu organisasi.

## Paket kerja yang diusulkan

Setiap paket butuh persetujuan sendiri. Paket 2–4 mengubah model data, jadi tidak termasuk pekerjaan tampilan.

1. **Pilot satu organisasi**
   - Pilot hanya membuat organisasi "ABC". Pemilih organisasi hilang otomatis karena hanya ada satu.
   - Pasangan `ABC_MSA_SHARED_OFFICES` dihapus dari pilot.
   - Kode multi-organisasi dan tes isolasinya tetap ada, karena berfungsi sebagai pengaman, bukan fitur yang dipakai.
2. **Keuangan per badan hukum**
   - Field `legalEntity` (`abc-movement` | `yayasan-abc`) wajib diisi pada kuitansi dan kas.
   - Laporan keuangan tetap per badan hukum.
   - Laporan gabungan untuk modul lain tidak perlu lagi.
3. **Sumber dana pengadaan barang**
   - Field `fundingSource` (`hibah` | `operasional` | `donasi`).
   - Untuk hibah: `grantName` dan `grantYear`.
   - Filter sumber dana di inventaris dan di laporan.
   - Hubungan dengan kategori donatur (P5) perlu diperiksa agar tidak dobel.
4. **Jenis materi pelayanan**
   - Field `contentType` (`kristen` | `umum`) pada Pelayanan.
   - Filter jenis materi di kalender, rekap dan laporan.

## Hal yang belum diputuskan

- Data produksi lama bila ada: pemetaan dua organisasi menjadi satu adalah migrasi data dan menunggu pengguna.
- Nama tampilan organisasi tunggal: "ABC" atau nama lain.

## Sudah dikerjakan: titik kantor hanya Superadmin dan Supervisor (18 Des 2026)

- **Keputusan pengguna:** titik kantor hanya bisa diatur oleh Superadmin dan Supervisor. Staf absen dengan mencocokkan lokasinya ke titik kantor. Pencocokan radius dan akurasi sudah dilakukan di server.
- **Perubahan di `backend/msa-authz.mjs`:**
  - `office:sites:manage` dihapus dari role Pengelola organisasi (`org-manager`) dan ditambahkan ke role Supervisor.
  - Superadmin platform tidak berubah.
  - Role kustom tetap bisa diberi izin ini oleh Superadmin.
  - Penghapusan koordinat mentah (retention purge) juga memakai izin ini, jadi sekarang dilakukan oleh Supervisor.
- **Tes:**
  - `msa-office-attendance.test.mjs` sekarang memeriksa bahwa `org-manager` ditolak 403 dan Supervisor bisa membuat titik.
  - Di `msa-office-ui.mjs`, akun yang menambah titik kini berperan Supervisor.
- **Validasi:**
  - Check lulus untuk 355 file, dan unit 469/469 lulus.
  - Tes emulator lulus: office-attendance 1/1, office-ui 1/1, roles 1/1 dan authz-acceptance 6/6.

## Sudah dikerjakan: Paket 1, pilot satu organisasi (18 Des 2026)

- **Fixture:** `seedStage8Fixture` dan `seedCalendarFixture` (`tests/fixtures/`) mendapat opsi `single`.
  - Pilot memakai `single:true`, sehingga hanya ada satu organisasi "ABC Movement" (`fictional-abc-movement`).
  - Ketiga program dan kedua Pelayanan contoh masuk ke organisasi itu.
  - Tes lain tetap memakai dua organisasi untuk memeriksa isolasi.
- **Pilot (`local-auth-pilot.mjs`):**
  - Grant event dan role absensi kantor hanya untuk satu organisasi.
  - `ABC_MSA_SHARED_OFFICES` tidak diisi lagi.
- **Hasil:** pemilih organisasi tidak tampil, karena hanya ada satu organisasi (`msa-session.js` hanya menampilkannya bila jumlahnya lebih dari satu).
- **Tes:**
  - `tests/auth-pilot.test.mjs` memeriksa bahwa pasangan shared office tidak ada.
  - `tests/msa-portal-browser.mjs`: keadaan "Belum ada program" kini diuji pada organisasi tunggal. Sebelumnya tes berpindah ke Yayasan.
- **Validasi:**
  - Check lulus untuk 355 file, dan unit 469/469 lulus.
  - Tes portal: `owner` 186 s, `pic` 155 s, `auth` 103 s. Masing-masing 1/1.
- **Masih terbuka:** nama tampilan organisasi masih "ABC Movement" dan menunggu keputusan pengguna.

## Sudah dikerjakan: Paket 3, sumber dana pengadaan barang (18 Des 2026)

- **Flag:** `ABC_MSA_INVENTORY_FUNDING`, mati secara default dan belum dinyalakan di pilot.
- **Bentuk data:** `funding` = `{source}`, dengan `source` salah satu dari `hibah`, `operasional` atau `donasi`. Untuk `hibah`, wajib ada juga `grantName` (1–80 karakter) dan `grantYear` (2000 sampai tahun berjalan, zona Jakarta). Validasinya ada di `backend/msa-inventory-funding.mjs`.
- **Tempat dicatat:**
  - Barang masuk yang dibeli, yaitu stok `direction:'in'` dengan `acquisitionSource:'purchased'`.
  - Pendaftaran unit aset (peralatan per unit, misalnya proyektor atau laptop), karena unit tidak lewat pergerakan stok.
  - Barang yang disumbangkan langsung tetap memakai `donated` dengan kategori donor P5. Arti `donasi` di sini adalah barang yang dibeli dengan uang donasi, jadi keduanya tidak dobel.
- **Laporan:** laporan inventaris organisasi menghitung jumlah barang yang dibeli per sumber dana. Pembelian lama tanpa field ini dihitung sebagai "tidak dicatat".
- **UI (`msa-inventory.js`):**
  - Pilihan sumber dana tampil hanya bila server melaporkan `fundingSources`.
  - Field nama program dan tahun hanya aktif untuk Hibah. Pada form barang masuk, field itu juga hanya aktif bila sumbernya Dibeli.
  - Unit dan riwayat stok menampilkan "Dana: …".
- **Review Codex (read-only):** menemukan 4 defect, semuanya sudah diperbaiki.
  - Request lama yang dikirim ulang dengan `requestId` sama kini tidak mendapat 409 lagi, karena fingerprint hanya memuat `funding` bila field itu dikirim.
  - Urutan properti `funding` tidak lagi memengaruhi fingerprint.
  - Input hibah yang tersembunyi atau berisi nilai lama kini di-`disabled`, jadi tidak lagi memblokir submit.
- **Kontrak yang berubah:**
  - Response ledger stok dan response stok per lokasi mendapat `fundingSources` (boolean). Tes diubah dengan catatan old → new.
  - Movement dan unit mendapat `funding` bila diisi.
- **Validasi:**
  - Check lulus untuk 356 file, dan unit 469/469 lulus.
  - Tes emulator `msa-inventory-stock` 5/5, `msa-inventory-units` 3/3 dan `msa-org-reports` 3/3 lulus.
  - Tes browser `msa-inventory-ui` untuk 3J-1 dan K49 lulus 2/2.
- **Belum dikerjakan:**
  - Filter daftar unit menurut sumber dana.
  - Rincian laporan per program hibah.
  - Menyalakan flag di pilot.

## Sudah dikerjakan: Paket 2, keuangan per badan hukum (18 Des 2026)

- **Flag:** `ABC_MSA_FINANCE_ENTITIES`, mati secara default dan tidak dinyalakan di pilot.
- **Bentuk data:** `legalEntity` = `abc-movement` | `yayasan-abc`. Validasi ada di `backend/msa-finance-entities.mjs`.
  - Saat flag mati, field ini ditolak.
  - Saat flag menyala, field ini wajib pada nota (buat dan ubah) dan pada dana kas baru.
  - Badan hukum dana kas tidak bisa diubah setelah dana dibuat.
- **Aturan bayar:** nota hanya bisa dibayar dari dana kas dengan badan hukum yang sama. Aturan ini berlaku walau flag mati; data lama tanpa badan hukum tetap saling cocok.
- **Laporan:** saat flag menyala, laporan organisasi bulanan memberi `byEntity` untuk nota dan kas. Data lama masuk ke "Badan hukum belum dicatat".
  - UI laporan lalu hanya menampilkan blok per badan hukum, tanpa angka gabungan.
  - XLSX ikut berisi blok per badan hukum, karena ekspornya membaca DOM.
- **UI (`msa-finance.js`):**
  - Pilihan "Badan hukum" tampil di form nota dan form dana kas hanya bila server melaporkan `legalEntities:true`.
  - Kartu nota dan kartu dana menampilkan nama badan hukumnya.
  - Daftar nota yang bisa dibayar dari sebuah dana kas hanya berisi nota dari badan hukum yang sama.
- **Review Codex (read-only):** menemukan 2 defect, keduanya sudah diperbaiki.
  - Request yang dikirim ulang setelah flag berubah kini tetap di-replay, karena validasi badan hukum dijalankan setelah pemeriksaan replay.
  - Daftar nota untuk pembayaran kini memuat semua halaman sebelum disaring.
- **Kontrak yang berubah:**
  - Response daftar nota dan daftar dana kas mendapat `legalEntities` (boolean).
  - Nota dan dana kas mendapat `legalEntity` bila diisi.
  - Laporan nota dan kas mendapat `byEntity` bila flag menyala.
  - Tes `msa-finance-ui` kini berjalan dengan flag menyala (old → new: flag ditambahkan, badan hukum dipilih di form).
- **Validasi:**
  - Check lulus untuk 357 file, dan unit 469/469 lulus.
  - Tes emulator `msa-finance-cash` 3/3, `msa-finance-receipts` 2/2 dan `msa-org-reports` 3/3 lulus.
  - Tes browser `msa-finance-ui` 1/1 dan `msa-reports-ui` 1/1 lulus.
- **Belum dikerjakan:** filter daftar nota per badan hukum.

## Paket 4 — jenis materi Pelayanan (Kristen/umum)

- **Status:** selesai di balik flag `ABC_MSA_EVENT_CONTENT_TYPE` (mati). Menyalakannya di pilot menunggu Ofler.
- **Bentuk data:** `contentType` = `kristen` | `umum` | `null` pada `msaServiceEvents`, field opsional seperti tema.
  - Saat flag mati, field dan filter `contentType` ditolak (400), dan response tidak memuatnya.
  - `''` atau `null` mengosongkan nilai. Pelayanan lama tanpa field ini tetap valid.
- **API:** `/options` memberi `contentTypes` bila flag menyala. Daftar Pelayanan menerima filter `?contentType=kristen|umum|` (kosong = belum dipilih).
- **Rekap dan laporan:**
  - Baris rekap riwayat mendapat `contentType`.
  - Laporan organisasi bulanan mendapat `services.byContentType`. Pelayanan tanpa jenis materi dan data impor masuk ke "Belum dipilih".
- **UI:**
  - `msa-events`: pilihan "Jenis materi" di form tambahan, filter "Jenis materi" di daftar, dan baris di detail. Semuanya tampil hanya bila server memberi `contentTypes`.
  - `msa-reports`: blok "Per jenis materi" di kartu Pelayanan.
- **Review Codex (read-only):** 1 temuan Medium, dicatat sebagai batasan.
  - Saat penjadwalan seri (9B2) aktif, form Pelayanan baru langsung masuk ke pratinjau seri tanpa field tambahan. Jenis materi baru bisa diisi lewat edit setelah Pelayanan dibuat, sama seperti tema dan mitra.
  - Menambahkannya ke pembuatan seri butuh perubahan backend seri, jadi dicatat sebagai paket lanjutan.
- **Kontrak yang berubah:**
  - Kontrak tambahan: `contentType` pada Pelayanan, filter daftar, `contentTypes` pada options, dan `byContentType` pada laporan.
  - Tes `msa-event-groups-ui` kini juga menyalakan `ABC_MSA_EVENT_CONTENT_TYPE` dan memeriksa filter (old → new: flag ditambahkan).
  - Tes `msa-org-reports` memberi satu Pelayanan `contentType:'kristen'`.
- **Validasi:**
  - Check lulus untuk 358 file, dan unit 469/469 lulus.
  - Tes emulator `msa-event-content-type` 2/2 (baru), `msa-org-reports` 3/3, `msa-event-groups` 2/2 dan `msa-recap` 1/1 lulus.
  - Tes browser `msa-event-groups-ui` 1/1 dan `msa-stage9a-ui` 1/1 lulus, keduanya dengan `STAGE9B1`/`9B2` mati sesuai desain tes. `msa-reports-ui` 1/1 dan `msa-recap-ui` 1/1 juga lulus.
- **Catatan:** `msa-stage9a-ui` menulis ulang `screenshots/msa-stage9a-*.png`. Berkas itu memang hasil tes tersebut, sudah untracked sebelum sesi ini, dan tidak di-commit.

### Paket 4b — jenis materi saat membuat seri (18 Des 2026)

- Menutup temuan Codex di atas. Jadwal seri (`/api/stage9b2/.../preview` dan `/series/...`) kini menerima `contentType` opsional yang disalin ke setiap Pelayanan dalam seri. Field ini divalidasi oleh `eventInput`, jadi tetap ditolak saat flag mati.
- UI: pilihan "Jenis materi" dipindah dari bagian informasi tambahan ke field utama form, sehingga tampil di jalur draf maupun seri. Nilai hanya dikirim bila dipilih (buat) atau berubah (edit).
- Review Codex kedua: tidak ada temuan.
- Validasi:
  - Check lulus untuk 358 file, dan unit 469/469 lulus.
  - Tes emulator `msa-event-content-type` 3/3 (ditambah tes seri) dan `msa-stage9b2` 11/11 lulus.
  - Tes browser `msa-stage9b2-ui`, `msa-stage9a-ui` dan `msa-event-groups-ui` lulus, masing-masing 1/1.
  - Catatan: tes `msa-stage9a*`, `msa-stage9b2.test` dan `msa-event-groups-ui` mengharapkan `STAGE9B1`/`9B2` mati di environment. Kegagalan saat flag itu menyala berasal dari environment, bukan dari perubahan kode.

## Keputusan yang menunggu Ofler (18 Des 2026, malam)

| ID | Hal | Rekomendasi | Alasan menunggu |
| --- | --- | --- | --- |
| O1 | Nama tampilan organisasi tunggal (sekarang "ABC Movement") | Pakai nama yang dipakai staf sehari-hari. Badan hukum tetap terlihat di modul keuangan. | Keputusan nama hanya bisa diambil Ofler |
| O2 | Menyalakan `ABC_MSA_FINANCE_ENTITIES`, `ABC_MSA_INVENTORY_FUNDING` dan `ABC_MSA_EVENT_CONTENT_TYPE` di pilot | Nyalakan ketiganya bersamaan di pilot, lalu uji manual satu bulan contoh | Menyalakan flag di pilot menunggu Ofler |
| O3 | Filter daftar nota per badan hukum | Filter badan hukum saja, tanpa digabung dengan filter status. Kalau keduanya digabung, Firestore butuh composite index baru di produksi. | Index produksi menunggu Ofler |
| O4 | Data lama tanpa badan hukum, sumber dana atau jenis materi | Biarkan "belum dicatat" dan isi lewat edit, tanpa migrasi otomatis | Migrasi data menunggu Ofler |

### Paket 4c — filter jenis materi di kalender dan rekap (18 Des 2026, malam)

- **Celah yang ditutup:** rencana Paket 4 meminta filter jenis materi di kalender, rekap dan laporan. Sebelumnya yang sudah ada baru filter di daftar Kelola dan rincian di laporan.
- **Rekap riwayat:** `GET …/recap?contentType=kristen|umum|` (kosong = belum dipilih, termasuk baris impor). `filters.contentTypes` hanya ada bila flag menyala. Filter ini juga berlaku untuk ekspor XLSX. Format kolom workbook standar (2H) tidak diubah.
  - UI `msa-recap.js`: pilihan "Jenis materi" di form filter dan baris "Jenis materi" di detail kartu.
- **Kalender (9B1):** `GET /api/stage9b1/calendar?contentType=…`. Catalog memberi `contentTypes` bila flag menyala.
  - Filter dijalankan di memori pada baris yang sudah dibaca, bukan sebagai `where` Firestore. Query `where` pada field ini butuh composite index produksi baru, dan index produksi menunggu Ofler.
  - Batas 200 pelayanan tetap dihitung sebelum filter.
  - UI: pilihan "Jenis materi" di sheet filter kalender, ditambah chip filternya.
- **Saat flag mati:** semua filter `contentType` ditolak (400), dan catalog serta rekap tidak memuat `contentTypes`.
- **Tes baru:**
  - `msa-event-content-type` naik menjadi 4 tes (ditambah tes kalender).
  - `msa-recap.test` mendapat assert filter dengan flag menyala dan mati.
  - Unit `tests/msa-calendar.test.mjs` mendapat tes `calendarFilter`.
- **Validasi:**
  - Check lulus untuk 358 file. Unit 469/469 lulus, dan `msa-calendar` 4/4 setelah tes baru.
  - Tes emulator `msa-event-content-type` 4/4, `msa-recap` 1/1 dan `msa-stage9b1` 11/11 lulus.
  - Tes browser `msa-stage9b1-ui` 2/2, `msa-stage9b2-ui` 1/1, `msa-event-groups-ui` 1/1 dan `msa-recap-ui` 1/1 lulus.
- **Review:** tanpa Codex, karena perubahan ini hanya filter baca tanpa jalur tulis, dan kuota dua review untuk Paket 4 sudah terpakai. Diff dibaca sendiri oleh orkestrator.

### Spesifikasi laporan aktivitas organisasi (SPEC-5A)

- `docs/msa-plan/SPEC-5A-laporan-aktivitas-DRAF.md`: status diperbarui menjadi "BUILT behind flags, test scope only", ditambah §13 (satu organisasi, `byEntity`, `byContentType`, `funding`, mode Gabungan, privasi). Commit `ea39516`.

## Audit hardening paket baru (18 Des 2026, malam)

Lingkup audit: authorization dan data integrity Paket 2, 3 dan 4. Pemeriksaannya meliputi transisi status, pengecekan flag, replay idempotency, proyeksi field ke peran baca, dan kebutuhan index.

- **Temuan 1 (diperbaiki): nota lama bisa terjebak tidak terbayar.**
  - Masalah: saat `ABC_MSA_FINANCE_ENTITIES` menyala, nota tanpa badan hukum masih bisa diteruskan dan disetujui. Nota yang sudah disetujui tidak bisa diedit, dan dana kas baru wajib punya badan hukum. Akibatnya nota itu hanya bisa dibayar dari dana lama tanpa badan hukum.
  - Perbaikan: saat flag menyala, `forward` dan `approve` menolak nota tanpa badan hukum (409). Peninjau meminta kelengkapan data, lalu pembeli mengedit nota dan memilih badan hukum. Nota yang sudah `pending_verification` sebelum flag menyala masih bisa ditolak.
  - Tes: `msa-finance-cash` Paket 2 sekarang mencakup jalur pemulihan (request-info → edit dengan badan hukum → forward → approve → payout) dan pengaman di approve plus reject.
  - Review Codex: tidak ada bug.
- **Temuan 2 (diperiksa, aman):**
  - Badan hukum nota tidak bisa diubah setelah disetujui, karena edit hanya berlaku di `submitted`/`missing_info`.
  - Badan hukum dana kas hanya diterima saat dana dibuat.
  - Field enum baru (`contentType`, `funding`, `legalEntity`) tidak memuat data pribadi.
  - Laporan untuk Pemimpin tetap berupa hitungan saja.
- **Temuan 3 (dicatat, butuh keputusan): filter unit menurut sumber dana.** Daftar unit dipaginasi lewat query Firestore. Filter `funding.source` di query butuh composite index produksi, sedangkan filter di memori menghasilkan halaman yang tidak penuh. Ini masuk keputusan O6.
- **Validasi:**
  - Check lulus untuk 358 file, dan unit 470/470 lulus.
  - Tes emulator `msa-finance-cash` 3/3 dan `msa-finance-receipts` 2/2 lulus.
  - Tes browser `msa-finance-ui` 1/1 lulus.

### Keputusan tambahan yang menunggu Ofler

| ID | Hal | Rekomendasi | Alasan menunggu |
| --- | --- | --- | --- |
| O5 | Nota tanpa badan hukum yang sudah disetujui sebelum flag menyala hanya bisa dibayar dari dana lama tanpa badan hukum | Sebelum flag menyala, bayar dulu semua nota yang sudah disetujui. Pilihan lain: koreksi badan hukum oleh Admin dengan jejak perubahan. | Koreksi data keuangan lama sama dengan migrasi data |
| O6 | Filter daftar unit aset menurut sumber dana (misalnya semua peralatan dari hibah) | Tambahkan composite index `inventoryUnits(funding.source, itemId, __name__)` saat deploy, atau sajikan sebagai rincian di laporan inventaris tanpa index | Index produksi menunggu Ofler |

### Audit UI/UX jenis materi dan tes Chrome baru

- Tes baru `tests/emulator/msa-event-content-type-ui.mjs` berjalan pada lebar 360 px dengan flag menyala. Cakupannya:
  - Pilihan "Jenis materi" tampil di form Pelayanan baru, kosong secara default, dan tingginya ≥44 px.
  - Pilihan Kristen tersimpan, dan detail menampilkan "Jenis materi Kristen".
  - Filter "Umum" menyembunyikan Pelayanan Kristen.
  - Tidak ada overflow horizontal di form dan daftar, dan tidak ada error halaman.
  - Hasil: lulus 1/1, sekitar 15 detik.
- Status tanpa warna: jenis materi ditulis sebagai teks ("Kristen", "Umum", "Belum dipilih"), bukan hanya warna.
- Belum dikerjakan (bukan temuan, hanya usulan): chip jenis materi di kartu daftar Pelayanan. Saat ini jenis materi hanya tampil di detail. Usulan ini perlu dicek dulu dengan desain kartu (`serviceCardHtml`) supaya kartu tidak terlalu padat di 360 px.

## Titik lanjut (18 Des 2026, malam)

- Commit terakhir ada di `origin/development`. Working tree bersih, kecuali `.claude/launch.json` dan `screenshots/msa-stage9a-*.png` milik pihak lain atau hasil tes.
- Semua paket di rencana ini sudah selesai di balik flag. Keputusan yang menunggu: O1–O6.
- Pekerjaan berikutnya yang tidak terblokir:
  - Chip jenis materi di kartu, setelah dicek dengan desain kartu.
  - Rincian laporan inventaris per program hibah (alternatif O6 tanpa index).
- Sudah ditambahkan setelah titik ini: tes replay nota lintas flag. Nota yang dikirim saat flag mati tetap di-replay setelah flag menyala, lalu muncul di laporan sebagai `unrecorded` dengan status menunggu. `msa-finance-cash` lulus 3/3.

## Lanjutan 19 Des 2026

- **Rincian laporan inventaris per program hibah** (pengganti O6 tanpa index):
  - Saat `ABC_MSA_INVENTORY_FUNDING` menyala, `inventory.byUnit[].grants` berisi jumlah barang yang dibeli per program hibah, dengan kunci `'<tahun> · <nama program>'`.
  - UI laporan menampilkan baris "Hibah 2025 · …" per satuan. Mode Gabungan ikut menjumlahkannya lewat `plus()`, dan XLSX ikut karena membaca DOM.
  - Nama program hibah adalah nama program, bukan data orang.
  - Dengan ini O6 bisa ditutup tanpa index. Filter daftar unit tetap butuh index bila nanti diminta.
- **Jenis materi di kartu Pelayanan** (`serviceCardHtml` di `msa-session.js`):
  - Kartu menampilkan baris teks "Materi Kristen" atau "Materi umum" dengan ikon buku, bukan badge berwarna, supaya tidak terbaca sebagai status.
  - Baris ini hanya muncul bila response memuat `contentType`, yaitu saat flag menyala. Kartu yang sama dipakai di Kelola, kalender dan beranda.
- **Tes:**
  - `msa-inventory-stock` Paket 3 diperluas dengan dua program hibah.
  - `msa-event-content-type-ui` mengecek teks "Materi umum" di kartu.
- **Validasi:**
  - Check lulus untuk 359 file, dan unit 470/470 lulus.
  - Tes emulator `msa-inventory-stock` 5/5 lulus.
  - Tes browser `msa-event-content-type-ui` 1/1, `msa-stage9a-ui` 1/1, `msa-event-groups-ui` 1/1, `msa-stage9b1-ui` 2/2, `msa-stage9b2-ui` 1/1 dan `msa-reports-ui` 1/1 lulus.
- **Pilot** dinyalakan ulang (tab terminal c5), karena emulator sudah mati sejak semalam. Kata sandi akun pilot perlu ditetapkan lagi lewat "Bantuan akses lokal → Penyiapan akun".
