# H3 — Handoff ke Codex: perbaikan dan rancangan template Sheets MSA

Dari: Claude (orkestrator) · Untuk: Codex · Tanggal: 14 November 2026
Status: **siap diserahkan; dimulai hanya atas perintah pengguna.** Migrasi data (H2) sudah selesai; paket ini hanya menyangkut rancangan dan perbaikan template.

## 1. Baca dulu
1. `AGENTS.md` (aturan kerja, privasi data anak, siklus tugas).
2. `docs/status/2026-11-14-claude-grand-plan-msa.md` bagian Fase 2 "2H" (tujuan workbook, kolom, struktur sumber).
3. `docs/status/2026-11-14-claude-h2-jeda.md` (hasil migrasi, keputusan yang masih perlu dikonfirmasi).
4. `docs/msa-plan/prompts/H2-impor-riwayat-absensi.md` (aturan teknis locale dan gaya yang sudah dipakai).
5. Kode yang relevan untuk jalur generator: `xlsx.js`, `backend/msa-xlsx.mjs`, `backend/workbook-xml.mjs`, tes `tests/msa-xlsx.test.mjs`.

## 2. Berkas yang ada (Drive pengguna, folder "MSA Template" `1HVS0WH9REfuvotyuUcEenCuGzHbaVq9a`)
| Berkas | ID | Isi |
|---|---|---|
| MSA – Template Perencanaan Pelayanan | `1lESTEzZM9QAQ0cMVj4RodozYnkuShwr-76_7ux8Of4A` | MULAI, RINGKASAN, RUNDOWN, FIELD, TIM, KEBUTUHAN, ANGGARAN, REKAP, DAFTAR (`msa-format=planning-v1`) |
| MSA – Riwayat Pelayanan | `1zWOQTl9vE0bL3XWkKPEl2ALu5ceRioW-ycDidktSkik` | MULAI, Riwayat (154 baris), Rekap Tahunan, Rekap Natal, Rekap per Program, DAFTAR (`riwayat-v1`) |
| MSA – Absensi Anak | `1OaHQsLjMFqGQkoOYlMAmAJQDEnFkZk2duI0Q8mL88sk` | MULAI, 4 tab absen per lokasi, Rekap, Ulang Tahun (`absensi-v1`). **Berisi data anak nyata** |
| 2026-11-13 GtS SD Kertajaya IV | `1w_UupwMjyLfSm_bVnA2m2GXllenhcXCjKRiajnkIxqA` | Contoh template terisi |
| 2026-11 Pojok Ceria Taman Flora | `18aJT8aJvBANlnlSAOqQl4k85GMQOepJQQ66jEEewyTQ` | Contoh template terisi (DRAF) |

## 3. Akses
Pengguna menyatakan (14 November 2026) bahwa Codex dapat mengakses Drive dan workspace Google pengguna. Konfirmasi di awal sesi bahwa konektornya benar-benar tersedia.
- Kerjakan perbaikan langsung di Google Sheets, pada **salinan versi baru** di folder yang sama (mis. "MSA – Template Perencanaan Pelayanan v2"). Jangan mengubah berkas v1 sampai pengguna menyetujui peralihan; data Riwayat dan Absensi dipindah ke v2 hanya bila pengguna memintanya.
- Jangan mengubah izin berbagi berkas apa pun.
- Bila konektor ternyata tidak tersedia, kerjakan T1 dan T5 (kamus skema + generator XLSX) dan laporkan; penerapan ke Drive menyusul.
- **Jangan membaca atau menyalin data anak ke repo, log, fixture atau laporan.** Fixture memakai data fiktif. Berkas Absensi hanya dibuka bila perlu untuk struktur; jangan mengekspor isinya.

## 4. Tugas
### T1. Kamus skema bersama (wajib, dikerjakan pertama)
Buat `docs/msa-plan/schema-sheets-v1.md`: satu kamus field untuk ketiga workbook dan model MSA kelak (event, butir rundown, penugasan tim, kebutuhan, anggaran, sesi absensi, kehadiran). Tiap field: ID stabil (`snake_case` Inggris, mis. `service_date`), label Indonesia di sheet, tipe, wajib/opsional, nilai yang diizinkan, sumber (input/rumus), dan padanan di model MSA (`MSA_PRODUCT_VISION.md` §4). Tetapkan aturan **Periode** yang konsisten (saat ini: Natal = musim Des–Jan, GtS = tahun ajaran, lainnya = tahun) dan **ID sesi** untuk menautkan baris Riwayat ↔ kolom absensi ↔ workbook perencanaan.

### T2. Perbaikan template perencanaan (v2)
Masalah yang diketahui:
- Tautan workbook ke Riwayat diisi manual (Sheets tidak punya rumus "URL berkas ini"). Usulkan cara paling sederhana (mis. ID event yang dibuat di RINGKASAN dan dicocokkan, atau Apps Script kecil yang opsional).
- RUNDOWN dibatasi 80 baris rumus siap pakai; FIELD belum diatur untuk cetak A4 (area cetak, orientasi, ulang baris header).
- Field khusus Natal (nama gereja, PIC gereja, cerita panggung boneka) tersebar; pertimbangkan bagian "Detail program" di RINGKASAN yang berlaku untuk semua program.
- Catatan baris 2 meluap ke kanan; MULAI perlu contoh visual singkat.
- Dropdown Organisasi/Program/Segmen ada di DAFTAR; pastikan menambah pilihan tidak merusak validasi.
- Baris salin ke Riwayat (REKAP baris 18) harus tetap identik dengan kolom Riwayat; tambahkan pemeriksaan otomatis (mis. sel yang menandai bila judul kolom tidak cocok).

### T3. Perbaikan Riwayat (v2)
- Kolom Jam berformat teks bebas ("Pagi", "07.30-08.55"); usulkan pemisahan `jam_mulai` (waktu) + `keterangan_jam` (teks).
- Beberapa baris tanpa tanggal (tab sumber salinan); tambahkan penanda "perlu dilengkapi" dan tampilan khusus untuk baris tidak lengkap.
- Natal 2023–2024: Mitra dan Lokasi berisi teks sama; tetapkan aturan kapan Lokasi diisi.
- Rekap Tahunan: tambah grafik sederhana dan pilihan organisasi; Rekap Natal: tambah tabel per gereja lintas periode (pelayanan berulang).
- Validasi: Organisasi/Program ketat; peserta harus angka ≥0; peringatan duplikat tanggal+mitra.

### T4. Perbaikan Absensi (v2)
- Tidak ada ID sesi dan tautan ke Riwayat; tambahkan baris ID sesi di atas kolom tanggal.
- Menambah tanggal baru harus mudah (kolom tanggal kosong siap pakai, atau tombol/makro opsional); saat ini lebar 52 kolom.
- Status "Tidak aktif" belum pernah diisi; sediakan alur sederhana (anak pindah/berhenti) tanpa menghapus riwayat.
- Kolom Oktober 2025 Bulak memakai tanggal penanda 01/10; Pacar Keling tanggal Kamis vs rundown Jumat: tampilkan peringatan, jangan ubah data tanpa konfirmasi pengguna.
- Kemungkinan duplikat (BL-050/BL-034, BL-193/BL-143, BL-017/BL-042, BL-073/BL-074, BL-144/BL-145) dan tanggal lahir tidak valid (BL-103, BL-139): siapkan tab "Perlu dicek" berbasis rumus; **jangan menggabung atau mengubah data**.
- Privasi: MULAI harus menyatakan berkas berisi data anak; rekomendasikan pengaturan berbagi (pengguna yang mengubah).

### T5. Jalur MSA (setelah T1–T4; terpisah dari pekerjaan Drive)
Perluas penulis XLSX tanpa dependensi baru (banyak tab, angka/tanggal, rumus, dropdown, freeze, lebar kolom, checkbox bila memungkinkan) dan buat generator template v2 dari kamus T1. Ini sekaligus paket 2H-b di grand plan. Tes dengan data fiktif; `npm.cmd run check` dan `npm.cmd test` harus lulus.

## 5. Aturan teknis yang terbukti (jangan diulang salahnya)
- Locale `in_ID`: pemisah argumen rumus `;`, pemisah kolom array `\`. Rumus berkoma menjadi `#ERROR!`.
- `SUMIFS`/`COUNTIFS` dengan kriteria array tidak menyebar di `ARRAYFORMULA`; pakai `SUMIF`/`COUNTIF`. `HYPERLINK` di `ARRAYFORMULA`+`FILTER` berfungsi.
- Tanggal diketik `dd/mm/yyyy`; teks mirip jam ditulis ke kolom TEXT.
- `insertDimension` menggeser rujukan rumus otomatis, tetapi menyalin validasi baris di atasnya (pernah membuat dropdown Program muncul di baris Periode).
- Gaya: Arial 10, header navy `{0.12,0.22,0.39}`, sel rumus abu-abu, sel pilihan kuning, banding, proteksi `warningOnly`, metadata `msa-format`/`msa-sheet`.

## 6. Kriteria selesai
- Kamus skema T1 ada dan dirujuk semua template.
- Template v2 (atau generator) lulus pemeriksaan: tanpa galat rumus, baris REKAP = kolom Riwayat, cetak FIELD rapi di A4, menambah baris/tanggal/pilihan tidak merusak rumus.
- Tidak ada data anak di repo; tes memakai data fiktif; tes repo lulus bila kode diubah.
- Laporan `docs/status/<tanggal>-codex-h3-template-sheets.md` dengan "Kontrak yang berubah", "Kebutuhan integrasi", "Serah terima", daftar perubahan per berkas, dan keputusan yang menunggu pengguna.

## 7. Di luar lingkup
Mengimpor data tambahan (Pojok Ceria 2025, Mission Trip Papua), mengubah data Riwayat/Absensi yang sudah ada, perubahan backend MSA selain penulis XLSX, perubahan izin berbagi, commit/push tanpa izin pengguna.
