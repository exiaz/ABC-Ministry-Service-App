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
