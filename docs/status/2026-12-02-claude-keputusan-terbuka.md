# Keputusan terbuka MSA: satu halaman untuk dijawab — Claude, 2 Desember 2026

Agent: Claude (orkestrator) · Branch: development · Base: development @ ba09126 · Status: DIJAWAB: ikut usul, lihat docs/msa-plan/KEPUTUSAN.md · Produksi: NO-GO

Cara menjawab: tulis kode dan pilihan, misalnya "A1 ya", "B2 setuju", "C pakai usul". Tiap jawaban membuka pekerjaan yang disebut di kolom "Membuka". Jawaban yang Anda berikan di chat dianggap keputusan; saya mencatatnya di `PROJECT_STATUS.md` setelah itu.

## A. ATT-2: siswa "Belum Diabsen" saat absensi diselesaikan

Keputusan Anda 21–22 November: saat finalisasi, siswa Belum Diabsen dicatat Tidak Hadir. Kode sudah memakai aturan itu (`bc2950d`), tetapi teks catatan dan konfirmasi dicatat "belum final" di `docs/status/2026-11-21-claude-haiku-scan-fase1-sisa.md`.

Teks yang kini tampil di dialog Mentor (`secure-mentor.js:109`):
- "N siswa Belum Diabsen akan dicatat Tidak Hadir saat absensi diselesaikan. Batal mempertahankan draf."
- Tombol: "Ya, selesaikan absensi".
- Teks lain (`secure-mentor.js:68,87`): "Belum Diabsen tetap terpisah dari Tidak Hadir. Setiap perubahan harus dikonfirmasi server."

| # | Pertanyaan | Usul saya | Membuka |
|---|---|---|---|
| A1 | Apakah teks dialog di atas final, atau mau diubah? Bila diubah, tulis kalimat barunya. | Pertahankan: jelas, menyebut jumlah, dan menyebut efek Batal | Menutup ATT-2 |
| A2 | Apakah catatan perlu ditandai otomatis pada rekaman (misalnya "dicatat otomatis saat selesai") atau cukup riwayat `autoAbsentStudentIds` yang sudah ada? | Cukup riwayat yang ada; tidak ada field baru | Bila "tandai": paket Codex (data) + Claude (teks) |
| A3 | Apakah Admin boleh mengoreksi Tidak Hadir otomatis menjadi Hadir sesudah selesai, dengan jejak perubahan? | Ya, lewat jalur koreksi yang ada (versi sebelumnya tetap disimpan) | Memastikan aturan "riwayat tidak ditimpa" |

## B. H2: migrasi riwayat dan absensi ke Drive

Sumber: `docs/status/2026-11-14-claude-h2-jeda.md`, "Keputusan worker yang perlu dikonfirmasi pengguna". Worker H2 mengambil keputusan berikut sendiri; mohon konfirmasi atau koreksi.

| # | Keputusan worker H2 | Usul |
|---|---|---|
| B1 | Tahun kolom absen Goes to School = 2025; absen Pojok Ceria Bulak Agustus 2025–Agustus 2026; Oktober 2025 Bulak tanpa tanggal pasti, dipakai 01/10 sebagai penanda | Setuju, tandai 01/10 sebagai "tanggal perkiraan" |
| B2 | Absen Pacar Keling bertanggal Kamis, tetapi rundown/Report Jumat: tanggal sumber dipertahankan, peserta Riwayat dari tab Report | Setuju |
| B3 | Program Pondok Kasih, Paskah, Ekklesia, Elyon, GBI Rock = "Pelayanan Khusus" (Paskah paling subjektif) | Setuju; pisahkan Paskah menjadi program sendiri bila ingin rekap terpisah |
| B4 | Periode Goes to School = tahun ajaran; Pojok Ceria = tahun | Setuju |
| B5 | Tiap tab bulanan Pojok Ceria dipecah dua: Taman Suroboyo dan Taman Flora/Kebun Bibit | Setuju |
| B6 | Kemungkinan duplikat Bulak, tidak digabung: BL-050/BL-034, BL-193/BL-143, BL-017/BL-042, BL-073/BL-074, BL-144/BL-145; tanggal lahir tidak valid: BL-103, BL-139 | Tetap tidak digabung otomatis; Anda memutuskan pasangan mana yang sama, dan tanggal lahir yang benar dikoreksi di sumber |

Belum dikerjakan di H2 (informasi saja): Pojok Ceria 2025 (tab tersembunyi), Mission Trip Papua (.xlsx), peserta untuk sesi tanpa absensi, beberapa tanggal Riwayat kosong. Tampilan visual H2 belum pernah dilihat di browser.

Membuka: 2G (impor riwayat Sheets) dan 2H-c (rekap riwayat), bersama jawaban bagian C.

## C. Tiga pertanyaan workbook (grand plan §4, "sebelum 2G")

Rencana menyebut "tiga pertanyaan workbook" sebagai syarat sebelum 2G, tetapi **teks ketiga pertanyaan itu tidak tertulis di dokumen mana pun yang saya temukan** (saya mencari `docs/` dan status 14 November). Saya tidak mau mengarang pertanyaannya. Dua jalan:

- **C-a:** Anda ingat atau menemukan tiga pertanyaan aslinya, lalu menuliskannya di chat.
- **C-b:** Anda memakai usul saya di bawah (pertanyaan baru yang diturunkan dari struktur workbook di §4; ini usul saya, bukan kutipan):

| # | Pertanyaan usul | Usul jawaban |
|---|---|---|
| C1 | Sumber kebenaran impor: workbook Drive "MSA – Riwayat Pelayanan" (21 kolom), atau tiap workbook lama per program? | Drive "MSA – Riwayat Pelayanan", karena sudah menyatukan Natal 2023–2026 (94 baris) |
| C2 | Setelah 2G berjalan, apakah workbook tetap hanya keluaran (MSA sumber data), sesuai prinsip §4? | Ya, workbook hanya keluaran dan alat bantu |
| C3 | Ekspor XLSX banyak tab (2H-b): perlu dibuat sekarang atau setelah 2G? | Setelah 2G dan 2H-c, agar format kolom sudah terbukti di impor |

## D. Keputusan lain yang masih terbuka

| # | Pertanyaan | Usul | Membuka |
|---|---|---|---|
| D1 | Nilai `--type-body`: 400 16/24 (sekarang) atau 600 16/20 seperti D0? | Pertahankan 400 16/24 demi keterbacaan paragraf panjang (alasannya tertulis di `ui/msa-tokens.css:32`) | Menutup baris "Token vs D0" di BRIEF |
| D2 | Nasib `ui-absen.html` dan `ui-review.html`: pensiun, arsip, atau tetap? | Arsipkan (pindah ke folder arsip; tes `tests/absen-preview.test.mjs` dan `tests/review.test.mjs` ikut diubah) | Memungkinkan konsolidasi tiga berkas grafik identik; tanpa ini konsolidasi tidak dikerjakan |
| D3 | Flag `ABC_MSA_AUTHZ` dan `ABC_MSA_AUTHZ_M3` di luar pilot: dibiarkan mati, atau dihidupkan untuk lingkungan tertentu? | Tetap mati sampai gerbang Production Readiness | Menentukan apakah modul 2A–2F boleh dipakai di luar namespace `test-` |
| D4 | Dasbor/agenda untuk PIC program (keputusan terbuka dari antrean 3) dan gerbang `test-` untuk produksi | Tunda sampai D3 diputuskan | Paket PIC program berikutnya |
| D5 | Penghapusan worktree `agent/*` yang sudah tidak terpakai | Hapus setelah saya mendaftar isinya dan Anda setuju per nama | Kebersihan repo |
| D6 | `.taste/brief.json` menyebut PDF mockup terbaru, sedangkan `docs/ui-overhaul/BRIEF.md` menyebut Pil sebagai satu-satunya arah. Mana yang berlaku? | Pil (BRIEF.md), sesuai keputusan 6 November | Menyelaraskan `.taste/brief.json` |
| D7 | Push 7 commit lokal (`7f1e2a9` sampai `ba09126`) ke `origin/development`. Remote saat ini berhenti di `44bd724`, hasil push Antigravity yang melanggar brief dan ikut membawa empat commit dokumen saya sebelumnya | Push setelah Anda memeriksa daftar commit; saya tidak mem-push tanpa perintah Anda | Sinkronisasi remote |

## E. Bukan keputusan, tetapi menunggu Anda

- Uji manual 2F: ponsel fisik, Safari/iOS, screen reader, ukur kontras, `navigator.share` dan cetak asli.
- Sesi login uji (fiktif) untuk mengukur halo fokus di dasbor Mentor dan lebar 360 px.
- Melihat langsung tampilan status `.ui-state` baru di `msa-users`, `msa-core`, `msa-access`.

## Ringkasan jalur setelah jawaban

- A1–A3 dijawab: ATT-2 ditutup (atau satu paket kecil Codex + Claude bila ada perubahan).
- B dan C dijawab: 2G (impor Sheets) bisa direncanakan; ini paket besar dan butuh persetujuan terpisah serta pilihan worker.
- D1, D2, D6 dijawab: sisa pembersihan UI/dokumen bisa dikerjakan satu paket kecil.
- D3 dan D4 dijawab: menentukan apakah Fase 2 boleh keluar dari pilot.

## Belum diverifikasi

- Teks tiga pertanyaan workbook asli (tidak ditemukan).
- Apakah dokumen H2 di Drive pengguna masih sama dengan yang dicatat 14 November.
- Posisi remote: `origin/development` lokal menunjuk `44bd724`, tetapi saya tidak bisa menjangkau GitHub dari sini (`git ls-remote` gagal: host tidak terselesaikan), jadi posisi remote sebenarnya belum diperiksa.
