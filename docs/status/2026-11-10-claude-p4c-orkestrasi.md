# P4c Pelayanan dan Kalender (orkestrasi Claude)

Agen: Claude (orkestrator) + worker Codex (`delegate.mjs --to codex --mode write`, sandbox workspace-write, 761 detik; model/effort mengikuti konfigurasi CLI pengguna, tidak diverifikasi) · Branch: development · Basis: 07821e7 · Tanggal: 2026-11-10
Status: IMPLEMENTED, belum di-commit (tab Minggu/Bulan dan filter Organisasi/Status sebagai lembar chip penuh tidak dibuat; empat catatan visual terbuka) · Produksi: NO-GO

## Ringkasan
Halaman Pelayanan/Kalender mendekati D8/D8b/D8c: navigasi tanggal berupa tombol bulat abu, strip pekan kapsul dengan hari aktif hitam dan titik penanda, tiga kapsul filter berjumlah, kartu pelayanan ringkas "tempat · PIC" tanpa tombol kuning, keadaan kosong dengan aksi, pesan galat per isian, dan dialog sebagai lembar bawah. Worker bekerja di worktree `abc-msa-wt/codex-p4c-pelayanan-kalender` (branch `agent/codex-p4c-pelayanan-kalender`) tanpa akses emulator/Chrome; hasilnya di-`git apply` ke workspace utama tanpa commit. Diff: 3 berkas, 97 baris tambah, 15 hapus.

## Perubahan (workspace utama)
- `msa-events.html`: `theme-color` `#fff8d6` → `#ffffff`; tombol navigasi tanggal menjadi ikon; kepala lembar filter dengan tombol Tutup; `Atur ulang` + `Terapkan` di kedua formulir filter; tombol dialog dibungkus `ui-sheet__actions`.
- `msa-events.js` (render): `eventCard()` menggabungkan tempat dan label PIC; penanda hari; kapsul filter (Organisasi, Program, Status) dengan centang dan "· 1" bila bukan nilai netral; pilihan filter sebagai chip yang menyetel `select` asli lalu memicu `change`; keadaan kosong kalender dengan "Buat pelayanan" (hanya bila ada izin `events:create`) dan "Atur ulang filter"; pesan galat per isian pada `invalid`.
- `msa-intake.css`: aturan P4c (kartu, strip pekan, filter, lembar bawah, indikator proses).
- **Perbaikan orkestrator** (`msa-events.js`): pendengar `toggle` pada `#calendar-filter-details` tidak lagi memanggil `renderChips()`; hanya memperbarui `aria-expanded` di tempat.

## Regresi yang ditemukan suite dan diperbaiki
`stage3 --stage9b1` dan `--stage9b2` gagal di `tests/emulator/msa-stage9b1-ui.mjs:16` ("agenda 1365"): tiga tombol `.ui-chip` terbaca tinggi 0. Penyebab: patch membangun ulang kapsul pada setiap `toggle`; di 1365 px lembar filter terbuka otomatis sehingga node yang sedang dibaca tes terlepas. Sesudah perbaikan orkestrator kedua suite lulus. Untuk diagnosis, berkas tes itu disunting sementara agar mencetak elemen yang gagal lalu dipulihkan dari salinan; `git status` tidak menunjukkan perubahan pada `tests/`.

## Kontrak yang berubah
`id`, `name`, `data-*`, rute hash, API, validasi dan pengiriman dipertahankan. Teks lama → baru (suite lulus):
- Tombol kirim `#calendar-filters`: "Tampilkan jadwal" → "Terapkan"; judul lembar "Filter jadwal" → "Filter pelayanan" (ringkasan `summary` tetap "Filter jadwal").
- `#calendar-dismiss` dan `#recurrence-back`: "Kembali" → "Batal".
- `#calendar-prev`/`#calendar-next`: teks terlihat "Sebelumnya"/"Berikutnya" → `sr-only` (aria-label tetap).
- Kapsul `#calendar-chips`: empat (termasuk "Tampilan") → tiga; isi teks dari nilai terpilih → nama bidang (+ "· 1"); `aria-haspopup="dialog"` → `aria-expanded` + `aria-controls`.
- Tombol "Lihat detail" pada kartu: `ui-btn--tertiary` terlihat → `ui-btn--text` transparan menutupi kartu (seluruh kartu dapat diklik).
- Baru: `[data-filter-choice]`, `[data-filter-close]`, `[data-calendar-reset]`, `#<select>-choices`, `.calendar-week__marker`, `.calendar-day__count`, `#<field>-error`.

## Jawaban per butir "Selesai bila"
1. Kartu pelayanan Pil: selesai (tinggi min. 104, ubin tanggal, badge, judul, tempat · PIC). Status "Belum diisi" tidak dibuat: tidak ada di data halaman ini.
2. Filter D8b: sebagian. Kapsul berjumlah dan chip pilihan dibuat di atas kontrol yang ada; tata letak lembar belum ditinjau di layar.
3. Strip pekan: selesai. Tab Minggu/Bulan **tidak dibuat** (tampilan Bulan tidak ada di `msa-events.js`).
4. Keadaan kosong D8c: selesai.
5. Formulir dan dialog: dibuat, **belum ditinjau di layar** oleh orkestrator.
6. Rute `#kalender`/`#baru` dan reschedule: tidak diubah; suite lulus.

## Kebutuhan integrasi
- `server.mjs`, `backend/`: tidak. Catatan worker "integrator perlu memperbarui cache" tidak berlaku: `sw.js` sudah dihapus.
- Label PIC memakai `options.pics[].label`/`e.picLabel` dari API; pada data fiktif tampil "Anggota cf0311b8". Perbaikan label adalah urusan data/API.

## Verifikasi aktual (workspace utama, sesudah perbaikan orkestrator)
- `node tests/check.mjs` lulus; `npm.cmd test` **274/274**; `git diff --check` lulus.
- `node tests/stage3.mjs --stage9b2` PASS (memuat tes 9B.1), `--stage8` PASS, `--a2-4c` PASS; `node tests/msa-portal-browser.mjs` PASS.
- Sebelum perbaikan orkestrator: `--a1` PASS; `--stage9b1` dan `--stage9b2` FAIL (uraian di atas). `--a1` dan `--stage9b1` tidak dijalankan ulang sesudahnya.
- Tangkapan dilihat orkestrator (390 px, sesudah patch Codex, sebelum perbaikan orkestrator): `calendar-390`, `phase3-admin-empty-390`.
- Worker: `check` lulus; `npm.cmd test` 268/274 di sandbox (kegagalan lingkungan); suite emulator ditolak sandbox; tidak ada tangkapan.
- Belum diuji / belum dilihat: lembar filter terbuka, chip pilihan, formulir buat/ubah (kosong, galat, mengirim), dialog konfirmasi, daftar Kelola pelayanan, lebar 360/768/1365; `--a2-2`, `--a2-3`, `--visual`, `auth-pilot-browser`; Safari/iOS, screen reader, perangkat fisik. Data terburuk hanya diuji worker lewat self-check render tanpa browser.

## Catatan visual terbuka (menunggu keputusan pengguna)
1. Label PIC "Anggota <id>" terlihat seperti ID.
2. Kapsul "Status · 1" aktif sejak awal karena filter bawaan "Terbit" bukan nilai netral.
3. Tombol ringkasan "Filter jadwal" kini ganda dengan tiga kapsul di atasnya.
4. Di 390 px hari ketujuh strip pekan terpotong (dapat digulir); memuatnya berarti lebar hari < 48 px.
5. Fokus keyboard pada kartu: tombol "Lihat detail" transparan; aturan `:focus-visible` baru memberi outline pada tombol itu, tetapi belum dilihat di layar.

## Risiko dan pertanyaan terbuka
- Pilihan filter kini ganda (select asli + chip `<a role="button">`); keduanya terlihat. Belum dinilai apakah select sebaiknya disembunyikan.
- Kepala halaman lama ("Pilot lokal · data fiktif", "Periksa ulang izin", "Keluar") di luar lingkup P4c.
- Worktree masih ada; penghapusan menunggu izin pengguna.

## Serah terima
Claude selesai untuk P4c tahap ini. Baseline 07821e7. Path: tiga berkas di atas dan laporan ini. Tidak ada commit, push, merge, atau deploy.

## Usulan commit
Summary: `feat(ui): Pelayanan dan Kalender mengikuti Pil`
Description: Navigasi tanggal, strip pekan, kapsul filter berjumlah, kartu pelayanan ringkas, keadaan kosong beraksi, galat per isian dan dialog lembar bawah di msa-events. Id, rute, API dan validasi tidak berubah. Tab Minggu/Bulan belum dibuat (tampilan Bulan belum ada).

## Lanjutan 2026-11-10: perapian atas permintaan pengguna (menggantikan "Catatan visual terbuka" 1–4 dan butir filter ganda di atas)
Dikerjakan orkestrator langsung di workspace utama. Diff akhir P4c: 3 berkas, 89 baris tambah, 13 hapus.
- **Label PIC:** `backend/msa-calendar.mjs:26` dan `backend/msa-events.mjs:51` sengaja mengirim label anonim "Anggota <8 hex>". `picText()` di `msa-events.js` tidak menampilkan label anonim pada kartu; label berakhiran "(Anda)" tampil sebagai "PIC Anda". Halaman detail dan select formulir tetap menampilkan label API apa adanya.
- **Kapsul filter:** aktif (hitam, centang, "· 1") hanya bila `selectedIndex>0`, jadi nilai bawaan "Terbit" tidak lagi tampil sebagai filter aktif.
- **Ringkasan "Filter jadwal":** di bawah 900 px menjadi tombol ikon bulat 48 px di ujung baris kapsul; teks dipindah ke `<span class="sr-only">` (tes 9B.1 tetap mengeklik `summary`).
- **Strip pekan:** `flex:1 1 0;min-width:44px`, tujuh hari muat di 390 px (±49 px per hari); di 360 px ±45 px lebar × 96 px tinggi, sedikit di bawah batas 48 px pada lebarnya.
- **Chip pilihan filter dihapus:** patch Codex menampilkan tiap pilihan dua kali (select + chip `<a role="button">`). Fungsi `renderFilterChoices`, pendengarnya (14 baris JS) dan gaya `.event-filter-choices` dihapus; hook `[data-filter-choice]` dan `#<select>-choices` tidak ada lagi. Select tidak dapat disembunyikan sebagai gantinya karena `msa-stage9b1-ui.mjs:16` mewajibkan setiap `select:visible` setinggi ≥44 px. **Filter berbentuk chip seperti D8b belum tercapai**; perlu perubahan tes bersama penanggung jawabnya.

Verifikasi sesudah perapian (workspace utama): `node tests/check.mjs` lulus; `npm.cmd test` 274/274; `node tests/msa-portal-browser.mjs` PASS; `node tests/stage3.mjs --stage9b2` (memuat 9B.1), `--stage8`, `--a2-4c`, `--a1` PASS. Tangkapan 390 px dilihat orkestrator: `msa-stage9b1-agenda-390` (strip tujuh hari, kapsul netral, tombol ikon), `msa-stage9b1-cancel-confirm-390` (lembar bawah, Batal : aksi merah), `msa-stage9b2-form-390` (chip ganda hilang, kartu "PIC Anda"). Belum dilihat: lembar filter terbuka, keadaan galat isian, lebar 360/768/1365. Belum dijalankan: `--a2-2`, `--a2-3`, `--visual`, `--stage9b1` terpisah, `auth-pilot-browser`.

Masih terbuka: label "Program (opsional)" di formulir berwarna merah dengan jarak besar (terbaca seperti galat; belum ditelusuri apakah sudah ada sebelum P4c); kepala halaman lama; label PIC anonim di halaman detail.
