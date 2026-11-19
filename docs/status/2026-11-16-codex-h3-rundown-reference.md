# H3 — Penyesuaian MASTER dan FIELD menurut contoh pengguna

Agen: Codex · Branch: development · Basis: fcd57d3cda38a12a6f182d67c6776e4cf02c28e9 · Tanggal: 2026-11-16
Status: IMPLEMENTED · Produksi aplikasi: NO-GO (paket template interim)

## Ringkasan

Template perencanaan v2 yang sudah ada disesuaikan dengan MASTER dan tab FIELD pendamping Goes to School serta Pojok Ceria yang ditunjuk pengguna. Generator XLSX, pemeriksaan template, dan kamus field mengikuti susunan yang sama. Riwayat/Absensi, berkas sumber dan izin berbagi tidak diubah.

Hasil Drive: [MSA – Template Perencanaan Pelayanan v2](https://docs.google.com/spreadsheets/d/16_dSvPLapWx1JmqtLIzJGXoLf-MtTyYFbHTMWVTc7Z8/edit).

## Perubahan

- `backend/msa-sheet-templates.mjs`: preset agenda per program, MASTER dengan support/brief/cue/panel rapat, urutan numerik yang bisa diubah, Dilewati setara Skip, persiapan memakai jam berangkat terpisah. FIELD tujuh kolom, rincian Pojok Ceria dan ringkasan kelas paralel melalui KELOMPOK. Default ABC Movement / Goes to School; menit contoh GtS dapat ditimpa.
- `xlsx.js`: dukungan kolom helper tersembunyi tanpa dependensi baru.
- `tests/msa-sheet-templates.test.mjs`: validasi kontrak layout, rujukan rumus, preset dan kolom tersembunyi; kesetaraan 23 header REKAP/Riwayat dipertahankan.
- `docs/msa-plan/schema-sheets-v1.md`: kamus rundown dan penjelasan kedua profil MASTER/FIELD serta batas cetak.
- Laporan ini: bukti, batas verifikasi dan serah terima.

Rujukan yang dibaca: workbook GtS `1BJ4vB7uVlScZQbzLY1qoiaaDa25f4EcOEbc4MowlAvg`, MASTER gid `1335518983`, FIELD gid `1783288061`; Pojok Ceria `10huKZxslpO_khvJ7ViSiAi3A08YgLjWGwwyQUxS9vLE`, MASTER gid `111026001`, FIELD gid `111026002`. Hanya pola struktur/agenda dan contoh menit GtS diadaptasi. Nama orang, tanggal dan tema sumber tidak dijadikan data template. Tetap satu event/lokasi per workbook, bukan dua blok lokasi seperti contoh Pojok Ceria.

Sebelum pembaruan Drive, rentang input lama diperiksa kosong. Sheet ID RUNDOWN/FIELD dipertahankan; tab KELOMPOK ditambahkan. REKAP tetap, pembaruan RINGKASAN/MULAI/DAFTAR dilakukan pada bagian terkait. Data uji semuanya fiktif dan sudah dibersihkan; tanggal, jam, nama pelayanan, PIC, detail uji dan mentor uji kembali kosong.

## Kontrak yang berubah

- RUNDOWN: header baris 4/data 5–1004 → header 8/data 9–1008. A:Q menjadi URUT, AGENDA, BREAKDOWN / INSTRUKSI DETAIL, PIC, SUPPORT, MENIT, NEEDS / PERLENGKAPAN, FIELD CUE / TRANSISI, MULAI AUTO, SELESAI AUTO, BRIEF SESI, LOKASI, CEK PER SESI, STATUS, ID BUTIR, EVALUASI, SOLUSI. R helper tersembunyi.
- ID butir N → O, tetap literal; URUT dapat ditimpa, bukan ID. FIELD diurutkan berdasarkan URUT dan mengabaikan agenda kosong/Dilewati. Urutan ganda ditandai.
- FIELD: lima kolom/header 6 → tujuh kolom/header 7; metadata 1–6. Mulai, selesai, menit, agenda, brief/details-tools, PIC, cue; H helper tersembunyi.
- KELOMPOK baru: 100 slot kelas/mentor/aktivitas. Mentoring menghitung durasi satu kali untuk kelas paralel.
- RINGKASAN B29/B30 menghitung pelayanan tanpa persiapan; B31 menghitung agenda terisi yang perlu diperiksa. Formula-empty tidak ikut terhitung. Status bertambah Draf, Disetujui, Dilewati; status tersebut bukan otorisasi/approval server.
- FIELD XLSX Print Area A1:E40 → A1:G41; judul berulang 1:6 → 1:7. Kontrak REKAP A:W, ID event/sesi, API, autentikasi dan data absensi tidak berubah. Tidak ada migrasi otomatis template lama.

## Kebutuhan integrasi

- `sw.js`: tidak perlu naik dalam paket generator offline ini.
- `server.mjs`: tidak ada modul atau endpoint baru.
- `PROJECT_STATUS.md`: belum diubah, tetap tanggung jawab integrator. Usulan indeks: “H3 revisi rundown: MASTER/FIELD GtS dan Pojok Ceria diselaraskan; generator serta 361 tes lulus; cetak fisik dan kalkulasi Excel belum diuji.”
- Pergantian Program hanya mengganti sel yang masih berformula; pilih sebelum mengisi, atau periksa isian manual setelah mengganti program.

## Verifikasi aktual

- `npm.cmd run check`: lulus, 262 berkas JS/MJS.
- `npm.cmd test`: 361/361 lulus, 0 gagal/skipped. Ini hasil checkout bersama termasuk perubahan lokal tugas lain, bukan klaim audit tugas lain.
- Setelah perubahan kode terakhir, `node --test tests/msa-sheet-templates.test.mjs tests/msa-xlsx.test.mjs tests/prototype.test.mjs`: 11/11 lulus.
- CLI `node generate-msa-templates.mjs <direktori-baru>`: menghasilkan tiga XLSX tanpa menimpa keluaran lama. openpyxl berhasil membuka planning: 10 tab, helper R/H/E tersembunyi, Print Area A1:G41, repeat 1:7, lanskap dan formula sampai baris terakhir benar.
- Uji live Sheets GtS dengan input fiktif: persiapan 10:30–11:00, pelayanan 11:00–12:30 (90 menit), pemeriksaan 0 setelah PIC terisi. Tukar URUT Welcoming/PAW mengubah FIELD dan jam sesuai urutan. Dilewati PAW menghasilkan 80 menit/12:20 dan menghilangkannya dari FIELD.
- Baris tanpa agenda tetapi memiliki URUT/menit tidak memengaruhi durasi/duplikat. Duplikat URUT aktif menandai kedua agenda dan menaikkan hitungan pemeriksaan menjadi 2.
- Uji live Pojok Ceria: 13 agenda, 20 menit persiapan terpisah dan 90 menit pelayanan (09:00–10:30). Empat kelas paralel muncul dalam FIELD Mentoring; menit Mentoring dihitung satu kali. Detail/perlengkapan/cue tampil di kolom yang sesuai.
- Pembacaan akhir 26.510 CellData pada RUNDOWN, FIELD, RINGKASAN dan KELOMPOK: 0 errorValue, tidak ada sisa literal input fiktif. Default GtS 90 menit dan 9 peringatan PIC kosong adalah keadaan template yang diharapkan.
- Tampilan FIELD GtS dilihat di browser; tujuh kolom tersedia, dengan gulir horizontal pada viewport sempit. Cetak fisik, pratinjau seluruh halaman A4, kalkulasi Excel/LibreOffice dan pembacaan screen reader belum diuji.
- `git diff --check`: lulus; ada pemberitahuan normalisasi LF/CRLF dari Git.

## Risiko dan pertanyaan terbuka

- Menit GtS adalah contoh, bukan aturan wajib. Pojok Ceria menunggu input menit. ID event/item, PIC dan jam tetap harus diisi untuk event nyata.
- Print Area XLSX awal mencakup 34 agenda; untuk lebih panjang perlu diperluas manual. Pengaturan cetak native Google Sheets dilakukan dari menu Cetak sesuai petunjuk MULAI.
- Warning protection tidak menggantikan izin berbagi. Tidak ada perubahan izin atau aktivasi fitur produksi.

## Serah terima

- Penulis Codex selesai; tidak ada proses tes background tersisa dan tidak ada delegasi.
- Baseline commit: `fcd57d3cda38a12a6f182d67c6776e4cf02c28e9`; lingkup lima berkas yang disebut dalam Perubahan. Branch development dipertahankan. Tidak commit/push/merge/deploy.
- Perubahan lokal tugas lain dipertahankan: `backend/msa-core.mjs`, `backend/msa-events.mjs`, `backend/msa-authz-store.mjs`, `tests/msa-authz-store.test.mjs`, `docs/msa-plan/mockup/`, prompt/laporan 1C-M2 dan `docs/status/2026-11-14-claude-grand-plan-msa.md`.
- Pekerjaan tersisa: pemeriksaan cetak oleh pengguna sebelum pemakaian. Tidak ada konflik path yang belum terselesaikan.
- Penerima membaca ulang laporan, diff dan isi terbaru sebelum menulis.

## Usulan commit

Summary: `fix(templates): align program rundowns and field sheets`

Description:
- Align planning MASTER and FIELD layouts with the supplied program references.
- Preserve ordered timing, skipped agendas and parallel mentoring summaries.
- Update XLSX helper visibility, schema documentation and template checks.
