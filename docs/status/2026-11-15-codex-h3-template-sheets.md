# H3 — skema Sheets, template v2 dan generator XLSX

Agen: Codex · Branch: development · Basis: `80e60bd745f9220c0da5f7a1b638d61888464bee` · Tanggal selesai: 15 November 2026 (WIB; mulai 14 November).
Status: IMPLEMENTED untuk template interim; verifikasi cetak fisik/Excel masih terbatas · Produksi MSA: NO-GO (tidak diubah).

## Ringkasan

T1 dikerjakan terlebih dahulu sebagai kamus bersama, kemudian tiga template kosong v2 dibuat di folder Drive **MSA Template**, diikuti perluasan penulis/generator XLSX tanpa dependensi baru. Tidak ada migrasi data H2, perubahan workbook v1/contoh terisi, izin berbagi, autentikasi, API, database atau absensi operasional.

## Hasil Drive

| Template | URL | Tab |
|---|---|---|
| Perencanaan v2 | https://docs.google.com/spreadsheets/d/16_dSvPLapWx1JmqtLIzJGXoLf-MtTyYFbHTMWVTc7Z8/edit | 9; DAFTAR tersembunyi |
| Riwayat v2 | https://docs.google.com/spreadsheets/d/15ye0EoTgwB2AI0iH4K53dtTSb0xhP_xnc7Ajt5FZmwM/edit | 7; DAFTAR tersembunyi |
| Absensi Anak v2 | https://docs.google.com/spreadsheets/d/14bDAQR7GJ3uD78JgevigeezDq32E1H5eFAfKqA6Z9HY/edit | 11; DAFTAR dan PEMERIKSAAN tersembunyi |

Koneksi Drive berhasil diperiksa. Ketiganya adalah salinan baru dari **template perencanaan kosong**, kemudian tab disesuaikan; sumber Riwayat/Absensi yang berisi data operasional tidak disalin agar tidak memigrasikan data tanpa permintaan pengguna. Metadata `msa-format` masing-masing `planning-v2`, `riwayat-v2`, `absensi-v2`; `msa-schema=sheets-v1`, locale `in_ID`, zona `Asia/Jakarta`. Metadata dibaca ulang melalui probe pencarian tanpa kecocokan (tidak mengubah sel).

- **T2:** ID event literal sebagai pengait utama, URL workbook opsional diisi sekali; tanpa Apps Script. RUNDOWN menyediakan 1.000 butir. Detail program mencakup cerita/jenis kegiatan dan rujukan nama/PIC gereja dari isian mitra. Petunjuk cetak FIELD, contoh visual berbentuk baris teks, catatan terbungkus, pilihan DAFTAR terbuka, pemeriksaan header internal dan header Riwayat tujuan di REKAP.
- **T3:** Jam mulai numerik + Keterangan jam teks; penanda dan tampilan Perlu dilengkapi; aturan Lokasi; dropdown Organisasi/Program ketat, peserta bilangan bulat nonnegatif, peringatan ID event dan tanggal+mitra duplikat. Rekap Tahunan dengan organisasi opsional dan grafik; daftar program mengikuti DAFTAR sampai baris 1.000. Rekap per Program lintas tahun serta Mitra (tautan) dipertahankan. Rekap Natal menghitung pasangan gereja/periode yang diisi di A:B, sehingga pelayanan berulang dapat dibandingkan lintas periode.
- **T4:** 104 kolom sesi kosong per lokasi, baris ID sesi di atas tanggal, register SESI berisi pengaitan event/namespace/sekolah/kelompok, tanggal/alasan nonaktif tanpa penghapusan histori. Penyebut % hadir menghitung sesi ber-ID dan bertanggal, termasuk sesi nol hadir. Perlu dicek memakai FILTER dinamis atas helper tersembunyi; bukan filter baris statis. Peringatan tanggal H2 dan daftar kasus yang diberikan pengguna tetap berada di workbook Drive; tidak ada penggabungan/koreksi data. Petunjuk privasi membatasi akses kepada admin berwenang, tanpa mengubah sharing.
- Gaya Sheets: Arial 10, header navy, rumus abu-abu, pilihan kuning, banding, freeze dan proteksi `warningOnly`. Conditional formatting menjaga warna rumus/pilihan tetap terbaca di atas banding. Proteksi ini bukan kontrol akses.

## Perubahan per berkas

- `docs/msa-plan/schema-sheets-v1.md`: ID field, label, tipe, kewajiban, nilai, sumber input/rumus, padanan konsep MSA §4; identitas, periode, privasi, kapasitas dan kompatibilitas.
- `backend/msa-sheet-templates.mjs`: spesifikasi bersama dan `buildMsaTemplate(kind)` untuk planning/history/attendance; template kosong, tanpa data anak/ID kasus anak operasional.
- `xlsx.js`: banyak sheet, relasi ZIP dan jumlah bagian dinamis, angka/tanggal/boolean, formula eksplisit, format angka, defined names/dropdown, freeze, lebar kolom, merge, hidden sheet, A4/print area/header berulang. String yang tampak seperti formula tetap literal. FILTER/TEXTJOIN memakai nama kompatibilitas OOXML.
- `generate-msa-templates.mjs`: CLI `node generate-msa-templates.mjs DIREKTORI_KELUARAN`, menghasilkan tiga workbook; `flag: wx` menolak penimpaan berkas yang sudah ada.
- `tests/msa-sheet-templates.test.mjs`: XML/ZIP seluruh template, tipe/formula, kontrak header, kapasitas, freeze/cetak, penolakan input tidak valid, CLI tidak menimpa, serta larangan ID kasus anak operasional pada spesifikasi.
- `tests/prototype.test.mjs`: assertion jumlah bagian ZIP satu sheet 5 → 6 karena `styles.xml`; pemeriksaan CRC/direktori/literal tetap dipertahankan.
- Laporan ini.

`backend/msa-xlsx.mjs`, `backend/workbook-xml.mjs`, `xlsx-reader.js` dan tes importer dibaca tetapi tidak diubah. Tidak ada dependensi baru.

## Kontrak yang berubah

- `buildWorkbook(rows, {sheetName})` tetap didukung; opsi tambahan `sheets` dan `definedNames`. Angka/boolean/Date sekarang dapat diserialisasi sebagai tipe native; ID teks tetap teks. Formula hanya melalui objek `{formula: '...'}`. Ekspor siswa/absensi lama tetap melewati sanitasi `safeCell`; importer siswa tetap menolak formula dan hanya membaca sheet pertama.
- Kontrak **v2 saja**: A:U tetap pada posisi lama; B Jam (teks) → Jam mulai (waktu), V = Keterangan jam, W = ID sesi. `REKAP!A17:W18` identik dengan `Riwayat!A1:W`. Kolom hitung v2 X Tahun, Y Hari, Z Total peserta, AA Perlu dicek, AB Mitra (tautan). V1 tidak diubah.
- Matriks v2: baris 3 ID sesi, 4 jumlah hadir, 5 header/tanggal, data mulai baris 6; G/H adalah tanggal/alasan nonaktif, sesi I:DH. Kontrak v1 tidak dimigrasikan.
- Tidak ada perubahan endpoint, atribut UI aplikasi, model tersimpan, izin atau ID operasional. Entitas baru dalam kamus tetap rancangan konseptual, bukan koleksi/API yang telah dibuat.

## Verifikasi aktual

- `npm.cmd run check`: **257 JS/MJS** lolos pemeriksaan sintaks dan import lokal (tidak ada compiler TypeScript).
- `npm.cmd test`: **327/327 lulus**, tanpa skip/gagal. Setelah penyesuaian template terakhir, tes terarah dijalankan ulang: `node --test tests/msa-sheet-templates.test.mjs tests/msa-xlsx.test.mjs tests/prototype.test.mjs` **11/11 lulus**.
- CLI dijalankan; ketiga keluaran kosong dapat dibaca `openpyxl` 3.1.5 dan lolos `ZipFile.testzip()`. Jumlah sheet 9/7/11. A4 (`paperSize=9`), landscape, freeze A7, print area A1:E40 dan header berulang 1:6 terbaca benar. Ini pemeriksaan struktur, bukan evaluasi rumus oleh Excel.
- Seluruh area spesifikasi Sheets dipindai melalui `effectiveValue.errorValue`: Perencanaan 9 tab dan Absensi 11 tab tanpa galat; Riwayat dipindai ulang sesudah tambahan terakhir, **7 tab tanpa galat**. Tidak hanya memakai IFERROR sebagai bukti.
- Uji live dengan **fixture fiktif**, lalu seluruh input fixture dibersihkan kembali:
  - Januari 2027 → `Natal 2026`; 09:00 + total 45 menit → 09:45. Butir pada baris 85 dan 1004 muncul benar di FIELD (09:15–09:35 dan 09:35–09:45).
  - Header tujuan cocok → `Cocok`; satu header berbeda → peringatan; sesudah dibersihkan kembali → `Belum diperiksa`.
  - Dua baris tanggal+mitra sama diberi peringatan; baris tanpa tanggal muncul pada Perlu dilengkapi; peserta nol tetap numerik nol. Rekap tahunan membedakan baris bertanggal dari baris tanpa tanggal.
  - Pilihan Program baru pada **DAFTAR baris 50** masuk otomatis ke Rekap Tahunan dan Rekap per Program: satu event, tujuh peserta. Tautan mitra efektif menuju URL fixture yang diisi. Fixture kemudian dihapus dari template.
  - Dua sesi, satu dengan nol hadir: jumlah sesi 2, total hadir 1, rata-rata 0,5; anak hadir sekali = 50%. Centang pada kolom tanpa tanggal/ID tidak ikut total. Nama sama, nonaktif tanpa tanggal/alasan, dan tanggal lahir di masa depan muncul pada Perlu dicek dinamis.
- Pemeriksaan visual pada Google-rendered Sheets di Edge mencakup tab terlihat, keadaan kosong, checkbox, warna dan grafik. Judul tabel yang terbungkus sempit diperbaiki dengan merge. Grafik dipindah ke kanan tabel agar penambahan program tidak tertutup. Satu batch observasi browser timeout; pengamatan matriks/rekap kemudian diulang dalam batch lebih kecil.
- `git diff --check` lulus. Tidak ada commit/staging/push/deploy.

## Batas dan keputusan terbuka

1. **Peralihan v1 → v2 dan pemindahan data belum dilakukan**; menunggu permintaan pengguna. Tahun/tanggal/kategori program serta dugaan duplikat H2 belum dikonfirmasi, tidak diputuskan oleh template ini.
2. **Cetak fisik/pratinjau A4 di Excel belum diuji.** FIELD XLSX berawal A1:E40 (34 baris kegiatan); pengguna perlu memperluas Print Area untuk rundown lebih panjang. Google Sheets menyimpan petunjuk cetak manual karena pengaturan itu tidak diekspos API; tidak diklaim telah dipasang otomatis.
3. XLSX tidak mengevaluasi rumus, tidak menyimpan grafik Sheets atau checkbox native modern. Checkbox menggunakan fallback boolean/validasi TRUE/FALSE; FILTER memerlukan Excel dengan dynamic arrays. Perhitungan diverifikasi di Sheets, struktur file diverifikasi terpisah; hasil render/perhitungan di Excel desktop masih perlu ditinjau.
4. Kapasitas siap pakai: 1.000 butir/event, 300 anak per lokasi, 104 sesi per lokasi. Perluasan di luar kapasitas memerlukan penyalinan struktur/rumus dan pelebaran rentang ringkasan; bukan janji ekspansi tanpa batas. Dropdown Sheets memakai kolom DAFTAR terbuka, XLSX defined names sampai baris 1.000.
5. ID event/sesi didaftarkan manual sekali; pencocokan lintas berkas tidak memakai IMPORTRANGE atau Apps Script. Header **tujuan** baru diverifikasi setelah admin menempelkan header Riwayat aktual ke REKAP A21:W21. Pemetaan sesi legacy ke event tetap memerlukan verifikasi berizin.
6. Nama sama hanya indikator; nama mirip dan kasus H2 tetap diperiksa manual. Rasio hadir memakai semua sesi matriks, bukan masa aktif individual. Kosong/FALSE tidak membedakan alpa, izin, sakit atau belum ditandai.
7. Belum diuji: Excel desktop/dynamic array lintas versi, cetak fisik, ponsel, screen reader dan pemakaian data operasional. Tidak ada gate produksi yang berubah.

## Kebutuhan integrasi

- `sw.js`: tidak ada di root workspace saat diperiksa; tidak dibuat/diubah.
- Modul baru pada `server.mjs`: **tidak**; generator berjalan melalui CLI/ekspor fungsi, belum dipasang ke UI/endpoint. Tidak ada aktivasi Fase 1/2 atau proyeksi Sheets produksi.
- `PROJECT_STATUS.md`: tidak disunting. Usulan entri integrator: “H3: kamus sheets-v1, tiga template v2 kosong dan generator XLSX multi-sheet; 327/327 tes, migrasi v1 serta verifikasi cetak/Excel operasional belum dilakukan.”

## Serah terima

- Penulis Codex selesai; tidak ada worker atau proses aplikasi latar belakang yang ditinggalkan. Giliran dapat diserahkan kepada agen yang ditunjuk pengguna; review independen tidak diluncurkan otomatis.
- Baseline `80e60bd745f9220c0da5f7a1b638d61888464bee`, branch tetap `development`. Lingkup Git hanya tujuh berkas pada daftar perubahan; XLSX uji berada di direktori artefak lokal di luar repo.
- Perubahan lokal sebelumnya tetap dipertahankan: AGENTS, MASTER_BRIEF, MSA_ACCOUNT_ARCHITECTURE, MSA_PRODUCT_VISION, PROJECT_STATUS, README, brief/prompt/ADR di `docs/msa-plan/` dan laporan Claude 14 November. Jangan stage seluruh direktori yang memuat pekerjaan bersama.
- Saat klaim Claude untuk ADR-001 terlihat aktif, penulisan repo ditahan dan pekerjaan Drive diteruskan. Penulisan repo dilanjutkan setelah snapshot koordinasi tidak lagi memuat klaim Claude. Tidak ada klaim/state koordinasi yang dihapus/disunting.
- Konteks handoff diperiksa terhadap empat pesan relevan sesi Claude `ad01d4ab-cd14-456f-afcd-ac6614d2345c` melalui shared-conversation-history; hanya mendukung batas berhentinya migrasi, bukan izin baru.
- Penerima membaca ulang laporan, diff dan berkas terbaru. Langkah berikutnya: tinjau template, konfirmasi keputusan H2, uji cetak/Excel, lalu putuskan peralihan data secara terpisah.

## Usulan commit

Summary: `feat(xlsx): add schema-aligned MSA v2 workbook templates`

Description:
- Define the shared Sheets schema and document v2 template contracts.
- Add typed multi-sheet XLSX output and an overwrite-safe template generator.
- Verify fictional templates, legacy exports, and workbook structure.
