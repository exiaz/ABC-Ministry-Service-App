# H2 — Impor riwayat pelayanan dan absensi ke Google Sheets (brief worker)

Pemberi brief: Claude (senior operator). Worker: Sonnet 5.5. Tanggal: 14 November 2026.
Semua pekerjaan terjadi di Google Drive pengguna lewat konektor Google Sheets/Drive. **Jangan menyunting berkas di repositori, jangan menjalankan git.** Berkas sementara hanya di direktori scratchpad.

## Wajib dibaca dulu
1. Panduan konektor: `C:\Users\HYPE AMD\AppData\Local\Claude-Data\claude_pzs8sxrjxfjjc\local-agent-mode-sessions\skills-plugin\6bec01d2-43d0-43d7-a2da-67786bfe6e51\b5064d94-37f6-4913-a4ef-a8b091363c21\skills\google-workspace\references\sheets.md`
2. Konteks format: bagian "2H" di `docs/status/2026-11-14-claude-grand-plan-msa.md`.
3. Pustaka pembuat request format yang sudah dipakai (boleh dipakai ulang): `C:\Users\HYPEAM~1\AppData\Local\Temp\claude\348ea0ffe859730f\ad01d4ab-cd14-456f-afcd-ac6614d2345c\scratchpad\gs\lib.py` (contoh pemakaian: `hist2.py`, `plan2.py` di folder yang sama).

## Fakta teknis yang sudah terbukti
- Semua berkas baru memakai locale `in_ID`, zona `Asia/Jakarta`. **Rumus memakai `;` sebagai pemisah argumen dan `\` sebagai pemisah kolom array literal** (`{A2:A\B2:B}`). Rumus dengan koma menghasilkan `#ERROR!`.
- Tanggal diketik `dd/mm/yyyy`. Teks yang mirip angka/jam (mis. "09.00") ditulis ke kolom berformat TEXT.
- `SUMIFS` tidak menyebar di `ARRAYFORMULA`; pakai `SUMIF`/`COUNTIF`. `HYPERLINK` di dalam `ARRAYFORMULA`+`FILTER` berfungsi.
- Gaya bersama: Arial 10; header navy `{0.12,0.22,0.39}` teks putih tebal; sel rumus abu-abu `{0.95,0.95,0.95}`; sel pilihan kuning `{1,0.95,0.8}`; banding putih/`{0.93,0.95,0.98}`; tab MULAI berisi cara pakai; proteksi `warningOnly` pada sel rumus; metadata `msa-format` di tingkat spreadsheet.
- Request `update_spreadsheet` besar: pecah per ±14 KB.

## Sumber (BACA SAJA, jangan diubah)
| Berkas | ID |
|---|---|
| Bible Max ABC Goes to School (rundown, ±40 tab) | `1BJ4vB7uVlScZQbzLY1qoiaaDa25f4EcOEbc4MowlAvg` |
| Bible Max Pojok Ceria 2025 (rundown per bulan) | `10huKZxslpO_khvJ7ViSiAi3A08YgLjWGwwyQUxS9vLE` |
| Bangkit Indonesia 2026 (LPKA Blitar) | `19pqjY2qMUAyyRyjFz48pKBa2QkIah4srOlraDS7AMb0` |
| Absen ABC Movement Goes to School | `1e8h7njxYiJeNXZFyp3OXD07NG59YbXXe5OCA4XghFV4` |
| Absen POKCER Bulak | `1mM4v7uUvbU7KodQYfQxVWDCjtKCHtJ7Qwngcqtpt3wM` |

Tab tersembunyi di sumber dianggap berkas lama: **lewati**, tetapi sebutkan namanya di laporan. "Copy of …" dan tab yang hanya turunan/duplikat juga dilewati setelah diperiksa.

## Tujuan (tulis ke Drive pengguna)
Folder tujuan: "MSA Template" `1HVS0WH9REfuvotyuUcEenCuGzHbaVq9a`.

### A. Tambah baris ke berkas Riwayat yang sudah ada
Berkas `1zWOQTl9vE0bL3XWkKPEl2ALu5ceRioW-ycDidktSkik`, tab `Riwayat`. Baris 2–95 berisi Natal 2023–2026: **jangan diubah**. Tambah mulai baris 96. Kolom V:Y berisi ARRAYFORMULA: jangan ditulisi.
Kolom isian A–U: Tanggal · Jam · Organisasi · Program · Periode · Nama pelayanan · Mitra / yang mengundang · PIC mitra (kontak) · Lokasi · Tema · Cerita panggung boneka · Jenis kegiatan · PIC ABC · Tim · Jumlah tim · Peserta anak · Peserta dewasa · Dokumentasi · Tautan workbook · Catatan · ID event MSA.

Aturan:
- Satu tab rundown = satu pelayanan (periksa; bila satu tab memuat beberapa pelayanan, pecah).
- Organisasi: Goes to School → `ABC Movement`; Pojok Ceria dan Bangkit Indonesia → `Yayasan Anak Bintang Cemerlang`. Program memakai nilai di tab DAFTAR (Goes to School, Pojok Ceria, Bangkit Indonesia, Pelayanan Khusus, Natal, Mission Trip). Pelayanan rutin di sekolah GtS = Goes to School; kunjungan gereja/panti/acara khusus (mis. Pondok Kasih, Elyon, GBI Rock, Ekklesia) = Pelayanan Khusus; jelaskan keputusanmu di laporan.
- Tanggal dari judul/kepala tab; nama tab hanya cadangan. Bila tanggal tidak dapat dipastikan, kosongkan dan tulis alasannya di Catatan.
- Nama mitra/sekolah dinormalkan konsisten (mis. Pakel/PaKel/Pacar Keling = satu nama; Arilanga/Arlangga/Airlangga = satu nama). Ambil nama resmi dari kepala tab bila ada (mis. "SD Kertajaya IV").
- Tema, ayat (gabung ke Tema bila tidak ada kolom sendiri), PIC, Tim diambil dari kepala tab. Jenis kegiatan: `BibleMax` untuk rundown BibleMax, selain itu dari sumber.
- **Peserta anak untuk sesi GtS dan Pojok Ceria Bulak = jumlah anak hadir pada tanggal dan lokasi yang sama di berkas absensi (bagian B)**, ditulis sebagai nilai, dengan Catatan "peserta dari absensi". Bila tidak ada data absensi untuk sesi itu, kosongkan.
- Bangkit Indonesia: satu baris; anggaran "asumsi 200 anak" bukan jumlah hadir → isi 200 dan tulis "estimasi" di Catatan; Jumlah tim dari jumlah panitia. **Jangan menyalin nama anak LPKA (tab KELOMPOK).** Anggaran tidak diimpor.
- Tautan workbook = URL tab sumber (`https://docs.google.com/spreadsheets/d/<ID>/edit#gid=<sheetId>`).
- Mission trip Papua 2024 (berkas .xlsx) tidak dapat dibaca konektor: lewati, catat di laporan.

### B. Buat berkas baru "MSA – Absensi Anak"
Tujuan: staf mudah mencentang absen, rekap otomatis, dan kelak mudah diimpor MSA.
- Tab `MULAI` (cara pakai singkat, arti warna, catatan privasi: berkas berisi data anak; jangan dibagikan di luar tim berwenang).
- Satu tab absen per lokasi dengan tata letak **sama persis**: `Absen Pacar Keling`, `Absen Airlangga`, `Absen Kertajaya`, `Absen Pojok Ceria Bulak` (sesuaikan dengan lokasi yang benar-benar ada di sumber).
  - Baris 1 judul, baris 2 catatan, baris 3 = jumlah hadir per tanggal (rumus), baris 4 = header.
  - Kolom: A `ID anak` (stabil, prefiks per lokasi + nomor urut, mis. `PK-001`), B `Nama`, C `Kelas / kelompok`, D `Status` (Aktif/Tidak aktif, dropdown), E `Total hadir` (rumus), F `% hadir` (rumus, terhadap jumlah sesi berisi), G… satu kolom per tanggal sesi dengan header tanggal `dd/mm/yyyy`, isi sel = **checkbox** (centang = hadir).
  - Bila sumber membedakan izin/sakit/alpa, pakai dropdown kode yang konsisten di semua tab sebagai ganti checkbox dan jelaskan di MULAI; jangan menebak.
  - Freeze 4 baris dan 2 kolom; banding; sel rumus abu-abu dan diproteksi warningOnly.
- Konversi sumber: pelajari dulu tanda hadir yang dipakai (mis. "v", "1", "✓", angka, warna). **Tahun setiap kolom tanggal harus ditentukan dengan hati-hati** (sumber hanya menulis bulan dan hari; GtS memuat dua tahun ajaran). Jelaskan cara menentukan tahun di laporan; bila ragu, tandai kolom di catatan baris 2.
- Gabung anak yang sama dari "Absen 25" dan "Absen 26" **hanya bila nama persis sama setelah dirapikan (spasi, huruf besar/kecil)**. Nama mirip tetapi tidak sama: jangan digabung; daftarkan sebagai "kemungkinan duplikat" di laporan (tanpa menulis nama di laporan; cukup ID anak).
- Tab `Rekap`: per lokasi per bulan: jumlah sesi, rata-rata hadir, total kehadiran; per lokasi: jumlah anak aktif. Semua rumus, pilih tahun di sel kuning.
- Tab `Ulang Tahun` (opsional, hanya bila sumber "Ultah"/"Data Lengkap" memuat tanggal lahir): ID anak, nama, lokasi, tanggal lahir. **Jangan mengimpor alamat, nama orang tua, nomor telepon atau data pribadi lain.**
- Metadata `msa-format=absensi-v1`, `msa-sheet=absen-<lokasi>`.
- Locale `in_ID`, zona Asia/Jakarta, Arial, gaya bersama di atas.

### C. Contoh konversi rundown ke template baru (dua berkas)
Salin template `1lESTEzZM9QAQ0cMVj4RodozYnkuShwr-76_7ux8Of4A` (Drive copy_file) ke folder tujuan, lalu isi RINGKASAN, RUNDOWN (durasi menit, segmen dari DAFTAR, kegiatan, lokasi, kebutuhan, PIC, catatan, evaluasi/solusi), TIM dan KEBUTUHAN dari:
1. GtS tab "KERTAJAYA MASTER 13 NOV" → nama berkas `2026-11-13 GtS SD Kertajaya IV`.
2. Pojok Ceria tab "NOV 26 MASTER" (Taman Flora) → `2026-11 Pojok Ceria Taman Flora`.
Hapus baris contoh abu-abu di template salinan. Isi kolom Tautan workbook pada baris Riwayat yang sesuai dengan URL berkas baru ini (hanya untuk dua baris itu).

## Batasan
- Jangan mengubah berkas sumber, berkas template asli, atau baris Riwayat 2–95.
- Jangan mengubah izin berbagi berkas apa pun.
- **Nama anak dan data pribadi tidak boleh keluar dari Google Sheets**: jangan ditulis ke berkas lokal, repositori, atau laporan akhir. Berkas sementara di scratchpad hanya berisi struktur/angka.
- Bila sesuatu ambigu dan tidak bisa dipastikan dari data, pilih opsi paling konservatif (kosongkan, beri catatan) dan laporkan.

## Verifikasi wajib sebelum selesai
1. Baca ulang setiap tab yang ditulis; tidak ada `#ERROR!`, `#REF!`, `#N/A`, `#VALUE!`.
2. Rekonsiliasi: untuk tiap lokasi absensi, jumlah anak dan total centang per kolom tanggal di berkas baru = hitungan di sumber. Tampilkan tabel per lokasi (jumlah anak, jumlah sesi, total kehadiran sumber vs baru).
3. Riwayat: jumlah baris baru per program; contoh 3 baris dibaca ulang; Rekap Tahunan untuk Yayasan kini tidak 0.

## Laporan akhir (teks jawaban, tanpa nama anak)
Tautan berkas baru; jumlah baris per program di Riwayat; tabel rekonsiliasi absensi; tab yang dilewati dan alasannya; keputusan penting (tahun tanggal, program, normalisasi nama sekolah, kode hadir); daftar ambiguitas/kemungkinan duplikat (ID saja); hal yang tidak selesai.
