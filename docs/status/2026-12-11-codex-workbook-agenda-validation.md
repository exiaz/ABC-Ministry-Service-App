# Validasi agenda kustom pada workbook pelayanan

Agent: Codex · Branch: development · Base: development @ 6b87ec0 · Date: 2026-12-11
Status: IMPLEMENTED · Production: NO-GO

## Ringkasan

Google Sheets menandai agenda kustom seperti "Sambutan" sebagai tidak valid karena nilai itu tidak ada di daftar pilihan bawaan. Ekspor XLSX kini menambahkan agenda dari rundown yang diekspor ke daftar pilihan workbook. Agenda berulang hanya ditambahkan sekali.

## Perubahan

- `backend/msa-sheet-templates.mjs` menambahkan agenda dari rundown yang dipilih ke tab tersembunyi `DAFTAR`. Daftar bawaan, aturan validasi `Segments`, dan rumus jadwal tetap dipakai.
- `tests/msa-event-workbook.test.mjs` memeriksa agenda kustom dan bawaan tanpa duplikat, serta menguji isolasi ekspor tanpa rundown.

## Kontrak yang berubah

Pilihan dropdown Agenda pada XLSX terisi mencakup agenda di rundown yang diekspor. Kontrak HTTP, nama kolom, dan rentang bernama `Segments` tetap sama.

## Kebutuhan integrasi

Perubahan terbatas pada isi XLSX yang dihasilkan server. Tidak ada modul server baru atau perubahan cache. Usulan indeks `PROJECT_STATUS.md` setelah integrasi adalah "11 Desember 2026 — Validasi agenda kustom pada workbook pelayanan di Excel dan Google Sheets."

## Verifikasi

- `node --test tests/msa-event-workbook.test.mjs tests/msa-sheet-templates.test.mjs` lulus 14/14.
- `node tests/stage3.mjs --workbook` dan `node tests/stage3.mjs --invitations` lulus. Masing-masing mencakup pemeriksaan sintaks dan import (309 berkas), regresi unit 441/441, HTTP emulator 1/1, dan Chrome 1/1.
- Excel membuka workbook fiktif dengan validasi `Segments` aktif. "Sambutan" lulus validasi, jadwal selesai 11.15, dan durasi dihitung 15 menit.
- Konversi Google Sheets mempertahankan validasi `Segments`, menghasilkan durasi 15 menit, dan menampilkan "Sambutan" di B9 tanpa penanda tidak valid. [Workbook uji](https://docs.google.com/spreadsheets/d/1e_YZ7yzufmBOuUgAYnPRf0RMXMP7gRAAuosCMNZj8b8/edit)
- Ekspor Rekap fiktif yang diuji pada sesi sebelumnya mempertahankan sel kosong dan angka 0 sebagai nilai berbeda; kolom kontak tetap kosong di Excel dan Google Sheets.

## Serah terima

- Baseline `6b87ec0`. Perubahan lokal mencakup generator XLSX, regression test, dan laporan ini.
- Salinan workbook uji fiktif disimpan di Drive. File XLSX yang sudah pernah diunduh perlu diekspor ulang untuk mendapat daftar pilihan baru.
- Uji perangkat fisik, Safari/iOS dan pembaca layar tetap terbuka.

## Commit proposal

Summary: `fix(workbook): include custom agendas in dropdown options`

Description:
- Include unique rundown agenda labels in the workbook validation list.
- Cover duplicate labels and empty rundown exports with a regression test.
