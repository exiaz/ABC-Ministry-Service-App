# Sync rundown dari Google Sheets, flow absensi Mentor, dan flow modul

Agent: Claude · Branch: development · Base: development @ a30f1cc · Date: 2026-12-22
Status: IMPLEMENTED · Production: NO-GO

## Summary
Susunan acara bisa ditarik dari tab MASTER/FIELD Google Sheets. Absensi Goes to School lebih sedikit ketukan. Beberapa jalan buntu di modul lain ditutup.

## Changes
- `rundown-sheet.js` (baru): parser tab MASTER/FIELD dan merge ke draf. ID butir tetap bila nama agenda sama.
- `backend/msa-sheet-source.mjs` (baru): membaca CSV publik. Hanya `docs.google.com` dan `*.googleusercontent.com`, https, redirect manual, batas 1 MB dan 10 detik. Tidak menulis apa pun.
- `backend/msa-rundown.mjs`, `backend/msa-route.mjs`, `backend/msa-auth.mjs`, `admin-server.mjs`: method `sheet`, rute, header `sheetUrl`, aset baru. Izin `rundown:edit` diperiksa sebelum dan sesudah membaca.
- `msa-rundown.js`, `ui/msa-rundown.css`: kartu "Ambil dari Google Sheets", pratinjau perubahan, "Tarik perubahan sheet", cara tempel sel, kartu butir lebih pendek.
- `secure-mentor.js`, `mentor-account.js`, `mentor-account.css`: seluruh baris siswa bisa diketuk; Tidak Hadir, Izin, Hadir langsung di bilah bawah; absensi terbuka sendiri setelah perangkat dikonfirmasi; tombol di Beranda menuju langkah yang kurang; ringkasan dan panel kelompok lebih ringkas; "Kembali ke Beranda" setelah selesai.
- `msa-events.js`, `msa-intake.css`: detail pelayanan dari agenda memuat kartu Susunan acara dan Undangan; form kalender dilipat.
- `msa-partners.js`, `msa-volunteers.js`: filter dilipat di layar kecil. `msa-finance.js`: angka tindak lanjut yang nol disembunyikan, yang lain menjadi filter. `msa-dashboard.js`: sekolah pertama langsung dibuka.

### Tambahan: cek ulang di HP (sesudah dc746a6)
- `secure-mentor.js`, `mentor-account.css`: form koreksi mewajibkan pilih siswa dan status (sebelumnya status awal "Belum Diabsen"); tombol dialog selalu terlihat di dasar dialog.
- `msa-volunteers.js`: sesudah "Pilih", form menggantikan pencarian (sebelumnya muncul di bawah layar); gagal simpan profil atau kontak tidak lagi menghapus isian; hasil kosong menjelaskan syarat akun.
- `msa-invitations.js`: tanpa calon, ada tautan ke direktori Volunteer. `msa-access.js`: hasil pencarian digulir ke layar. `msa-import.js`: nomor langkah tidak tampil saat hanya membuka riwayat. `msa-dashboard.js`: pesan kosong menyebut nama sekolah. `admin-devices.js`: tanggal terbaca; ID sesi hanya tampil bila tanggalnya sama.
- `msa-partners.js`, `msa-stories.js`, `msa-inventory.js`, `msa-volunteers.js`: alasan untuk data baru terisi otomatis dan bisa diubah. Perubahan data lama tetap wajib ditulis.

### Tambahan: rundown, Field, undangan dan peran di HP (sesudah fea32d4)
- `msa-rundown-field.js`, `ui/msa-rundown-field.css`: butir "Sekarang" dan "Berikutnya" bisa diketuk menuju butirnya; tombol "Bagikan ke grup" di atas; isyarat kosong tidak memakan tempat di layar kecil (tabel lebar dan cetak tetap).
- `msa-rundown.js`, `ui/msa-rundown.css`: sesudah simpan, "Tinjau & terbitkan" menjadi tombol merah; toast tidak lagi menutupinya; tinjauan menyebut nama butir yang belum disetujui; label "Dilewati" tidak ganda; alasan terbitan pertama terisi.
- `msa-invitations.js`, `ui/msa-invitations.css`: alasan langkah rutin (buat, buka pesan, tandai dikirim, pengingat, jawaban) terisi dan bisa diubah; "Tandai gagal" tetap wajib ditulis. Ringkasan nol disembunyikan bila belum ada undangan; tombol dialog selalu terlihat.
- `msa-office.js`, `msa-finance.js`, `msa-inventory.js`: pesan "Ajukan berhasil." → "Berhasil disimpan."

### Tambahan: masuk, daftar, terbit, inventaris dan nota (sesudah bfa7dbe)
- `ui/msa-auth.css`, `msa-registration-ui.js`: tombol "Masuk" terlihat tanpa scroll di 376×715; sesudah daftar hanya pesan hasil dan jalan ke "Masuk" yang tersisa.
- `identity-review.html`, `msa-registration-ui.js`: "Tinjau akun" langsung menuju akun yang dipilih; pelayanan dan kelompok bisa dipilih dengan nama (ID terisi sendiri, isian manual tetap ada); konfirmasi menyebut nama, bukan ID; "Batal" tidak lagi merah.
- `msa-users.js`: akun yang masih menunggu menampilkan tombol "Tinjau identitas".
- `msa-events.js`: pada draf, tombol "Lihat di kalender" menjadi "Lanjut terbitkan" bila pengguna punya izin terbit. Tujuannya sama.
- `msa-inventory.js`: pinjam dan transfer menampilkan stok di lokasi yang dipilih; penolakan karena orang yang sama menampilkan alasan dari server, bukan "tidak punya izin".
- `msa-finance.js`, `ui/msa-finance.css`: "Lihat barang dan catatan" di kartu nota, supaya pemeriksa tidak perlu membuka "Ubah".

### Tambahan: perangkat, Akun Admin, Penugasan dan Beranda (sesudah 3079150)
- `admin-devices.js`: bila hanya ada satu sekolah atau satu tanggal, isinya terpilih sendiri; kelompok tetap dipilih manual.
- `msa-devices.js`: sesudah kode terbit, layar digulir ke kode yang hanya tampil sekali itu.
- `admin-activation.js`: `dayText()` baru; tanggal pelayanan di Perangkat, jadwal, backup dan Akun Admin kini berbahasa Indonesia, bukan `2026-12-23`.
- `msa-assignments.js`: tombol yang belum aktif berbunyi "Isi alasan dulu".

### Tambahan: penugasan di Beranda dan label Dampak (sesudah 3c45fa6, backend atas permintaan pengguna)
- `backend/msa-access.mjs`: "Penugasan aktif" kini memuat PIC, tim dan divisi per pelayanan, PIC program, dan penjaga gudang. Hanya tugas yang saat itu lolos `evaluate()`; satu baris per tugas dengan batas akhir terlama.
- `backend/msa-assignments.mjs`: label `rundown:read` dan `rundown:edit` ditambahkan, jadi "Dampak" tidak lagi memuat butir kosong.
- `msa-portal.js`: teks kosong kembali ke "Belum ada penugasan aktif.", karena sekarang benar.

### Tambahan: PIC dan tim membuka pelayanannya (sesudah cc6e5b1, keputusan pengguna 23 Des 2026)
- Keputusan: yang ditugaskan per pelayanan boleh membuka pelayanan itu saja. PIC melihat dan menyunting, tim dan divisi hanya melihat.
- `backend/msa-events.mjs`: jalur PIC program diperluas ke `event-pic`, `event-team` dan `event-division`. Pelayanan lain (juga dalam program yang sama), buat, terbit, batal, penugasan dan rekap riwayat tetap ditolak. Tugas yang berakhir atau dicabut berlaku pada permintaan berikutnya.
- `backend/msa-calendar.mjs`, `backend/msa-scheduling.mjs`: detail kalender menilai hak sunting per pelayanan; Beranda pelayanan memuat tugasnya di "Tanggung jawab Anda".
- `backend/msa-access.mjs`, `msa-portal.js`, `msa-events.js`: menu Pelayanan terbuka selama tugasnya aktif, dan "Penugasan aktif" punya tombol "Lihat pelayanan". "Kembali ke agenda" menuju Beranda pelayanan bila agenda tidak tersedia.

### Tambahan: kalender untuk yang ditugaskan dan isian inventaris (sesudah 9ff1bb1)
- `backend/msa-calendar.mjs`: agenda dan katalog kalender kini memuat pelayanan yang ditugaskan (PIC program, PIC, tim, divisi). Sebelumnya tab Kalender bilang "Belum ada pelayanan" padahal tugasnya ada di pekan itu. `backend/msa-events.mjs`: daftar, agenda dan rekap memakai satu filter baris, `dutyRows`.
- `msa-events.js`: "Kembali ke agenda" menuju Beranda pelayanan bila agendanya kosong. "Versi terbaru dimuat" hanya tampil sesudah muat ulang karena konflik, bukan setiap kali menyunting.
- `msa-inventory.js`: isian yang salah (jumlah berlebih, stok kurang, tag terpakai) tidak lagi menutup formulir; pesan tampil di dalamnya dan isian tetap ada. Data yang sudah berubah tetap dimuat ulang.

### Tambahan: daftar naik ke layar pertama (sesudah c8f84a6)
- Semua halaman Superadmin difoto pada 376×715. Yang diperbaiki: halaman dengan isi terkubur di bawah filter atau formulir.
- Kelola pelayanan: filter daftar dilipat di bawah 900 px, dengan jumlah filter aktif. Kartu pertama naik dari 1006 px ke 480 px. Pilihan organisasi (juga di filter Kalender) hanya tampil bila akun punya lebih dari satu organisasi. Penjelasan Program pindah ke bagian Program di formulir.
- Rekap riwayat: filter dilipat di bawah 768 px, dengan jumlah filter aktif. Total langsung terlihat.
- Akun Admin: daftar akun tampil dulu, baris pertama naik dari 1969 px ke 444 px. Formulir terbuka lewat "Buat akun Admin" atau "Ubah izin / status"; bila belum ada akun, formulir langsung terbuka. Batal mengembalikan fokus ke baris atau tombol asal.
- Laporan organisasi dan Perangkat dikerjakan sesudahnya, lihat bagian berikut.

### Tambahan: Laporan organisasi dan Perangkat (sesudah 6a5fc7e)
- Laporan organisasi: di bawah 768 px tiap bagian dilipat menjadi judul dan satu angka utama, jadi satu bulan terbaca hampir satu layar (2848 px menjadi 846 px). Bagian yang dibuka tetap terbuka saat bulan diganti. Cetak membuka semua bagian; XLSX tetap memuat semua baris. Angka utama nota dan kas hanya muncul bila ada satu badan hukum; bila lebih, yang tampil jumlah badan hukum, bukan penjumlahan uang.
- Perangkat: Jadwal pelayanan dan Backup Mentor dilipat di bawah 900 px (4122 px menjadi 2052 px dengan data yang sama), dan terbuka sendiri bila gagal dimuat. Tombol terbit kode yang ganda tinggal satu, di formulir.
- "Ubah jadwal" kini memindahkan layar dan fokus ke formulir; sebelumnya formulir terbuka di luar layar. Batal mengembalikan fokus ke baris asal.

### Tambahan: rincian pelayanan, Pengguna dan Organisasi (sesudah d758867)
- Difoto pada 376×715: Beranda, Organisasi, Pengguna, identitas, pemulihan, migrasi, Visual Studio, rincian dan formulir pelayanan (Superadmin), serta Beranda, Kantor dan Keuangan sebagai Staf dan Beranda Supervisor.
- Kelola pelayanan: di bawah 900 px rincian menggantikan daftar, sama seperti Kalender, dengan tombol "Kembali ke daftar". Fokus kembali ke kartu asal. Sebelumnya rincian terjepit di antara filter dan daftar.
- Kelola pelayanan di 900 px ke atas: daftar kembali berada di samping rincian. Sebelumnya terdorong ke bawah rincian sejak kapsul status disisipkan.
- Pengguna: filter status dan peran dilipat di bawah 721 px, dengan jumlah filter aktif.
- Organisasi: formulir Tambah program dilipat; tinggi halaman 2260 menjadi 1912 px.
- Belum disentuh: kapsul status Keuangan memakai tiga baris di HP; Kesiapan migrasi sangat panjang (5496 px) tetapi jarang dipakai.

### Tambahan: Keuangan, Volunteer dan Mitra (sesudah 784ad2c)
- Diaudit pada 376×715 dan 1365×900: 13 halaman Superadmin, 3 Supervisor, 2 Staf, beranda Mentor, ditambah 18 formulir dan tab. Tidak ada overflow, tombol di bawah 44 px, atau kolom tanpa label. Tidak ada error JS.
- Keuangan: tujuh kapsul status dilipat dalam "Filter" di bawah 768 px, dengan jumlah filter aktif. Pilihan buka/tutup bertahan setelah memilih.
- Volunteer: panah di kepala halaman menjadi "Kembali ke daftar" di rincian dan formulir (dulu ada dua tombol kembali). Keadaan kosong menjelaskan siapa yang dapat ditambahkan. Fokus pindah ke judul saat membuka dan kembali ke tombol asal.
- Mitra: kartu di HP selebar halaman. Sebelumnya padding ganda membuatnya menjorok.
- Supervisor tidak punya menu Kalender; alamat `#kalender` yang diketik langsung dialihkan ke Beranda tanpa pesan. Belum diubah.

### Tambahan: Dasbor kehadiran dan Lupa kata sandi (sesudah 7860674)
- Diaudit pada 376×715: susunan acara (mulai dan editor), undangan, dasbor, akses efektif, halaman depan, masuk, daftar, lupa kata sandi, serta absen Mentor dari kode aktivasi sampai selesai. Tanpa overflow dan tanpa error JS.
- Dasbor kehadiran: bila sekolah pertama belum punya absensi, halaman membuka sekolah berikutnya yang berisi (paling banyak 5 sekolah, satu permintaan per sekolah). Sekolah yang dipilih pengguna tidak dilewati.
- Dasbor kehadiran: lebar batang grafik dibatasi 72 px, dan rentang satu tanggal ditulis satu kali.
- Lupa kata sandi: panah kembali ke halaman masuk. "Kembali untuk masuk" di portal menuju `/#masuk`; sebelumnya ke `/msa-users.html`.

### Tambahan: ukuran layar lain dan tabel susunan acara (sesudah b89688c)
- 26 halaman Superadmin diukur pada 320×640, 768×1024, 1024×768 dan 715×376: tanpa overflow, teks tombol tidak terpotong, tanpa error JS.
- Susunan acara di layar lebar: label Cek dan Status tidak lagi terjepit menjadi satu huruf per baris. Kolom Agenda dan Aksi tetap terlihat saat tabel digulir ke samping.
- Susunan acara di HP: lima tombol tiap butir muat satu baris mulai 360 px (sebelumnya dua baris). "Batalkan setuju" masih turun ke baris kedua.
- Ruang kosong di bawah halaman susunan acara dan Field dihilangkan; di layar lebar bilah simpan tidak lagi menutupi kartu organisasi.

### Tambahan: stok satu barang dan peran lain (sesudah 9169eaa)
- Supervisor dan Staf (17 halaman, lima ukuran layar), Mentor (dua layar, empat ukuran), dan 30 dialog/tab dalam Superadmin (tiga ukuran): tanpa overflow, teks terpotong, atau tombol di bawah 44 px.
- Inventaris: "Lihat stok" sebelumnya hanya membuka daftar lokasi, dan pilihan barang hilang saat lokasi diketuk. Sekarang tampil total dan jumlah barang itu di tiap lokasi; mengetuk lokasi membuka saldonya; tombol kembali balik ke daftar itu, lalu ke Barang.
- Batas: satu permintaan API per lokasi (enam sekaligus). Perlu filter di server bila lokasi sudah ratusan.
- Laporan: di bawah 360 px nilai panjang turun ke baris berikutnya, tidak lagi menjepit labelnya.

### Tambahan: tombol, formulir kosong dan fokus keyboard (sesudah 0bee65f)
- Sekitar 100 tombol di 24 halaman Superadmin ditekan satu per satu pada 376 px, lalu 20 formulir dikirim kosong. Tidak ada tombol mati.
- Fokus keyboard hilang ke awal halaman pada lebih dari sepuluh tombol. Penyebab utama: `lockControls` (`msa-session.js`) menonaktifkan tombol yang sedang fokus tanpa mengembalikannya. Diperbaiki di sana, dan di tab susunan acara, filter Mitra/Cerita, Laporan, Rekap, serta urutan jenis mitra.
- Susunan acara: "Tambah" di Kelompok/Barang/Evaluasi langsung menaruh kursor di baris baru.
- Kalender: tombol Beranda memindahkan fokus ke judul dan menghapus `#kalender` dari alamat, jadi muat ulang tetap di Beranda.
- Formulir Divisi dan Tag: nama kosong ditegur lebih dulu, tepat di bawah isiannya (sebelumnya hanya "Alasan" yang ditegur).

### Tambahan: aplikasi Mentor dan struktur halaman (sesudah 8bfb74b)
- Mentor: pindah layar (Beranda, Absensi, Perangkat) dulu menghilangkan fokus keyboard; sekarang fokus pindah ke layar baru, dan Beranda/Perangkat selalu terbuka dari atas. "Muat ulang" di Absensi mengembalikan fokus setelah data dimuat.
- "Lihat stok" untuk barang per unit dicoba di Mode Uji: jumlah unit per lokasi, buka lokasi, dan kembali lulus.
- Struktur untuk pembaca layar diperiksa dengan skrip pada 32 tampilan portal dan 4 tampilan Mentor (nama kontrol, urutan judul, ID ganda, rujukan ARIA): satu perbaikan, nama tombol "Pekan ini" kini memuat teks yang terlihat. Pembaca layar sungguhan belum dicoba.

### Tambahan: server gagal dan koneksi putus (sesudah 1575649)

- 24 halaman dibuka dengan HTTP 500 dan koneksi putus. Beranda, Organisasi, Pengguna dan Laporan belum punya tombol ulang; sekarang ada "Coba lagi" di dekat pesannya. Beranda tidak lagi menampilkan "Failed to fetch".
- `msa-registration-ui.js` (Tinjauan identitas): bila antrean gagal dimuat, orang yang sudah masuk tetap di ruang kerja dengan "Muat ulang antrean", bukan dikembalikan ke formulir login. 401/403 tetap menampilkan login.
- `ui/msa-partners.css`, `ui/msa-assignments.css`: di formulir panjang (nota, barang, tag) pesan gagal simpan menempel di atas tombol; dulu di luar layar.
- `mentor-account.js`: absensi yang gagal tersimpan menggulir ke pesannya, dan fokus keyboard kembali ke layar Absensi sesudah status disimpan.
- Sesudah "Coba lagi" berhasil, fokus keyboard pindah ke isi yang dimuat (judul di Beranda, Organisasi dan Laporan; akun pertama di Pengguna). Dicek di Chrome komputer dan HP nyata. Sesudahnya `npm.cmd test` 481/481, `--a1`, `--stage8`, `msa-reports-ui` dan portal auth/owner/pic lulus.

### Tambahan: menyelesaikan absensi dan pesan di dalam dialog (sesudah 954aed8)

- **Bug absensi:** "Ya, selesaikan absensi" tidak melakukan apa pun bila masih ada siswa Belum Diabsen, tanpa pesan. Sebabnya penjaga lama di `mentor-attendance.js` yang tertinggal dari sebelum ATT-2; server dan teks dialog sudah mencatat mereka Tidak Hadir. Penjaga itu dihapus. Backend tidak diubah.
- `secure-mentor.js`: bila belum ada satu siswa pun ditandai, dialog menjelaskan langkahnya dan tombol selesai mati (server memang menolak).
- Sesudah koreksi, status mengingatkan bahwa absensi harus diselesaikan lagi. Sesudah selesai atau koreksi, layar bergulir ke hasilnya.
- Organisasi, Tinjauan identitas, Tinjauan pemulihan akun: pesan gagal simpan kini di dalam dialog konfirmasi; dulu tertutup dialog.
- `msa-events.js`: "Koneksi terputus" hilang begitu pengajuan ulang berhasil. Jumlah tanggal pindah ke judul dialog, tidak lagi berbingkai seperti galat.
- Alur sesi `admin-client.js` diperbaiki terpisah atas izin pengguna, lihat bagian berikut.

### Tambahan: sesi admin saat server lambat (sesudah 8a6b30d, izin pengguna 23 Des 2026)

- `admin-client.js` `resumePortal()` dulu menganggap setiap kegagalan, termasuk server yang lebih lambat dari 8 detik, sebagai "Sesi berakhir atau izin dicabut", tanpa jalan ulang. Sekarang hanya 401/403 yang mengakhiri sesi. Kegagalan lain menjadi `phase:'error'` dengan `canVerify`, sama seperti `verify()`: isi halaman tetap tertutup, tidak ada data yang diminta, dan ada tombol "Periksa kembali sesi".
- Berlaku di Perangkat dan Akun Admin. Backend, cookie dan pemeriksaan izin tidak berubah. Sesudah cek ulang, fokus keyboard pindah ke isi halaman.

### Tambahan: isian yang hilang, dua penyunting dan teks besar (sesudah 5c3170a)

- `msa-session.js`: memuat ulang atau meninggalkan halaman kini bertanya dulu bila lembar dialog berisi isian yang belum disimpan, juga untuk formulir halaman bertanda `data-guard` (Tambah program, ubah Pengguna, Tinjauan identitas, Tinjauan pemulihan, Akun Admin). Sesi berakhir, Keluar yang sudah dikonfirmasi dan ganti organisasi tidak pernah ditahan.
- Mitra, Jenis mitra, Cerita, Penugasan: bila data sudah diubah orang lain, daftar di belakang lembar ikut dimuat ulang. Dulu lembar yang dibuka lagi tetap memakai versi lama dan terus ditolak sampai halaman dimuat ulang.
- **Regresi dari 8a6b30d dibetulkan:** aturan pesan di dialog konfirmasi membuat latar pesan gagal di lembar panjang transparan, sehingga menimpa teks di bawahnya. Aturan itu kini hanya mengenai `[id$="feedback"]`.
- Teks diperbesar sekitar 150% (lebar 250 px) diukur di 28 halaman: tanpa overflow. Baris Peran dan ubin Beranda yang terjepit diberi susunan sendiri di bawah 300 px.
- Belum: Peran masih meminta muat ulang halaman bila diubah orang lain, karena perubahan yang belum disimpan ada di halaman itu sendiri.

### Tambahan: jaringan lambat dan nama panjang (sesudah bc53b1e)

- Ketuk Simpan dua kali dengan server ditunda 2,2 detik: 11 lembar dan formulir Pelayanan hanya mengirim satu kali. Tambah program tidak masuk ukuran ini karena kirimannya baru terjadi di dialog konfirmasi.
- Mitra, Jenis mitra, Cerita, Penugasan: tombol kini berbunyi "Menyimpan…" dan lembar tidak bisa ditutup selama kiriman berjalan. Dulu Escape menawarkan "Buang isian?" padahal data tetap tersimpan.
- Mentor (`secure-mentor.js`): menutup atau memuat ulang halaman saat ada absensi yang belum dipastikan server kini bertanya dulu. Keluar dari aplikasi Mentor belum memperingatkan hal ini.
- Dialog Keluar portal menyebut "Isian yang belum disimpan akan hilang." bila memang ada isian.
- Label navigasi bawah utuh pada 250 dan 320 px (dulu "Pelayanan" terpotong di keduanya).
- Nama sepanjang batas isian (kata tanpa spasi) di mitra, jenis, cerita, nota, kas, barang, lokasi, tag dan program: 28 halaman pada 360 px tanpa overflow. Judul pelayanan panjang belum dicoba.

### Tambahan: tombol Kembali dan sinyal hilang di Mentor (sesudah c8bf9c1)

- Pelayanan (`msa-events.js`): Kembali (browser atau HP) dulu langsung keluar ke Beranda saat rincian pelayanan terbuka. Sekarang menutup rincian atau formulir sunting dulu; bila ada isian, "Buang isian?" tetap muncul. Rincian yang dibuka lewat tautan dari halaman lain tetap kembali ke halaman asal.
- Mentor: bila koneksi atau sesi terputus saat ada absensi yang belum dipastikan, tanda itu hilang dari memori (aturan lama, tidak diubah). Dulu tanpa pemberitahuan; sekarang daftar yang dimuat ulang menampilkan peringatan sampai simpan berikutnya berhasil. Kirim ulang otomatis tidak dibuat karena mengubah aturan data Absensi.
- Mentor: Keluar bertanya dulu bila ada absensi yang belum pasti tersimpan.
- Teks, lama ke baru: "Hasil penyimpanan belum dapat dipastikan. Coba lagi dengan permintaan yang sama atau muat ulang data server." menjadi "Belum pasti tersimpan. Tekan Coba simpan lagi, atau muat ulang untuk melihat data di server." (tidak dipakai asersi test).
- Judul pelayanan sepanjang batas isian: Beranda, Pelayanan, Rekap dan dialog tinjau pada 360 px tanpa overflow.
- Belum: Kembali dari profil di Pengguna, buku kas, Akses dan Tinjauan identitas masih keluar ke halaman sebelumnya, karena rinciannya berada di halaman yang sama dengan daftar.

### Tambahan: peringatan sesi berakhir dan Kembali di Pengguna/buku kas (sesudah e6445ee)

- Sesi berakhir: dulu halaman portal pindah ke halaman depan tanpa penjelasan dan isian hilang. Sekarang peringatan kuning muncul 3 menit sebelumnya, juga di atas lembar yang terbuka, dengan jam berakhirnya. Lama sesi tidak diubah dan isian yang belum disimpan tetap hilang saat sesi habis.
- Saat sesi habis, halaman depan membuka form masuk dengan pesan "Sesi berakhir. Masuk kembali.". `#portal-feedback` pindah ke atas form (dulu di bawah tombol Masuk, di luar layar 360x700); pesan kata sandi salah ikut pindah.
- Kembali menutup profil di Pengguna (bertanya bila alasan sudah diisi) dan buku kas di Keuangan, bukan keluar dari halaman.
- Pencarian tanpa hasil dicek di Pengguna, Mitra, Peran, Akses, Tag dan Tambah Volunteer: ada penjelasan. Daftar Volunteer belum dicek (kotak carinya tidak terjangkau skrip).
- Belum: Kembali di Akses dan Tinjauan identitas. Aplikasi Mentor tidak memakai peringatan ini.

### Tambahan: Akses efektif di HP dan Kembali di tiga halaman lagi (sesudah d5e381f)

- Akses efektif pada layar HP: hasil sepanjang 13.033 px pada 360 px (71 izin terbuka semua). Kategori sekarang tertutup di awal dengan jumlah izinnya: 1.338 px. Tabel desktop tidak berubah.
- Akses efektif: tombol "Pilih akun lain" di hasil (HP dan tablet). Dulu tidak ada jalan kembali ke daftar akun bila hanya ada satu organisasi.
- Kembali di Akses naik satu langkah (akses, organisasi, akun); di Tinjauan identitas dan Pemulihan akun menutup tinjauan yang terbuka, bertanya dulu bila alasan sudah diisi.
- Kesiapan migrasi: catatan yang siap dilipat di bawah catatan yang perlu ditinjau atau terblokir.
- Diperiksa, tidak diubah: aplikasi Mentor memperpanjang sesi sendiri dan memberi pesan saat sesi berakhir; daftar Volunteer punya teks untuk hasil kosong (dibaca dari kode, karena data uji tidak berisi Volunteer).

### Tambahan: HP miring (sesudah 7aa23a3)

- Bar navigasi bawah menjadi satu baris (ikon di samping label) saat HP miring (tinggi ≤500 px, landscape). Bar dan jaraknya memakan 60 px, sebelumnya 88 px dari tinggi 360 px. Berlaku di portal (`msa-shell.css`) dan Mentor (`mentor-account.css`).
- Semua halaman memakai `viewport-fit=cover`, tetapi sisi kiri/kanan tidak memberi jarak untuk poni. `ui/msa-tokens.css` sekarang memberi padding `safe-area-inset-left/right` pada `html`; tanpa poni nilainya 0.
- Kolom yang difokus di lembar formulir (nota, kas, kantor, barang, mitra, cerita) tertutup tombol Batal/Simpan yang menempel saat layar pendek dan lebarnya lebih dari 600 px. Jarak gulir (`scroll-padding-bottom`) dipindah ke aturan dasar `.ptn-dialog` dan ditambah di lembar Penugasan.

### Tambahan: bentrok di Peran, bahasa pesan dan test per bagian (sesudah 24b763d, empat subagent paralel)

- Peran: bila peran sudah diubah orang lain (409 "Peran sudah berubah…"), dialog simpan berganti isi: tidak ada yang disimpan, dan "Muat versi terbaru" memuat peran itu lagi tanpa memuat ulang halaman. Kata sandi dan alasan ikut hilang dari halaman. Batal tetap menyimpan centang yang sudah diubah. 409 lain tetap seperti dulu.
- Perangkat, Kode 48 jam, Backup dan Jadwal: pesan "Hasil belum dapat dipastikan… permintaan yang sama" diganti per keadaan (belum ada jawaban pasti, ditolak server, gagal dimuat) dan menyebut tombol yang memang ada di layar.
- Kesiapan migrasi: teks alasan dan tindak lanjut dipetakan dari `code` ke bahasa yang lebih sederhana di `migration-readiness.js`; kode yang tidak dikenal tetap memakai teks server. Backend tidak berubah.
- Organisasi: konfirmasi program baru tidak lagi berbunyi "Program Program …" bila namanya sudah diawali "Program".
- Test tetap baru: Kembali di Pemulihan akun, lipatan catatan siap di Kesiapan migrasi, dan kolom lembar nota yang tidak tertutup tombol di layar 740x360.
- `tests/msa-portal-browser.mjs`: test Tab di menu Kelola pernah gagal sekali. Dugaan dari membaca kode: event `toggle` yang terlambat memindahkan fokus ke tombol tutup sesudah test memindahkannya. Test sekarang menunggu fokus pembuka itu dulu; kegagalannya sendiri tidak berhasil diulang.

### Tambahan: isian tidak hilang lagi saat bentrok atau pindah tampilan (sesudah 7fb5ea5)

- Keuangan, Inventaris dan Administrasi kantor: bila data sudah diubah orang lain (409), lembar tetap terbuka dengan isiannya dan daftar di belakangnya dimuat ulang. Mencoba lagi tidak pernah lolos dengan data lama: di Inventaris, barang, lokasi dan nomor versinya dikunci sejak lembar barang masuk/keluar dibuka.
- Undangan Volunteer: tindakan yang gagal tidak lagi menutup dialog, dan Batal bertanya dulu bila ada isian. Pembukaan pesan yang sudah tercatat tetap menutup dialog supaya tidak tercatat dua kali.
- Pelayanan: tab Beranda/Kalender/Kelola dan pilihan organisasi bertanya dulu sebelum membuang formulir yang terisi. Daftar yang gagal dimuat punya "Coba lagi". Bila pemuatan pertama halaman gagal, "Coba lagi" tampil di bawah pesannya. Pesan koneksi putus menyebut tombol yang ada di layar.
- Relawan: menampilkan atau menyimpan kontak tidak lagi mengosongkan formulir profil yang sedang diisi.
- Pemulihan akun dan Tinjauan identitas: antrean yang gagal dimuat tetap menampilkan tombol muat ulang, dan pesan "Koneksi terputus" hilang sesudah muat ulang berhasil. Kesiapan migrasi: "Coba lagi" baru; dulu pengguna portal disuruh masuk kembali padahal sesinya masih berlaku.
- Impor: pemilih berkas berbahasa Indonesia ("Pilih berkas" bergaris tepi, nama berkas tampil sesudah dipilih).
- Temuan audit yang tidak diubah: isian koreksi absensi saat bentrok (absensinya sudah berupa draf, jadi formulir koreksi tidak dipakai lagi; saat koneksi putus isiannya sudah tersimpan), alasan di Backup saat ditolak server, dan dialog akun Mentor yang tertutup oleh Back.

### Tambahan: HP miring dengan keyboard terbuka (sesudah dacdc94)

Ditemukan lewat cek HP: layar miring hanya 261 px, dan tinggal sekitar 41 px saat keyboard terbuka.

- Tombol lembar (nota, inventaris, mitra, undangan) dan bar simpan menutup kolom yang sedang diketik. Di layar setinggi 220 px atau kurang, tombol itu tidak menempel lagi dan berada di akhir formulir (`ui/msa-tokens.css`). Di Peran, menu bawah ikut hilang saat mengetik.
- Bar simpan Susunan acara (118 px) dan Peran (94 px) kini satu baris 58 px di layar miring.
- `scroll-padding` portal dan Mentor dihitung untuk HP tegak, sehingga kolom yang mendapat fokus terdorong keluar dari tepi atas. Nilainya kini menyesuaikan layar miring; kolom cari siswa bisa diketuk lagi.
- "Batal" di dialog Undangan abu-abu seperti di modul lain.

### Tambahan: angka bertitik, tanda memuat dan lembar miring (sesudah 593b2b1)

- **Salah catat uang:** mengetik "150.000" di Keuangan diterima diam-diam sebagai Rp 150, karena kolom `type="number"` membaca titik sebagai koma desimal. Semua kolom uang dan jumlah di Keuangan dan Inventaris kini membaca "150.000", "150000" dan "Rp 150.000" sebagai 150000, dan menampilkannya dengan titik setelah pindah kolom. Angka yang tidak jelas ("1.5", "2,5", "150.0") ditolak dengan pesan "Tulis angka bulat, misalnya 1.500.". Data yang terlanjur salah tidak diubah; di pilot hanya ada data fiktif.
- **Kosong padahal masih memuat:** Perangkat menulis "Belum ada kode 48 jam" dan Akun Admin menulis "0 akun Admin" sebelum datanya datang. Sekarang tertulis sedang memuat, dan jumlah baru tampil sesudah data ada. Penugasan, Tinjauan identitas, Pemulihan akun dan Kesiapan migrasi dulu tampil kosong tanpa tanda; sekarang ada tanda memuat.
- **Zona waktu:** tanggal di Beranda dan di Relawan mengikuti jam HP, sedangkan halaman lain WIB. Keduanya kini WIB.
- **Lembar di HP miring:** lembar bersama (Keuangan, Inventaris, Kantor, Mitra, Jenis mitra, Cerita, Impor, Susunan acara) lebih rapat, sehingga kolom pertama tampil utuh.

### Tambahan: Perangkat lambat (sesudah 704f45b, backend, atas permintaan pengguna)
- Penyebab: halaman Perangkat mengirim lima permintaan sekaligus. Tiap permintaan menaikkan hitungan di dokumen `pairingLimits` yang sama, dan transaction yang bertabrakan menunggu beberapa detik. Pembatasnya saja butuh 2,7–3,5 detik; kelima pembacaan tanpa pembatas selesai dalam 0,07 detik.
- `backend/device-pairing.mjs` (`limit`): permintaan dengan aksi dan identitas yang sama kini antre di dalam proses. Batas, isi dokumen dan transaction tidak berubah. Antrean tidak pernah lebih panjang dari batasnya; kelebihannya langsung ditolak 429, termasuk pada penukaran kode yang terbuka untuk umum.
- Tinjauan read-only oleh Antigravity pada versi pertama menemukan antrean tanpa batas; itu sudah dibetulkan. Versi akhir tidak ditinjau ulang.

### Tambahan: isian Volunteer, pencarian yang terlambat dan total nota (sesudah 366576d)
- `msa-volunteers.js`: menyimpan profil tidak lagi menghapus isian kontak yang belum disimpan, dan kontak yang sedang dimuat tidak lagi macet di "Memuat kontak Volunteer…". Kembali saat pencarian akun masih berjalan tidak lagi memunculkan form Tambah di atas daftar.
- Nomor WhatsApp Volunteer: keyboard telepon (`type=tel`); spasi, titik, tanda hubung dan kurung dibuang sebelum dikirim. Teks: "Format nomor WhatsApp tidak valid." → "Nomor WhatsApp harus 7–20 angka, misalnya 0812-3456-7890."; petunjuk "Format 7–20 digit (boleh diawali +), atau kosongkan." → "Isi 7–20 angka, boleh diawali +. Kosongkan bila tidak ada." Form kontak kini berjarak rapi (`ui/msa-volunteers.css`).
- `msa-assignments.js`: pencarian penerima berjalan sambil mengetik; jawaban terlambat untuk ketikan lama tidak lagi menimpa hasil yang baru (sebelumnya orang yang salah bisa tampil). Pencarian di tab Tag juga. `msa-office.js`: pencarian akun pengecualian memakai aturan yang sama dan menulis "Mencari akun…".
- `msa-finance.js`: "Total nota: Rp …" mengikuti ketikan di form nota, menggantikan petunjuk "Total dihitung otomatis dari baris barang."; angka yang tersimpan tetap dihitung server.
- Mode Uji (`tests/emulator/msa-test-build.mjs`): satu Volunteer contoh dengan kontak fiktif dan satu akun yang masih bisa ditambahkan ("calon").
- Audit read-only lewat Antigravity gagal dua kali (dibatalkan, lalu jawaban kosong); audit dikerjakan sendiri untuk Volunteer, Penugasan, Kantor, Undangan, Peran, Mitra dan Akses efektif.

### Tambahan: jawaban server yang hilang, halaman macet dan Susunan acara saat menyimpan (sesudah 70f03ab)
- **Data tercatat dua kali:** bila server sudah menyimpan tetapi jawabannya hilang, lembar menulis "Server tidak menjawab. Tidak ada yang berubah.". Pengguna yang menutup lembar dan mengisi ulang membuat nota kedua. Teks itu kini "Server tidak menjawab, jadi belum pasti tersimpan. Tekan <tombol> lagi; tidak akan tercatat dua kali.", dan daftar dimuat ulang saat lembar ditutup. Berlaku di Keuangan, Inventaris, Kantor, Cerita, Mitra, Jenis mitra, Susunan acara dan Penugasan. Peran: "Server tidak menjawab, jadi belum pasti tersimpan. Ketik kata sandi, lalu coba lagi.".
- Daftar yang gagal dimuat di modul yang sama kini menulis "Server tidak menjawab. Coba lagi." (dulu "… Tidak ada yang berubah[ pada data …]."), karena bisa muncul tepat sesudah penyimpanan yang belum pasti.
- Penugasan, Mitra dan Jenis mitra dulu membuat `requestId` baru tiap kali tombol ditekan (di Penugasan juga ID penugasan, divisi dan tag). Keduanya kini tetap selama lembar terbuka, sehingga menekan lagi tidak membuat data ganda.
- 409 "ID pengajuan telah digunakan." di dalam lembar (isian diubah sesudah jawaban hilang) kini "Kiriman pertama tadi sudah tersimpan. Isian yang Anda ubah sesudahnya belum. Tutup lembar ini, lalu periksa datanya.".
- **Macet di "Memuat…":** koneksi putus saat membuka lokasi atau barang di Inventaris, atau buku kas di Keuangan, kini menampilkan pesan gagal dengan "Coba lagi".
- **Susunan acara:** yang diketik selama penyimpanan berjalan hilang saat jawaban datang, padahal bar menulis "Tersimpan". Editor kini terkunci sampai jawaban datang. Lembar terbitkan, pulihkan dan template tidak bisa ditutup saat sedang mengirim, dan tombolnya menulis "Memproses…".
- Inventaris: laporan bulanan yang terbuka ikut diperbarui sesudah barang masuk atau keluar. Keuangan: "Bayar nota" menulis "Memuat nota…" dan ketukan kedua diabaikan. Kalender Pelayanan: ‹ dan › dengan tanggal kosong kembali ke minggu ini, bukan galat "Invalid time value".
- **"Coba lagi" tanpa tanda (ditemukan di HP, sesudah f77c03e):** pesan gagal yang lama tetap tampil beberapa detik sesudah tombol ditekan, dan di Inventaris daftar lokasi sempat menyusut. Tombolnya kini menulis "Memuat…" sampai jawaban datang (semua `button[data-act^=retry]`, di `msa-session.js`), dan tab Stok hanya memuat ulang bagian yang gagal.
- Pelayanan: pilihan "Kelompok yang melayani" tidak tampil lagi saat membuat pelayanan lewat jadwal berulang, karena isinya tidak pernah dikirim (API seri belum menerimanya); pilihan itu tetap ada saat menyunting draf. Hanya terlihat bila `ABC_MSA_EVENT_GROUPS` aktif.

### Tambahan: kembali ke aplikasi tidak lagi menghapus pekerjaan (sesudah 5149bd9)
- **Mentor (absensi):** tiap kali halaman dibuka lagi (misalnya sesudah pindah ke WhatsApp), daftar siswa dimuat ulang dari awal. Siswa yang sudah dipilih, isi pencarian dan posisi layar hilang. Bila lembar "Tinjau dan selesaikan absensi" sedang terbuka, tombol "Ya, selesaikan absensi" menutup lembar **tanpa mengirim apa pun dan tanpa pesan**. Izin dan data kini diperiksa di belakang layar; bila tidak ada yang berubah, semuanya tetap. Bila daftar memang harus dimuat ulang, menekan tombol itu menampilkan "Konfirmasi tadi belum dikirim karena daftar dimuat ulang. Periksa daftar ini, lalu ulangi." Berlaku juga untuk Koreksi.
- **Akun Admin dan Perangkat:** pemeriksaan sesi (tiap 45 detik dan saat halaman difokus) mengosongkan halaman. Isian akun baru, alasan backup, pilihan dan posisi layar hilang, dan jawaban server yang sedang ditunggu dibuang. Pemeriksaan tetap sesering dulu, tetapi halaman tetap terbuka bila jawabannya sama. Sesi yang ditolak (401/403), server yang gagal menjawab dan izin yang berubah tetap menutup atau memuat ulang halaman.
- Perangkat: kode aktivasi tetap disembunyikan saat sesi diperiksa, sesuai README (M2B.5B). Teks di samping kode kini menyebutkannya, dan pesan sesudahnya menyebut langkah berikutnya. Alasan backup tidak hilang lagi saat memilih kelompok. Daftar perangkat tidak dimuat ulang otomatis lagi; pakai "Muat ulang perangkat" (README: refresh status perangkat manual).
- Akun Admin: bila pembuatan akun gagal (misalnya email sudah dipakai), email, tindakan dan cakupan tetap terisi sesudah "Muat ulang akun". Kata sandi tidak disimpan.
- **Beranda:** "Coba lagi" pada jadwal dan "Periksa ulang izin" saat offline melempar pengguna ke layar masuk, padahal sesinya masih sah. Halaman kini tetap terbuka dengan pesan koneksi. "Perlu tindakan" yang gagal dimuat dulu hilang begitu saja (seolah tidak ada tugas); kini ada pesan dan "Coba lagi". Kembali ke halaman tanpa perubahan tidak menggambar ulang menu dan jadwal.
- **Field susunan acara:** halaman yang dibuka lagi memeriksa versi terbit terbaru; bila ada, daftar diganti, ada catatan "Susunan acara diperbarui ke versi N", dan centang pemeriksaan nama harus diulang. Daftar hanya digambar ulang bila penanda "sekarang/berikutnya" berpindah (dulu tiap 30 detik).
- Dasbor: permintaan data kini berhenti sesudah 15 detik dengan pesan gagal, bukan "Memuat dasbor…" tanpa akhir.

### Tambahan: temuan cek HP dan tinjauan silang (sesudah e1c9c25)
- Commit e1c9c25 dicek di HP dengan pindah aplikasi sungguhan, lalu tiga commit terakhir ditinjau silang (hanya membaca). Yang dibetulkan:
- **Absensi Mentor:** pesan "Konfirmasi tadi belum dikirim…" hilang bila daftar sempat gagal dimuat lalu "Coba lagi" ditekan, dan bisa muncul di kelompok lain. Pesan itu kini terikat pada kelompoknya. Bila izin satu kelompok berakhir saat lembar tinjau terbuka, lembar ditutup dan alasannya ditulis. Mengetik di pencarian tidak terputus oleh pemeriksaan izin. "Keluar" yang ditekan saat pemeriksaan berjalan tidak lagi diabaikan.
- **Beranda:** "Coba lagi" pada jadwal mengosongkan "Perlu tindakan". Bila izin pelayanan berakhir, jadwal dan tombol dari jawaban lama kini hilang.
- **Sesi admin:** dua pemeriksaan yang bertumpuk (fokus dan jaringan pulih bersamaan) dapat menutup halaman karena jawaban lama. Kini hanya pemeriksaan terbaru yang menentukan.
- **Perangkat dan Field:** pemberitahuan muncul di atas halaman, di luar layar bila pengguna sudah menggulir. Kini juga tampil di bawah layar, di atas menu. Field juga memberi tahu bila tanggal, waktu atau PIC berubah tanpa versi baru.
- **Akun Admin:** isian akun baru yang gagal dibuat kini juga bertahan bila pemeriksaan sesi sesudahnya tidak dijawab (tanpa kata sandi; dibuang bila akun lain yang masuk).
- **Jawaban server yang hilang:** Susunan acara mengirim ulang simpanan pertama dulu bila isinya diubah lagi, jadi tidak ada konflik dengan simpanan sendiri. Draf pelayanan baru tidak menjadi dua bila isinya diubah sesudah jawaban hilang. Check-in/out kantor yang ditekan lagi melaporkan "tadi sudah tercatat", bukan galat. Peran tidak lagi menyalahkan orang lain untuk perubahan yang mungkin milik sendiri. Urutan jenis Mitra memberi pesan bila koneksi putus.
- **Tinjauan kedua (perbaikan di atas sendiri), delapan kasus tepi dibetulkan:** Susunan acara menganggap jawaban 5xx atau jawaban tanpa isi sebagai "belum pasti tersimpan", jadi suntingan berikutnya tidak lagi berakhir sebagai konflik palsu; template yang namanya diubah sesudah jawaban hilang tidak tersimpan dua kali; "Keluar" yang menunggu pemeriksaan tetap dijalankan bila pemeriksaannya gagal, dan bertanya dulu bila ada absensi yang belum pasti tersimpan; akun Admin yang ternyata sudah dibuat tidak ditawarkan lagi di formulir; pesan "Kelompok X tidak lagi tersedia" hilang bila kelompoknya kembali; kegagalan simpan Peran tidak lagi menempel pada peran lain.
- Belum dibetulkan karena menyentuh `backend/`: `backend/msa-inventory-units.mjs` baris 65. Penjaga yang izinnya hanya per lokasi menekan "Terima" lagi sesudah jawaban hilang akan mendapat 403, padahal barangnya sudah diterima.

### Tambahan: batas formulir, daftar panjang dan tautan langsung (sesudah 0b76d48)
- Audit hanya-baca dijalankan lewat Codex (tautan/tab/waktu, volume data) dan Antigravity (formulir dibanding validator server), karena kuota Claude 74 %. Tiap temuan dicek ulang di kode sebelum dibetulkan.
- **Nota:** formulir hanya memuat 5 baris barang, padahal server menerima 50. Tombol "Tambah baris" menambah sampai 50. Jumlah di atas 100.000 dan harga di atas 1.000.000.000 ditolak di kolomnya, bukan dengan "Data nota tidak valid" tanpa petunjuk. Ini menutup keterbatasan yang tercatat di `2026-12-14-claude-finance-ui.md`.
- **Buku kas:** hanya 50 entri terbaru yang bisa dibuka. "Muat riwayat lebih lama" menambah sisanya; fokus pindah ke entri tambahan pertama (berlaku juga untuk riwayat stok).
- **Unit aset:** lokasi dengan lebih dari 100 unit menampilkan dan mencetak label 100 unit pertama saja, tanpa tanda. Kini semua unit dibaca.
- **Pesan di kolom yang salah, bukan penolakan umum server:** pinjaman per unit tanpa unit dipilih atau tanpa unit tersedia; transfer dengan lokasi asal = tujuan; tag unit dengan spasi; nomor WhatsApp mitra terlalu pendek (spasi, tanda hubung dan kurung kini dibuang sebelum dikirim, jadi `0812-3456-7890` diterima); email tanpa domain; nama mitra, tema dan jenis kegiatan satu huruf; isian wajib yang hanya berisi spasi (semua formulir).
- **Pelayanan:** pelayanan baru dari `#baru` dan Beranda dimulai pada organisasi yang sedang aktif, bukan organisasi pertama di daftar. Daftar dan kalender yang ditolak dengan alasan (misalnya batas data) menampilkan alasan itu, bukan "Periksa koneksi atau filter".
- **Absensi kantor:** halaman yang dibiarkan terbuka melewati tengah malam WIB kini berpindah ke hari baru sendiri. Nama organisasi tampil di bawah judul bila akun punya lebih dari satu, karena halaman ini tidak punya pemilih organisasi.
- **Keuangan:** tautan ke bagian yang tidak diizinkan membuka bagian lain dan menyebutkan alasannya.
- Belum dibetulkan karena menyentuh `backend/`: (1) `backend/msa-events.mjs` `list()` gagal seluruhnya sejak pelayanan ke-201 dalam satu organisasi, dan filter tidak menolong karena diterapkan sesudah batas (sudah dibetulkan, lihat bagian berikut); (2) `backend/msa-inventory-stock.mjs` `orgMonth()` gagal sejak 1.001 dokumen stok, sehingga Laporan organisasi dan XLSX tidak tersedia; (3) `backend/msa-inventory-stock.mjs` daftar stok satu lokasi gagal sejak 301 barang.
- Belum dibetulkan karena menyentuh alur masuk (perlu keputusan): tautan ke halaman tertentu yang dibuka sebelum masuk berakhir di Beranda sesudah masuk.

### Tambahan: lebih dari 200 pelayanan (sesudah aa1c74d, backend, atas permintaan pengguna)
- **Akibatnya lebih luas dari laporan awal.** Profil portal membaca semua pelayanan dari setiap organisasi untuk setiap akun. Begitu satu organisasi punya 201 pelayanan, semua akun gagal masuk ke portal (409 "Batas data pilot tercapai"). Beranda, daftar Pelayanan, Mitra (daftar dan detail) dan katalog Penugasan gagal dengan cara yang sama. Satu impor riwayat boleh membuat 2.000 draf, jadi batas ini bisa tercapai dalam sekali impor. Terbukti lewat HTTP di emulator pada aa1c74d.
- **Batas baru 5.000** (`serviceLimit` di `backend/msa-core.mjs`) untuk pembacaan "semua pelayanan satu organisasi", sama dengan batas rekap dan impor. Di atas itu jawabannya tetap 409 dengan alasan. Batas 200 untuk data lain tidak berubah.
- **Profil portal** kini hanya membaca pelayanan yang mencatat keanggotaan akun itu sebagai PIC. Hak akses tidak berubah: pemetaan lama memang hanya memakai baris itu.
- **Katalog Penugasan** memuat kewenangan sekali lalu menilai semua pelayanan, bukan membaca ulang sekitar belasan dokumen per pelayanan. Sesi diperiksa lagi di akhir.
- **Urutan:** daftar Pelayanan, draf di Beranda dan pilihan pelayanan di Penugasan kini mulai dari pelayanan berikutnya, lalu mundur dari yang terakhir lewat. Sebelumnya riwayat tertua tampil lebih dulu (Penugasan: urutan ID).
- **Halaman:** daftar menggambar 100 kartu, lalu "Tampilkan … lagi". Bagian "Lihat … lainnya" di Beranda pelayanan menggambar 100 kartu pertama.
- **Sengaja tidak diubah:** kalender tetap 200 pelayanan per rentang (pesannya jelas dan rentang bisa dipersempit). Batas 200 penugasan per organisasi ditangani di bagian berikut. Alat migrasi `backend/msa-authz-migrate.mjs` tetap menolak organisasi dengan lebih dari 200 pelayanan, karena menaikkannya bisa memberi satu PIC lebih dari 200 penugasan aktif dan mengunci akunnya.

### Tambahan: lebih dari 200 penugasan (sesudah fb6fbdc, backend, atas permintaan pengguna)
- **Sebelumnya:** penugasan ke-201 dalam satu organisasi ditolak, termasuk hitungan yang sudah berakhir. Dengan tiga orang per pelayanan itu tercapai pada sekitar 67 pelayanan.
- **Menaikkan angkanya saja tidak aman.** Penugasan yang sudah lewat tetap berstatus `active` sampai ada yang mengakhirinya, dan setiap permintaan akun membaca semuanya. Dari 201 baris, akun itu gagal masuk sama sekali. Batas per organisasi selama ini ikut mencegahnya.
- **Batas baru:** tidak ada lagi batas per organisasi. Satu pelayanan atau program paling banyak 200 penugasan (termasuk yang berakhir), satu orang paling banyak 1.000 (`accountDutyLimit`, semua organisasi, termasuk yang sudah lewat). Penugasan baru ditolak dengan alasannya sebelum akun orang itu ikut terkunci.
- **Tidak ada lagi pembacaan semua penugasan satu organisasi:** simpan dan daftar tim membaca per pelayanan; ukuran tim di daftar Pelayanan hanya dibaca untuk pelayanan yang belum lewat tujuh hari; rangkuman bulanan Volunteer membaca per pelayanan bulan itu; daftar undangan membaca tim pelayanan itu saja; riwayat Volunteer membaca per orang di organisasi itu.
- **Penilaian izin** tidak lagi memuat penugasan yang masa berlakunya sudah lewat. Hak akses tidak berubah: baris itu memang tidak pernah memberi izin. Untuk akun yang hanya punya akses lewat penugasan, kewenangan dibaca sekali, bukan sekali per pelayanan.
- **Halaman Volunteer:** riwayat menampilkan 10 penugasan terbaru, sisanya lewat "Lihat … penugasan sebelumnya", supaya riwayat undangan tetap terjangkau.
- **Belum diubah:** orang yang mencapai 1.000 perlu dirapikan operator, karena halaman tidak memberi menu "Akhiri" untuk penugasan yang sudah lewat. Jenis dan status di riwayat Volunteer ditangani di bagian berikut. Undangan tetap paling banyak 200 per orang. Alat migrasi `backend/msa-authz-migrate.mjs` tetap berhenti di 200 baris.

### Tambahan: teks riwayat Volunteer (sesudah dc7407f, tampilan saja)
- Jenis penugasan tampil sebagai "PIC pelayanan", "Tim pelayanan", "Tim divisi", "PIC program" atau "Penjaga gudang"; jenis yang belum dikenal menjadi "Penugasan lain", bukan kodenya.
- Status tampil sebagai "Dicabut", "Berakhir" atau "Belum berakhir". Penugasan yang masanya sudah lewat kini "Berakhir", walau di data masih `active`.
- Sengaja "Belum berakhir", bukan "Aktif": API riwayat tidak memberi tahu apakah penugasan perlu diberikan ulang, sedangkan halaman Penugasan menampilkannya.
- Kartu riwayat belum menyebut nama pelayanan atau programnya; itu ditangani di bagian berikut.

### Tambahan: nama pelayanan dan program di riwayat Volunteer (sesudah 91c59c0, backend, atas permintaan pengguna)
- Kartu "Riwayat penugasan" kini diawali nama pelayanan atau program, dan kartu "Riwayat undangan" diawali nama pelayanannya.
- **Izin:** nama hanya dikirim kepada akun yang memang bisa membacanya di tempat lain. Nama pelayanan perlu `invitations:send` atas pelayanan itu, atau `organization:read` bersama `events:read` untuk seluruh organisasi. Nama program perlu `programs:read` untuk seluruh organisasi. Tanpa izin itu kartunya tetap tampil tanpa nama. Pembatasan per program tetap berlaku.
- Program yang sudah diarsipkan tetap menyebut nama riwayatnya.
- Data pelayanan dan program dibaca sekali untuk semua kartu, bukan satu per satu per undangan.
- **Belum diubah:** nama gudang pada "Penjaga gudang" tidak ditampilkan. Tanggal pelayanan ditangani di bagian berikut. Peran Staf tidak punya `programs:read`, jadi akun yang hanya punya peran itu tidak melihat nama program.

### Tambahan: tanggal pelayanan di riwayat Volunteer (sesudah 2ffa890, backend, atas permintaan pengguna)
- Kartu penugasan dan kartu undangan kini memuat "Tanggal pelayanan". "Periode" tetap berarti masa berlaku penugasan, yang bisa berlanjut sampai tujuh hari sesudah pelayanan.
- Tanggal mengikuti izin yang sama dengan nama pelayanan: tanpa izin itu, nama dan tanggal sama-sama tidak dikirim. Penugasan program tidak punya tanggal pelayanan.
- Urutan kartu tidak berubah: menurut awal masa berlaku penugasan, bukan menurut tanggal pelayanan.

### Tambahan: sheet, malam tahun baru, kode mentah dan pembaca layar (sesudah 1fb7b76, tampilan saja)
Audit oleh tiga subagent read-only (kode mentah, tanggal di pergantian tahun, berkas ekspor) dan sweep semua halaman dengan tiga peran. Yang bisa dibetulkan tanpa `backend/`:
- **Sheet rundown:** kolom yang tidak ada di tab tidak lagi mengosongkan brief, isyarat, rincian, pendukung atau kebutuhan di MSA. Kolom "DETAILS / TOOLS" (FIELD Pojok Ceria, juga di workbook unduhan MSA) dibaca sebagai brief.
- **Lewat tengah malam:** pelayanan yang selesai sesudah 24.00 tidak lagi dianggap seluruhnya persiapan saat diambil dari FIELD. Penanda "Sekarang/Berikutnya" di Field tetap jalan sampai butir terakhir selesai, juga pada tanggal berikutnya.
- **Absensi kantor:** staf yang masuk kemarin dan belum check-out melihat "Check-out kemarin" sampai pukul 05.00 WIB, di samping "Check-in hari ini". Sesudah itu lewat Koreksi seperti biasa.
- **Pengganti Mentor:** sesi, riwayat dan rencana urut tanggal; sesi terdekat yang terpilih, bukan sesi acak.
- **Penugasan:** tanggal batas terakhir yang ditawarkan dialog tidak lagi ditolak oleh pratinjaunya sendiri.
- **Pinjaman:** "Kembali paling lambat" tidak bisa tanggal yang sudah lewat (hanya di formulir; server belum memeriksa).
- **WhatsApp:** nomor yang tersimpan tanpa 0 di depan (`812…`) di kontak mitra membuka nomor Indonesia, bukan +81. Formulir kontak Volunteer menolak nomor seperti itu.
- **Teks:** masalah dan tanggal pada pratinjau impor memakai nama kolom dan kalimat, bukan kode. Kartu pelayanan menyebut tahun bila bukan tahun ini, dan "jam belum dicatat" bila jamnya kosong (hasil impor). "Asia/Jakarta" menjadi WIB, tanggal perangkat ditulis lengkap, `device-pairing` hilang, ID lokasi atau barang yang diarsipkan diganti kalimat, dan galat jaringan pada pencarian akun kantor berbahasa Indonesia.
- **Pembaca layar:** daftar rekap, Volunteer, mitra, pelayanan dan pengguna tidak lagi dibacakan seluruhnya setiap kali filter berubah; hanya jumlahnya ("12 mitra").

### Tambahan: tujuh temuan backend (sesudah fef0975, backend, atas permintaan pengguna)
- **Workbook rundown:** jam di RUNDOWN dan FIELD kini mengikuti batas persiapan di MSA (`prepUntilItemId`), bukan nama agenda "Persiapan Tim". Kolom baru PERSIAPAN (S) menyatakannya per butir, dan sync membacanya kembali. Zona waktu mengikuti pelayanan, "Dibawa oleh" ikut, dan sel Dokumentasi berisi orangnya (tautannya tetap di REKAP). Brief yang kosong di FIELD tidak lagi tampil sebagai 0. Nama cerita kini terisi: sebelumnya selalu kosong, karena kode membaca `name` sedangkan katalog cerita menyimpan `title`.
- **Field:** "Sekarang/Berikutnya" memakai zona pelayanan (WIB, WITA, WIT).
- **Rekap dan laporan organisasi:** pelayanan yang dibatalkan tetap ada di daftar rekap, tetapi tidak ikut dihitung di total rekap maupun laporan bulanan; rekap menyebut jumlahnya. Bagian Volunteer di laporan bulanan mengikuti aturan yang sama. Organisasi, periode dan cerita terisi untuk pelayanan yang dibuat di MSA.
- **Ekspor rekap:** tanggal dan jam berupa sel tanggal dan jam, jadi berkasnya bisa diimpor lagi. Pelayanan yang dibatalkan ditulis "Dibatalkan" di kolom Catatan; saat diimpor, baris seperti itu perlu dicentang dulu dan tidak membuat penggantinya dianggap duplikat.
- **Impor:** laporan galat CSV memakai nama kolom dan kalimat Indonesia dengan pemisah titik koma. Sesudah pembatalan, pelayanan yang dipertahankan disebut nama dan tanggalnya. Hitungan pembatalan tidak lagi bisa berlipat bila transaction diulang.
- **Undangan WhatsApp:** nomor lama `812…` tanpa 0 menjadi nomor Indonesia; nomor dengan `+` tetap apa adanya.
- **Mitra:** "Terakhir" hanya dari pelayanan yang sudah mulai dan tidak dibatalkan. Draf yang sudah lewat tetap dihitung, karena semua hasil impor berstatus draf.
- **Akses efektif:** tanggal berakhir menyebut tahun. **Pinjaman:** server menolak tanggal kembali yang sudah lewat (400).
- **Nama, bukan UID:** audit Pengguna, riwayat pelayanan, riwayat pendaftaran, Perangkat Mentor dan backup menampilkan nama. Audit Pengguna menulis perubahan dengan kata, bukan JSON, dan hanya di sana username ikut tampil. Nama pengubah di riwayat pelayanan hanya dikirim kepada penyunting.

### Tambahan: alur per modul (sesudah e97ef1e, tampilan saja)
- **Isian tidak hilang:** tinjauan identitas dan Pengguna bertanya dulu sebelum membuka akun lain, dan "Muat ulang" menjaga isian. Impor mengingat pilihan program dan alasan sesudah "Kembali". Penugasan backup yang ditolak server (400, 409, 429) tetap terisi, dengan alasannya di dekat tombol. Kode aktivasi yang baru diketik sebagian tetap ada saat Mentor kembali dari aplikasi chat (hanya di memori).
- **Tombol Kembali:** panah di Mitra, Peran dan Volunteer benar-benar mundur satu langkah, jadi Kembali di HP tidak membuka lagi yang baru ditutup. Di Inventaris, Kembali membatalkan pilihan lokasi atau barang terakhir dulu, juga dari tab lain.
- **Pelayanan:** Kembali dari pelayanan yang dibuka di Beranda pelayanan menuju Beranda lagi. Batal sesudah "Sunting pelayanan" kembali ke detailnya. Filter dan chip status tetap saat berpindah tab dalam organisasi yang sama. Panah di Susunan acara, Field dan Undangan menuju pelayanannya, bukan ke halaman depan.
- **Penugasan:** "Tugaskan ulang" membuka program yang perlu PIC baru (dulu program pertama) dan mengakhiri penugasan lamanya.
- **Susunan acara:** riwayat versi tertutup sebelum pesan "Simpan atau buang perubahan"; galat saat membuat susunan digulir ke layar; tanggal ditulis dengan nama bulan.
- **Perangkat:** daftar perangkat dan kode aktivasi diperbarui sendiri saat admin kembali ke halaman. Dialog pencabutan selalu mulai kosong.
- **Lain-lain:** rekap di halaman terbaru dulu (urutan ekspor tetap); pencarian Peran tetap sesudah membuka satu peran; kartu "Hasil impor" hilang sesudah impornya dibatalkan; formulir Volunteer terkunci selama menyimpan; teks tombol dialog konfirmasi tidak lagi patah jadi dua baris di layar sempit.

## Kontrak yang berubah (mandatory, for other agents)
- Baru: `POST /api/stage9a/organizations/{org}/events/{event}/rundown/sheet` dengan `{url}` → `{url, sheet}`. `header.sheetUrl` opsional; tidak ikut saat rundown disalin.
- Riwayat, template dan unduh workbook pindah ke bawah panel tab. Naik/Turun hanya ikon; nama aksesibelnya tetap.
- `data-action="roster-other"` dihapus. `roster-mark` memakai `data-id` yang sama.
- `#calendar-export-form` kini di dalam `<details id="calendar-export">`. ID baru: `#calendar-rundown`, `#calendar-invitations`, `#ptn-filter`.
- `#account-device` memuat "Hapus izin lokal perangkat" di dalam `details.account-device-help`.
- `data-act="change-candidate"` baru; `#vol-cand-q` tidak ada selama akun terpilih. Opsi `#device-visit` memakai tanggal Indonesia, `value` tetap.
- Baru di Field: `data-jump`, `data-act="to-share"`. `.fld-item` kini `tabindex="-1"`.
- Test, lama → baru: klik `#account-nav-attendance` setelah associate → tidak perlu, daftar siswa terbuka sendiri (4 file). Ekspor kalender dan filter Mitra/Volunteer → buka `summary` dulu.
- ID baru di tinjauan identitas: `#scope-pick`, `#scope-pick-field`; daftar nama dibaca dari `GET /api/admin/pairing-context` yang sudah ada. Kelas baru `.fin-detail`, `#registration.is-sent`.
- Perangkat: `#device-school` dan `#device-visit` bisa sudah terisi saat halaman dimuat. `admin-calendar.js`, `admin-backup.js` dan `admin-accounts.js` kini mengimpor `dayText` dari `admin-activation.js`.
- `GET /api/portal/session`: bentuk `organizations[].assignments` tetap `{label, until}`, isinya bertambah. Akun tanpa izin apa pun tetapi punya tugas aktif (misalnya Volunteer) kini melihat organisasinya dengan `modules: []`; sebelumnya organisasi itu tidak muncul. Izin akses tidak berubah. Label "PIC Pelayanan Pelayanan X" diringkas menjadi "PIC Pelayanan X".
- Test, lama → baru: `tests/msa-portal-browser.mjs` (pic) membuka link jadwal pertama → link `event=fictional-pic-upcoming`. Sebelum pukul 09.00 WIB dua pelayanan fiktif hari ini masih "mendatang" dan tampil lebih dulu, jadi test lama gagal di jam itu.

- Penugasan per pelayanan (23 Des): `GET /api/stage9a/organizations`, `.../options`, `.../events`, `.../events/{id}`, `/api/stage9b1/.../events/{id}` dan `/api/stage9b2/dashboard` kini juga menerima PIC, tim dan divisi yang ditugaskan, hanya untuk pelayanannya. `organizations[].permissions` di katalog adalah gabungan tugasnya; server tetap memeriksa tiap pelayanan. `options.pics` kosong untuk yang hanya melihat.
- `GET /api/portal/session`: `assignments[]` pada pelayanan punya `href` tambahan, dan `modules` memuat `/msa-events.html` selama tugas itu aktif (sebelumnya `[]`). `events.authority` menambah `heldEvents` dan `dutyOrganizations`.
- Test, lama → baru: `tests/msa-authz-store.test.mjs` "penugasan event-pic tidak melebar lewat jalur program" (`false`) → PIC pelayanan membaca pelayanannya (`true`), pelayanan lain di program yang sama tetap `false`. `tests/msa-access.test.mjs`: `assignments[0]` kini memuat `href`.

- `GET /api/stage9b1/catalog` dan `/api/stage9b1/calendar` (23 Des): bentuk tetap, isinya bertambah organisasi dan pelayanan yang ditugaskan. `programs` di sana hanya program tugasnya. `events.authority` menambah `readScope`, `dutyRows`, `dutyOrganization`.

- `#event-filters` kini di dalam `<details id="event-filter-details">`, form Rekap di dalam `<details class="ptn-filter">`. Di HP, buka dulu sebelum mengisi. `#event-org-wrap` dan `#calendar-org-wrap` disembunyikan untuk akun satu organisasi. `#account-form` tidak ada sampai tombol `[data-account=new]` atau `[data-account=edit]` ditekan. Test old → new: `msa-event-content-type-ui`, `msa-event-groups-ui`, `msa-recap-ui`, `msa-recap-browser` membuka filter dulu; `msa-portal-browser` memeriksa daftar akun tampil sebelum formulir.
- Laporan: `[data-section]` kini `<details>`, judul di `<summary>`, tertutup di HP. Perangkat: `<details data-fold="schedule|backup">`; tombol `[data-activation=issue]` dihapus, pakai tombol submit `#device-issue-form`. Judul Backup Mentor pindah dari `admin-backup.js` ke `msa-devices.js`. Test old → new: `msa-reports-ui` membuka bagian dulu; `msa-portal-browser` menerbitkan kode lewat formulir dan memeriksa lipatan serta fokus Ubah jadwal.
- `#event-back` di rincian pelayanan (HP saja); `#msa-state-filter` dan `#msa-role-filter` kini di dalam `<details id="msa-filter-details">`; isi `#core-program-form` di dalam `<details id="core-program-add">`. Test old → new: `msa-event-content-type-ui` dan `msa-event-groups-ui` kembali ke daftar dulu; `msa-a1-ui`, `msa-a2-2-ui`, `msa-stage8-ui` dan `msa-portal-browser` membuka lipatan dulu.
- `#rc-filter` membungkus kapsul status nota; `data-filter` tetap. Tombol `data-act="back-list"` di Volunteer pindah ke kepala halaman dengan nama yang sama. Test `msa-finance-ui` dan `msa-volunteers-browser` mendapat asersi baru, tanpa asersi yang dilonggarkan.
- `#recovery-home` baru di `account-recovery.html`. `msa-portal-browser` mendapat asersi baru untuk panah itu dan pemilihan sekolah di dasbor.

- `msa-inventory.js`: `data-act="place-open"` baru (buka lokasi tanpa melepas barang); `item-stock` kini mengosongkan pilihan lokasi dan menambah satu entri riwayat browser. API tidak berubah.

- `lockControls` mengembalikan fokus ke tombol/select yang ditekan bila aksi tidak memindahkan fokus; isian teks sengaja tidak, agar keyboard HP tidak terbuka. Pesan "Nama divisi/tag wajib diisi." kini di bawah isian nama.

- `mentor-account.html`: `#account-profile`, `#account-device`, `#account-attendance` mendapat `tabindex="-1"` dan `aria-label`; `#account-attendance` juga `role="region"`. ID dan hash tidak berubah. `aria-label` `#calendar-today`: "7 hari mulai hari ini" → "Pekan ini, 7 hari mulai hari ini".

- Tombol baru: `#portal-schedule-retry` (Beranda), `#core-retry` (Organisasi), `[data-retry]` (Pengguna), `[data-act=retry]` (Laporan). Teks gagal Beranda: "Gunakan Periksa ulang izin untuk mencoba kembali." → tombol "Coba lagi"; `tests/msa-portal-browser.mjs` ikut diubah. `#portal-refresh` tetap ada di menu Akun.

- `mentor-attendance.js`: `mutate('finalize')` kini mengirim permintaan walau ada siswa `unmarked` (dulu diabaikan); `state` `not-started` tetap diabaikan. `#attendance-status` mendapat `data-done`. ID baru: `#core-confirm-feedback`, `#confirmation-feedback`, `#recovery-confirm-feedback`. Teks lama `#recurrence-feedback` "N tanggal. Periksa semuanya sebelum mengonfirmasi." → judul "Tinjau N tanggal pelayanan".

- `createAdminClient().resumePortal()`: galat selain 401/403 kini `phase:'error', canVerify:true` (dulu `expired`).

- `msa-session.js`: ekspor baru `msaStaleText`; atribut baru `form[data-guard]`. Halaman yang keluar sendiri harus mengirim event `msa-session-ended` lebih dulu agar tidak ditahan. Teks 409 "… sudah berubah. Muat ulang sebelum mencoba lagi." di empat modul di atas diganti `msaStaleText`; teks 409 lain tetap dari server.

- `msa-session.js`: dialog yang memuat `form[aria-busy="true"]` tidak dapat ditutup lewat Escape, tepi atau `[data-close]`. Modul harus melepas `aria-busy` di `finally`.

- `--nav-height` dan `--nav-clearance` lebih kecil (52 px dan 80 px) saat HP miring; pakai token ini, jangan angka tetap, untuk elemen yang duduk di atas bar bawah.
- `msa-session.js`: `askThenClose(close)` baru. `historyStep` juga dipakai `msa-access.js`, `msa-registration-ui.js` dan `account-recovery.js`. `.acc-group` di Akses tidak lagi `open` di awal.
- `msa-session.js`: `historyStep(close)` baru (dipakai `msa-events.js`, `msa-users.js`, `msa-finance.js`), `takeSessionEnded()` dan `#msa-session-warning` baru; kunci sessionStorage `msa-session-over`.
- `history.state.msaStep` menandai langkah Kembali; `secure-mentor.js`: `reset(signedOut)`, `unsent()` dan `#attendance-lost` baru.
- `tests/stage3.mjs <flag> --part=api|ui` baru: `api` = hanya file API; `ui` = hanya file Chrome. Keduanya tanpa cek sintaks dan unit, jadi jalankan juga `npm.cmd run check` dan `npm.cmd test`. Hanya untuk flag yang punya keduanya. Baris PASS menyebut bagian mana yang jalan; satu bagian bukan pengganti suite penuh.
- Worktree untuk subagent jangan ditaruh di `.claude/`: guard menolak alat Edit di jalur itu (PROTECTED_PATH), sedangkan tulisan lewat shell tidak diperiksa oleh aturan yang sama. `delegate.mjs` juga menolak worktree di luar folder proyek (PARENT_UNAUTHORIZED), jadi pekerja Antigravity/Codex jalan satu per satu di folder utama dengan `--scope`; shell orchestrator di folder itu tertahan selama pekerja jalan.
- CSS bersama: `@media(max-height:220px)` di `ui/msa-tokens.css` membuat `.ui-sheet__actions`, `.inv-actions`, `.ui-savebar`, `.ui-actionbar`, `.rdn-savebar`, `.ptn-err` dan `.ui-field__error` `position:static`. Bar baru yang menempel di bawah perlu ditambahkan ke daftar itu.
- `msa-session.js`: `uiNumber(id,name,{min,value,required})`, `readNumber(text)` dan `uiFormValues(form)` baru. Kolom uang/jumlah kini `type="text" inputmode="numeric" data-number="<min>"` (dulu `type="number"`); `id` dan `name` tetap. Baca nilainya lewat `uiFormValues`, bukan langsung dari `FormData`, karena teksnya bisa memuat titik. Kolom uang baru wajib memakai `uiNumber`. Isi permintaan ke server tidak berubah.
- `msa-session.js`: `msaUnsureText(label)` dan `msaConflictText(error)` baru. Lembar simpan baru wajib memakai satu `requestId` selama terbuka; "Tidak ada yang berubah" hanya untuk pemuatan data, bukan penyimpanan.
- `admin-client.js`: `verify()` pada halaman yang aktif tidak lagi menerbitkan fase `checking`, kecuali izinnya berubah. `mentor-attendance.js`: `unchanged()` baru. `secure-mentor.js`: `refresh({quiet:true})` dan `#attendance-outdated` baru. `msa-portal.js`: `show(profile,back)` dan `data-act="retry-tasks"` baru. `msa-rundown-field.js`: `load(quiet)`, `#fld-clock` dan `#fld-updated` baru. Teks pesan kode yang disembunyikan di `admin-devices.js` dan teks di samping kode di `admin-activation.js` lebih panjang.

- `#attendance-outdated` kini di luar `#attendance-status` (antara pemilih kelompok dan isi) dan teksnya bisa salah satu dari tiga pesan. `createAccountPanel().reset(keep)`: `keep` menyimpan draf. `#devices-status` kini `position:fixed` dan kosong lagi sesudah 8 detik. `#fld-updated` tidak lagi `role="status"`; `.ptn-toast` di Field yang mengumumkannya. Teks konflik Peran sesudah jawaban hilang: "Peran sudah diubah orang lain" → "Peran sudah berubah".

- `msa-session.js`: `uiNumber(...,{max})` baru (`data-max`); `msaFocusAdded()` baru; `title` pada kolom dengan `pattern` atau `type=email` dipakai sebagai pesan galat; teks yang hanya berisi spasi dianggap kosong saat tombol formulir ditekan. Baru: `[data-add-line]` (nota), `data-act="fund-more"` (buku kas). `#draft-theme` dan `#draft-activity` punya `minlength="2"`. Isi permintaan ke server tidak berubah, kecuali nomor WhatsApp mitra yang kini dikirim tanpa pemisah.

- `core.authority.bounded(tx,query,max=200)`: argumen ketiga baru. `serviceLimit` (5.000) diekspor dari `backend/msa-core.mjs`, `nextFirst(rows,at)` dari `backend/msa-events.mjs`. Isi jawaban API tidak berubah, hanya urutannya: `GET …/events` (`events`), `GET /api/stage9b2/dashboard` (`drafts`) dan `GET …/assignments/catalog` (`events`) mulai dari pelayanan berikutnya. `limit` di dashboard kini 5.000. Baru: `[data-list-more]` di `#event-list`. Tes lama 9B.2 "201 pelayanan → 409 /200 pelayanan/" menjadi "203 pelayanan → 200", dan batas atasnya diuji dengan pesan "5.000 pelayanan".

- `accountDutyLimit` (1.000) diekspor dari `backend/msa-core.mjs`. `loadAuthority(tx,{…,now})`: `now` baru; dengan `now`, penugasan yang `validUntil`-nya sudah lewat tidak ikut; dengan `nested:true`, `assignments` selalu kosong. Pesan 409 "Batas penugasan pilot tercapai." diganti "Pelayanan atau program ini sudah punya 200 penugasan, …" dan "Orang ini sudah punya 1.000 penugasan, …". `teamSize` di daftar `GET …/events` kini `null` untuk pelayanan yang sudah lewat lebih dari tujuh hari (tidak ada halaman yang menampilkannya); detail satu pelayanan tetap menghitungnya. Tes lama → baru: batas 200 per akun untuk `msaAssignments` menjadi 1.000 (peran dan pembatasan tetap 200); 201 penugasan pada satu organisasi menjadi 201 pada satu pelayanan; tes 2B memberi pelayanannya tanggal hari ini sebelum memeriksa `teamSize` di daftar.

- Teks yang dibaca tes, lama → baru: riwayat penugasan Volunteer `event-pic` → "PIC pelayanan" (`tests/emulator/msa-volunteers-ui.mjs`). API tidak berubah.

- `GET …/volunteers/:uid`: field baru opsional `assignments[].name`, `assignments[].date`, `invitations[].eventName` dan `invitations[].eventDate` (tanggal `YYYY-MM-DD`); semuanya tidak ada bila pembaca tidak berizin atau dokumennya hilang. Field lama tidak berubah.

- Baru: `msaAnnounce(text)` di `msa-session.js` (`#msa-announce`, `role=status`). `aria-live` dilepas dari `#recap-results`, `#vol-results`, `#ptn-list`, `#event-list` dan `#msa-list`.
- `parseRundownSheet`: `brief`, `cue`, `detail`, `support` dan `needs` hanya ada di butir bila kolomnya ada di tab (dulu selalu ada, kosong bila tidak ada kolom).
- Teks yang dibaca tes, lama → baru: pratinjau impor "service_date (day-mismatch)" → "Tanggal: belum diisi" (kode palsu di tes diganti kode asli server); alasan impor terlalu pendek "Tulis alasan impor minimal 3 karakter." → "Isi minimal 3 karakter." di kolomnya. Yang kedua sudah berubah sejak aa1c74d; `tests/msa-import-browser.mjs` tidak dijalankan waktu itu dan gagal sampai sekarang. Hasil siapkan salinan kalender "(Asia/Jayapura)" → "WIT" (`tests/emulator/msa-stage9b1-ui.mjs`). Tanggal pinjaman di `tests/emulator/msa-inventory-ui.mjs`: `2027-01-10` → 15 hari dari hari ini.

- `personNames(tx,root,uids)` baru di `backend/msa-accounts.mjs`: `Map uid → {name, username}`; `name` tidak pernah berisi UID atau username. `username` adalah nama masuk, jadi hanya untuk halaman Superadmin.
- Field baru, field lama tetap: `actorName`/`targetName` di `GET /api/a1/audit`, `actorName` di `events[]` peninjauan pendaftaran dan di `history[]` detail pelayanan (hanya penyunting), `lastEvent.actorName` di `GET /api/admin/devices` (hanya pencabutan), `actorName`/`closedByName` di daftar backup, `header.timezone` di `…/rundown/field`, `keptEvents:[{id,name,startDate}]` di batch impor.
- `GET …/recap`: `totals.cancelled` baru; `totals.services`, `children` dan `adults` tidak lagi memuat pelayanan yang dibatalkan. `GET …/recap/export`: tetap 23 kolom; tanggal dan jam berupa sel bertipe, dan Catatan diawali "Dibatalkan" untuk pelayanan yang dibatalkan. Laporan organisasi (pelayanan dan Volunteer): tanpa pelayanan yang dibatalkan.
- Dihapus: `errorReport` di jawaban `POST …/imports/preview`, serta `errorReport()` dan `errorReportCsv()` di `backend/msa-import-parser.mjs`. Halaman impor menulis berkasnya sendiri.
- Impor: kode masalah baru `cancelled` pada kolom `notes` (perlu ditinjau). `parseRundownSheet` membaca kolom PERSIAPAN bila terisi.
- `POST …/inventory-loans`: `dueOn` sebelum hari ini (WIB) → 400 "Tanggal kembali sudah lewat. Pilih hari ini atau sesudahnya."
- Template perencanaan: RUNDOWN kolom S `PERSIAPAN`, KEBUTUHAN kolom I "Dibawa oleh".
- `msa-session.js`: ekspor baru `backToList()` dan `serviceHref(org,event)`. Detail yang dibuka dari daftar (hash kosong → hash terisi) ditandai `history.state.fromList`; halaman dengan panah `href="#"` memakai `backToList()` supaya langkahnya tidak ganda.
- `createAdminDevices` dan `createAdminActivation`: metode baru `refresh()`. `msa-devices.js` memanggilnya saat jendela mendapat fokus; tidak ada permintaan baru selain `GET` yang sudah ada.
- Judul dialog "Tugaskan ulang PIC <program>", label "Kembali ke Beranda" (tab Beranda di Pelayanan), alert "Penugasan belum tersimpan." di backup. ID, `data-*`, URL dan request/response API tetap.
- Yang dibaca tes, lama → baru: tautan ke pelayanan di Undangan 1 → 2 (panah kepala ikut); pencarian Peran kosong sesudah kembali → tetap terisi.
- Yang dibaca tes, lama → baru: periode rekap `['Natal 2025']` → `['Natal 2025','TA 2025/2026']`; tanggal ekspor `'2025-12-07'` → angka seri Excel; CSV `tab,row,column,code` → "Tab";"Baris";"Kolom";"Masalah"; ID pelayanan yang dipertahankan → nama dan tanggal; `dueOn` tetap `2027-01-10` di tes pinjaman dan unit → tujuh hari dari hari ini.

## Kebutuhan integrasi (for the integrator)
- `sw.js` cache version: no
- New modules in `server.mjs`: no (hanya `admin-server.mjs`, sudah ditambahkan)
- Proposed `PROJECT_STATUS.md` index line: Rundown sync satu arah dari Google Sheets, flow absensi Mentor lebih singkat (22 Des 2026).

## Actual verification
- `npm.cmd run check` lulus (365 file); `npm.cmd test` 477/477.
- `tests/stage3.mjs`: `--rundown`, `--a2-3`, `--a2-4a`, `--a2-4b`, `--stage9a`, `--stage9b1`, `--stage9b2`, `--invitations`, `--volunteers`, `--finance-ui` lulus.
- `--stage9b1` gagal sekali dengan "Verifikasi ulang akun ditolak." di fixture (302 ms, sebelum browser dibuka), lalu lulus saat diulang tanpa perubahan kode. Penyebabnya belum dicari.
- Browser: `auth-pilot`, `msa-portal` (auth, owner, pic), `msa-partners`, `msa-volunteers`, `msa-access`, `pil` lulus. `mentor-attendance-72` 1/1.
- HP Android lewat ADB (Chrome, 376×715): aktivasi, absen, tinjau, selesai, Beranda; detail pelayanan; sync dari link asli ke data emulator (9 butir, 70 menit, selesai 10.10); tarik ulang melaporkan tidak ada perubahan.
- Browser pane 376×715: Mitra, Volunteer (kosong), Keuangan, Dasbor versi akhir. HP sudah terkunci saat itu.
- Sesudah tambahan cek HP: `check` lulus; `npm.cmd test` 477/477; browser `msa-volunteers`, `msa-partners`, `msa-access`, `msa-import`, `msa-stories`, `msa-invitations`, `msa-portal` (auth, owner, pic) lulus; `stage3` `--a2-3`, `--volunteers`, `--invitations`, `--imports`, `--stories`, `--inventory-transfers` lulus.
- `--inventory-ui` utuh melewati batas 5 menit (dihentikan dua kali di tengah test API). Dijalankan terpisah: bagian Chrome 5/5 lewat salinan sementara runner, test API lulus dalam potongan.
- HP, tambahan: koreksi absensi sampai selesai ulang; tambah mitra, barang, peran dan cerita; form nota, kas kecil dan cuti; Volunteer dari cari akun sampai pratinjau undangan; perangkat; sisa modul dibuka per layar.
- HP, putaran kedua (376×715, data fiktif): rundown dari tempelan sel → simpan → terbit → Field, termasuk penanda waktu dengan jam yang disimulasikan dan salin teks; Volunteer → undangan → jawaban "Bersedia"; Staf mengajukan izin → Supervisor menerima; Beranda, Absensi kantor, Keuangan dan Inventaris sebagai Staf.
- Sesudah putaran kedua: `check` lulus; unit 477/477; `stage3` `--rundown`, `--invitations`, `--finance-ui`, `--workbook` lulus; Chrome inventaris 5/5; browser `msa-invitations` lulus.
- Sesudah tambahan terakhir (23 Des): `check` lulus; `npm.cmd test` 477/477; `stage3` `--a1`, `--a2-2`, `--a2-3`, `--stage9a`, `--stage9b1`, `--stage9b2`, `--finance-ui` lulus; Chrome inventaris 5/5; browser `msa-portal-focus`, `auth-pilot`, `msa-portal` (auth) lulus.
- `--finance-ui` gagal pada putaran pertama (`403` saat check-in manager di test API 4D-1), lalu lulus saat diulang tanpa perubahan kode. Dugaan, belum dibuktikan: `check()` di `backend/msa-http.mjs` menelan semua error verifikasi akun menjadi "ditolak", jadi gangguan sesaat emulator tampil sebagai `403`.
- Putaran terakhir dicek di browser pane 376×715, bukan di HP (terkunci): daftar, tinjauan identitas, buat pelayanan sampai terbit, opname sampai pengajuan, pengajuan pinjaman, rincian nota, buku kas, Laporan, Rekap, Dasbor.
- Sesudah tambahan perangkat dan Penugasan (23 Des): `check` lulus; `npm.cmd test` 478/478; `stage3 --a2-3`, browser `msa-assignments`, `msa-access`, `msa-portal` (auth, owner, pic) dan `msa-portal-focus` lulus. `msa-portal` (auth) gagal sekali di urutan fokus menu Modul (baris 192), lalu lulus dua kali tanpa perubahan kode; penyebabnya belum dibuktikan.
- Pindaian otomatis di Chrome headless: 40 kombinasi halaman dan peran (Superadmin, Supervisor, Staf) pada lebar 360 dan 768 tanpa overflow horizontal, tombol di bawah 44 px, atau error JavaScript. Hanya tampilan awal tiap halaman, bukan dialognya.
- Demo inventaris, tiga akun terpisah: pinjaman disetujui orang kedua, lalu dikeluarkan penjaga gudang. Formulir pengembalian dibuka tetapi tidak disimpan. Persetujuan opname oleh orang kedua tidak dicoba di layar.
- Sesudah perbaikan backend penugasan: `check` lulus; `npm.cmd test` 479/479; `stage3` `--assignments`, `--program-pic`, `--inventory-counts`, `--authz`, `--a2-3` lulus; browser `msa-access`, `msa-assignments`, `msa-portal` (auth) lulus. `msa-portal` bagian owner dan pic belum dijalankan ulang (batch dihentikan). Mode Uji 376×715: Siti ditugaskan sebagai PIC lewat layar, lalu melihat tugasnya di Beranda.
- Sesudah akses per pelayanan: `check` lulus; `npm.cmd test` 481/481; `stage3` `--assignments`, `--program-pic`, `--authz`, `--recap`, `--rundown`, `--a2-3`, `--stage9a`, `--stage9b1`, `--stage9b2` lulus; browser `msa-access`, `msa-assignments`, `msa-portal` (auth, owner, pic) lulus. Saat tiga suite berjalan bersamaan, `--stage9b2` melewati batas 295 detik dan `--stage9a` gagal di test dialog Windows (batas 3 detik); keduanya lulus saat diulang berdua. Mode Uji 376×715 di Chrome headless: Siti sebagai PIC (sunting dan simpan) dan sebagai tim (hanya lihat), pelayanan lain dan akun Budi `403`.
- Sesudah kalender dan isian inventaris: `check` lulus; `npm.cmd test` 481/481; `stage3` `--assignments`, `--program-pic`, `--stage9b1`, `--stage9b2`, `--recap` lulus; Chrome inventaris 5/5; `msa-portal` (auth, pic) lulus.
- HP, akun Volunteer yang hanya punya tugas: Beranda, detail tim dan PIC, Kembali ke agenda, Kelola pelayanan. Sesudah c19c1c9 dicek lagi di HP: agenda memuat pelayanan yang ditugaskan, simpan sebagai PIC, dan stok keluar berlebih (formulir tetap terbuka, lalu tersimpan setelah dikoreksi). Penolakan rundown untuk tim hanya dicek di Chrome headless 376×715.
- Demo inventaris, Chrome headless 376×715: keluarkan, terima kembali (rusak, hilang, jumlah berlebih), opname sampai disetujui orang kedua.
- Sesudah daftar naik ke layar pertama: `check` lulus; `npm.cmd test` 481/481; `stage3` `--stage9a`, `--stage9b1`, `--stage9b2`, `--recap` lulus; Chrome `msa-event-content-type-ui` dan `msa-event-groups-ui` 2/2 lewat salinan sementara runner; browser `msa-recap-browser` dan `msa-portal` (auth, owner, pic) lulus. Tampilan dicek di Chrome headless 376×715.
- Sesudah Laporan dan Perangkat: `check` lulus; `npm.cmd test` 481/481; Chrome `msa-reports-ui` 1/1 lewat salinan sementara runner; browser `msa-portal` (auth, owner, pic) lulus. Tampilan dicek di Chrome headless 376×715 dan 1365 px. Cetak diuji lewat event `beforeprint`, bukan kertas atau PDF.
- HP Android lewat ADB sesudah 45a465e (376×715, sentuhan asli, data fiktif): filter Kelola pelayanan dan Rekap, Kalender, Akun Admin (ubah, batal, buat; tanpa menyimpan), Laporan, lalu Perangkat (lipatan, Ubah jadwal, Batal, terbit kode 48 jam). Tanpa overflow dan error JavaScript. Ditemukan dan dibetulkan: spasi hilang pada "Filter · 1 aktif", juga di Mitra.
- Rincian pelayanan, Pengguna, Organisasi (23 Desember 2026): `npm.cmd run check` ok, `npm.cmd test` 481/481; stage3 `--a1`, `--a2-2`, `--stage8`, `--stage9b2`, `--rundown`, `--invitations`, `--stories`, serta stage9a-ui, content-type-ui, groups-ui dan worst-data-ui lulus; `msa-portal-browser` auth/owner/pic dan `msa-stories-browser` lulus. HP nyata: ketiga halaman tanpa overflow dan tanpa error JS.
- Keuangan, Volunteer, Mitra (23 Desember 2026): `npm.cmd run check` ok, `npm.cmd test` 481/481; `--finance-ui`, `--volunteers`, `msa-volunteers-browser`, `msa-stories-browser`, `msa-partners-browser`, `msa-inventory-ui` dan API stok inventaris lulus. `--inventory-ui` utuh melewati batas 280 detik, jadi bagian UI dan file stok yang terpotong dijalankan terpisah; file API sesudah stok (transfer, unit) tidak dijalankan. HP nyata (376 px, sentuhan nyata): filter nota, buka dan kembali di Volunteer, kartu dan rincian Mitra lulus tanpa overflow dan tanpa error JS.
- Dasbor dan Lupa kata sandi (23 Desember 2026): `npm.cmd run check` ok, `npm.cmd test` 481/481; `msa-portal-browser` auth/owner/pic, `auth-pilot-browser`, `msa-a2-4b-ui` dan `msa-worst-data-ui` lulus. HP nyata: dasbor dan halaman pemulihan (sebagai Superadmin) lulus.
- Susunan acara (23 Desember 2026): `npm.cmd run check` ok, `npm.cmd test` 481/481; `--rundown` (dengan asersi baru untuk tabel dan baris tombol), `msa-workbook-ui` dan `msa-worst-data-ui` lulus. HP nyata (376 px): membuat susunan acara dan menambah dua butir lulus, lima tombol satu baris.
- Stok per barang dan Laporan (23 Desember 2026): `npm.cmd run check` ok, `npm.cmd test` 481/481; `msa-inventory-ui` (dengan langkah baru), `msa-reports-ui`, `msa-worst-data-ui` lulus. HP nyata: Lihat stok → lokasi → kembali lulus. Barang yang dilacak per unit belum dicoba di alur ini.
- Fokus dan formulir (23 Desember 2026): `npm.cmd run check` ok, `npm.cmd test` 481/481; `--stage9a`, `--stage9b1`, `--stage9b2`, `--rundown`, `--recap`, `--a1`, `--a2-2`, `msa-reports-ui`, partners/assignments/stories/auth-pilot browser dan portal auth/owner/pic lulus. HP nyata: kalender, Beranda, dan formulir Tag kosong lulus.
- Mentor (23 Desember 2026): `npm.cmd run check` ok, `npm.cmd test` 481/481; `--a2-3` (dengan asersi fokus baru), `--a2-4a`, `--a2-4b`, `--stage9b1`, `msa-session1a-ui` dan auth-pilot browser lulus. HP nyata: Beranda → Absensi → Muat ulang → Beranda lulus.
- Server gagal dan koneksi putus (23 Desember 2026): `npm.cmd run check` ok, `npm.cmd test` 481/481; `--a2-3` (dengan asersi baru untuk simpan yang putus), `--a2-4a`, `--a1`, `--a2-2`, `--finance-ui`, `msa-reports-ui`, partners/assignments browser dan portal auth/owner/pic lulus. Portal auth sekali gagal saat berjalan bersama `--a2-4a` (Perangkat belum siap dalam 30 detik), lalu lulus dua kali sendirian; sebab lambatnya belum dilacak. Absensi di Mode Uji: catat, simpan putus, ulang, selesai, buka dialog koreksi. Koreksi disimpan di ronde berikutnya, lihat bawah. HP nyata (376 px): absensi yang gagal tersimpan lalu diulang, "Coba lagi" di Beranda, dan pesan gagal di formulir nota lulus tanpa overflow dan tanpa error JS.
- Selesaikan absensi dan dialog (23 Desember 2026): `npm.cmd run check` ok, `npm.cmd test` 482/482 (satu test baru); `--a2-2`, `--a2-3`, `--a2-4a`, `--a2-4b`, `--stage8`, `mentor-attendance-72`, `msa-stage9b2-ui`, auth-pilot browser dan portal auth/owner/pic lulus. `--stage9b2` utuh melewati batas 280 detik; 22 test server-nya lulus dan bagian layarnya dijalankan terpisah. Assertion pindah: `--stage8` dan `--a2-4b` dulu membaca "Koneksi" di `#feedback`, kini di dalam dialog yang terbuka. HP nyata: siswa belum ditandai → selesai → Tidak Hadir → koreksi → selesai lagi lulus, hasilnya terlihat tanpa menggulir. Dialog Organisasi dicek di HP nyata; Tinjauan identitas dan pengajuan ulang Pelayanan hanya di Chrome komputer.
- Sesi admin (23 Desember 2026): `npm.cmd run check` ok, `npm.cmd test` 483/483 (satu test baru: lambat, 503, 401, 403, lalu cek ulang); `--a2-4a`, `--a1`, portal auth/owner/pic dan auth-pilot browser lulus. Chrome komputer 376 px: server lambat dan 503 pulih lewat tombol, 403 tetap menutup sesi tanpa tombol. HP nyata (376 px, koneksi sesi diblokir): Perangkat dan Akun Admin menampilkan pesan baru dan pulih lewat "Periksa kembali sesi".
- Isian yang hilang, dua penyunting, teks besar (sesudah 5c3170a): check ok, npm test 483/483; --stage8, --a1, --a2-2, --a2-4a, --a2-4b, auth-pilot, portal auth/owner/pic, partners (assertion baru: bentrok, latar pesan, penjaga), roles dan assignments browser lulus pada kode akhir. Access, stories, --finance-ui dan --recap lulus sebelum satu baris terakhir di `msa-session.js` (penjaga aktif lagi saat ada isian baru). Kelima formulir `data-guard` dicek langsung di Mode Uji; form pemulihan dibuka paksa karena belum ada permintaan. Bentrok dicek langsung di Mitra, Tag, Jenis mitra dan Cerita.
- HP (sesudah 42edc89): Chrome bertanya saat halaman ditinggalkan dengan isian dan isian utuh bila dibatalkan; tidak bertanya sesudah simpan atau Keluar. Bentrok HP lawan PC di Mitra dan Jenis mitra: buka lagi memuat versi terbaru dan simpan berhasil. Peran dan Beranda pada lebar 250 px (diemulasikan di tab HP) tanpa overflow; label navigasi bawah di sana terpotong ("Bera…", "Pela…"). Konfirmasi Keluar belum menyebut bahwa isian yang belum disimpan akan hilang.
- Jaringan lambat dan nama panjang (sesudah bc53b1e): check ok, npm test 483/483; --stage8, --a1, --a2-2, --a2-3, --a2-4a, --a2-4b, --finance-ui, partners (assertion baru: kunci saat menyimpan), auth-pilot (assertion baru: absensi gagal kirim, tanya, kirim ulang), assignments, stories, access dan portal auth/owner/pic lulus. Dicek di Chrome headless.
- HP (sesudah b4c51f4): dengan jaringan ditunda 4 detik, ketuk ganda Simpan mitra menghasilkan satu mitra, tombol berbunyi "Menyimpan…", dan tombol Kembali Android tidak menutup lembar. Dialog Keluar menyebut isian yang hilang; label navigasi utuh. Mentor: absensi yang gagal terkirim tetap ada, muat ulang bertanya dulu, "Coba simpan lagi" menyimpannya, dan sesudah itu tidak bertanya lagi. Belum diubah: teks "Coba lagi dengan permintaan yang sama" di pesan gagal Mentor terlalu teknis.
- Tombol Kembali dan sinyal hilang (sesudah c8bf9c1): check ok, npm test 483/483; --a2-2, --a2-3, --a2-4a, --stage9a, --stage9b1, msa-stage9b2-ui, auth-pilot (assertion baru: peringatan sesudah koneksi putus, Keluar), portal auth/owner/pic (assertion baru: Kembali di kalender), stories, partners dan invitations lulus. Belum dicek di HP (tidak tersambung).
- Peringatan sesi dan Kembali (sesudah e6445ee): check ok, npm test 483/483; --stage8, --finance-ui, --a2-4a, --a2-4b, --stage9a, --stage9b1, --invitations, --volunteers, msa-stage9b2-ui, partners (assertion baru: peringatan dan pesan masuk), portal auth/owner/pic (assertion baru: Kembali di Pengguna), access, assignments, stories, roles dan auth-pilot lulus. Kembali di buku kas dicek dengan skrip saja, tanpa test tetap. `tests/msa-portal-focus.test.mjs` hanya mendapat stub `takeSessionEnded`. Belum dicek di HP (tidak tersambung).
- Cek HP (Chrome Android lewat ADB, data fiktif, 24 Desember 2026, `e6445ee` dan `4f3772f`): peringatan sesi di atas lembar dengan keyboard terbuka, form masuk dengan "Sesi berakhir", tombol Kembali Android di Pelayanan, Pengguna (termasuk "Buang isian?") dan buku kas (termasuk lembar terbuka), serta Mentor: Keluar bertanya, peringatan sesudah koneksi putus (emulasi jaringan Chrome) dan hilang sesudah tersimpan. Semua sesuai; tidak ada perubahan kode. Waktu akhir sesi dipersingkat hanya di halaman, bukan di server.
- Akses di HP dan Kembali (sesudah d5e381f): check ok, npm test 483/483; --finance-ui (assertion baru: Kembali di buku kas), --a2-2, --a2-4a, --a2-4b, --a2-4c, --stage9b1, access (assertion baru; kategori dibuka dulu sebelum tombol Alasan), partners, portal owner/auth/pic dan auth-pilot (assertion baru: Kembali di Tinjauan identitas) lulus. Portal auth gagal sekali pada pemeriksaan fokus Tab menu Kelola, lalu lulus dua kali tanpa perubahan kode terkait; penyebabnya belum diketahui. Kembali di Pemulihan akun dan lipatan Kesiapan migrasi dicek dengan skrip saja. Belum dicek di HP (terkunci).
- Cek HP (Chrome Android lewat ADB, data fiktif, 24 Desember 2026, `e22bf75`): Akses efektif (kategori tertutup di awal, tinggi 1.310 px, "Pilih akun lain", Kembali), lipatan Kesiapan migrasi, serta Kembali di Tinjauan identitas dan Pemulihan akun termasuk "Buang isian?". Semua sesuai; tidak ada perubahan kode. Batas: bila "Buang isian?" ditutup dengan Kembali lalu Kembali ditekan lagi tanpa menyentuh layar, Chrome melewati langkah riwayat dan memunculkan pertanyaan keluar bawaannya, bukan dialog aplikasi. Isian tetap ada bila memilih tetap di halaman (dicek di Tinjauan identitas dan Pengguna).
- HP miring (sesudah 7aa23a3): check ok, npm test 483/483; --finance-ui, --stage9b1, --a2-3, --a2-4c, roles (assertion baru: bar bawah paling tinggi 60 px di layar miring), assignments, partners, stories, access, auth-pilot dan portal auth/owner/pic lulus. Assertion baru sempat gagal dan menangkap bar yang masih 72 px, karena bar memuat `.ui-tokens` sendiri; sesudah diperbaiki, check, --a2-3, roles, assignments, partners dan portal auth/owner diulang dan lulus. Diukur dengan skrip di 740x360, 568x320, 932x430, 320x600 dan 360x740. Poni diuji dengan emulasi Chrome saja. Kolom formulir yang tertutup dicek dengan skrip, tanpa test tetap. Belum dicek di HP.
- Bentrok di Peran, bahasa pesan, test per bagian (sesudah 24b763d): check ok, npm test 483/483; --a2-4a, --a2-4b (assertion baru: Kembali di Pemulihan akun), --a2-4c (assertion baru: lipatan catatan siap), --stage8, `--finance-ui --part=ui` (assertion baru: kolom tidak tertutup di 740x360), `--stage9b2 --part=ui` dan `--part=api` (129 detik), `--inventory-ui --part=ui`, roles (assertion baru: bentrok), `msa-roles.test.mjs` (assertion baru: bunyi pesan 409 dari server) dan portal auth/owner/pic lulus. Assertion kolom terbukti gagal bila `scroll-padding-bottom` dilepas. Portal owner sempat gagal sekali (Perangkat tidak siap dalam 30 detik) saat tiga emulator jalan bersamaan, lalu lulus saat diulang. `--inventory-ui --part=api` lewat 280 detik saat bagian itu masih ikut menjalankan unit test dan belum diulang sesudahnya; pakai flag per area (`--inventory-items`, `--inventory-stock`, dst.). Dialog bentrok Peran dan pesan koneksi putus di Perangkat dilihat di Mode Uji; memuat versi terbaru baru diuji dengan server tiruan. Belum dicek di HP.
- Isian saat bentrok atau pindah tampilan (sesudah 7fb5ea5): check ok, npm test 483/483; `--part=ui` untuk `--finance-ui`, `--inventory-ui`, `--imports`, `--volunteers`, `--stage9a`, `--stage9b1`, `--stage9b2`, `--a2-4b` dan `msa-invitations-browser` lulus, dengan assertion baru untuk bentrok, formulir yang ditinggal, daftar yang gagal dimuat dan isian profil. Assertion bentrok Inventaris terbukti gagal bila kunci `stockTarget` dilepas. Sesudah 0594c38: `--a2-2 --part=ui` dan portal auth/owner/pic lulus utuh, dengan assertion baru untuk pemuatan pertama yang gagal di Pemulihan akun, Tinjauan identitas, Kesiapan migrasi dan Pelayanan, dan untuk bentrok di Administrasi kantor (409 tiruan dengan bunyi pesan server). Di Mode Uji (360 px) 20 halaman portal dibuka dengan permintaan data yang diputus: semuanya punya tombol untuk mencoba lagi (di Akun Admin dan Perangkat bernama "Periksa kembali sesi", tidak ditekan), dan yang lain pulih sesudah ditekan. Peran, Akses dan Susunan acara tidak meminta data saat dibuka, jadi tidak ikut diperiksa. Cek HP: lihat baris 25 Desember.
- Cek HP (Chrome Android lewat ADB, data fiktif, 25 Desember 2026, `dacdc94` ditambah perbaikan di atas): tegak: "Coba lagi" sesudah koneksi putus (Pelayanan, Kesiapan migrasi, Pemulihan akun, Tinjauan identitas), pertanyaan "Buang isian?" saat pindah tab, bentrok sungguhan pada nota Keuangan (isian tetap ada), dialog bentrok Peran (409 tiruan), dialog Undangan yang ditolak server (calon Volunteer tiruan), pemilih berkas Impor (hanya tampilannya). Miring: Beranda, menu Kelola, Pelayanan, Keuangan, Penugasan, Peran, Susunan acara dan absensi Mentor, dengan ketikan di keyboard HP. Tidak ada geser samping atau galat halaman. Belum dicek di HP: bentrok di Inventaris dan Kantor, kontak Relawan, pemilih berkas Android sesudah "Pilih berkas" diketuk.
- HP miring dengan keyboard (sesudah dacdc94): check ok, npm test 483/483; roles (assertion baru: bar simpan paling tinggi 64 px, kolom nama tidak tertutup di layar setinggi 120 px; terbukti gagal tanpa aturan 220 px), `--rundown --part=ui` (assertion baru: bar simpan satu baris), `--finance-ui --part=ui` (assertion baru: tombol lembar tidak menempel), `--inventory-ui --part=ui`, --a2-3 dan `msa-invitations-browser` lulus.
- Angka bertitik, tanda memuat, lembar miring (sesudah 593b2b1): check ok, npm test 485/485 (baru: `tests/msa-number-input.test.mjs` dan daftar kode yang masih dimuat); `--part=ui` untuk `--finance-ui` (assertion baru: "3.0" ditolak, "3.000" tercatat tiga ribu), `--inventory-ui`, `--volunteers`, `--a2-2`, `--a2-4b`, `--a2-4c`; roles, partners, stories, assignments, portal auth dan pic lulus. Di Mode Uji: 43 layar dan dialog pada 793×261 dan 793×120 tanpa kolom teks tertutup; 20 halaman dibandingkan pada zona waktu Jakarta, Los Angeles dan Apia; 28 halaman dibuka dengan data ditahan. Belum dicek di HP: HP terkunci saat pengecekan.
- Portal owner gagal sekali (Perangkat tidak siap dalam 30 detik), lalu lulus dua kali tanpa perubahan kode. Saat diukur, `pairing-context`, `activation-codes` dan `service-sessions` yang diminta bersamaan butuh 2,4–3,0 detik (`devices` 0,26 detik), sedangkan batas klien 8 detik. Sejalan dengan kelambatan Perangkat yang sudah dicatat di bawah, tetapi kegagalannya sendiri tidak berhasil diulang.
- Perangkat lambat (sesudah 704f45b): lima permintaan bersamaan turun dari 3,2–3,6 detik menjadi 0,10–0,14 detik (server uji, emulator). Test baru di `tests/emulator/device-pairing.test.mjs` (lima permintaan di bawah 2 detik; dari 500 permintaan serentak tepat 20 yang lolos) gagal pada kode lama dengan 7,5 detik. check ok, npm test 485/485, device-pairing 12/12, API admin dan kalender 34/34, API perangkat 14/14, portal owner dan pic lulus.
- Cek HP (Chrome Android lewat ADB, data fiktif, 25 Desember 2026, `c1b6f35`): Perangkat siap, tiap permintaannya 0,53–0,55 detik; nota dengan 2 × "150.000" yang diketik lewat ADB tercatat Rp 300.000 dan "150.0" ditolak, keyboard angka yang diminta halaman; lembar nota saat miring (793×261) menampilkan kolom pertama utuh dengan tombol 48 px, dan kolom Harga satuan terlihat 54 dari 56 px saat keyboard terbuka; bentrok 409 sungguhan di Inventaris (barang keluar) dan Kantor (ubah titik kantor): dua kali dicoba tetap ditolak, isian tetap ada, pesan terlihat; "Pilih berkas" membuka pemilih berkas Android dan Kembali mengembalikan ke halaman Impor. Tidak ada geser samping atau galat halaman. Belum dicek di HP: kontak Relawan (Mode Uji tidak punya Volunteer atau calonnya), tanda memuat dan tanggal WIB (hanya di Chrome desktop).
- Isian Volunteer, pencarian terlambat, total nota (sesudah 366576d): check ok, npm test 485/485; `--volunteers --part=ui` (baru: kontak tetap ada sesudah profil disimpan, "0812-3450 999" tersimpan sebagai angka, Kembali saat mencari), `--finance-ui --part=ui` (Keuangan dan Kantor; baru: total mengikuti ketikan) dan `msa-assignments-browser` (baru: jawaban terlambat; terbukti gagal pada kode lama) lulus. Bug Volunteer terlihat di Mode Uji sebelum perbaikan dan hilang sesudahnya. Pencarian terlambat di tab Tag dan di Kantor tidak punya test sendiri. Belum dicek di HP.
- Jawaban server yang hilang, halaman macet, Susunan acara saat menyimpan (sesudah 70f03ab): check ok, npm test 485/485; `--part=ui` untuk `--finance-ui`, `--inventory-ui`, `--rundown`, `--stage9a`, `--stage9b1`, `--stage9b2`, `--volunteers`, juga `msa-event-groups-ui`, assignments, partners, stories, roles, dan portal auth/owner/pic lulus. Assertion baru: nota dengan jawaban hilang tetap satu di server, buku kas dan lokasi yang gagal dimuat punya "Coba lagi", laporan bulanan ikut berubah, editor Susunan acara terkunci selama menyimpan, tanggal kalender kosong, dan `requestId` yang sama saat menekan lagi di Penugasan dan Mitra. Yang di Keuangan, Inventaris, Susunan acara dan Kalender terbukti gagal pada kode 70f03ab. Di Mode Uji, nota, lokasi, mitra, jenis mitra, cerita, tag dan divisi masing-masing tercatat satu kali sesudah jawaban diputus lalu tombol ditekan lagi. Belum diuji dengan jawaban hilang: Peran, serta pulihkan dan template Susunan acara.
- Cek HP (Chrome Android lewat ADB, data fiktif, 25 Desember 2026, `f77c03e` ditambah perbaikan "Coba lagi"): dengan jawaban yang sengaja diputus di halaman, nota Keuangan, tag Penugasan dan terbitan Susunan acara tercatat satu kali sesudah tombol ditekan lagi, dan titik kantor muncul di daftar sesudah lembarnya ditutup; pesannya terlihat utuh di atas tombol. Buku kas dan lokasi yang gagal dimuat pulih lewat "Coba lagi"; editor Susunan acara tidak punya kontrol aktif selama menyimpan; laporan bulanan mengikuti barang masuk dalam 3 detik; tanggal kalender kosong tidak memunculkan galat. Tidak ada geser samping atau galat halaman. HP hanya dicek tegak, dan putus koneksi ditiru di halaman, bukan dengan mematikan jaringan HP. Tes diulang sesudahnya: check ok, npm test 485/485; `--part=ui` untuk `--inventory-ui` (assertion baru: tombol menulis "Memuat…" dan daftar lokasi tetap utuh), `--finance-ui`, `--rundown`, `--imports`, `--recap`; assignments, partners, stories, roles, access dan portal auth lulus.
- Kembali ke aplikasi (sesudah 5149bd9): check ok, npm test 486/486 (1 baru); `--a2-3`, `--a2-4a`, `--a2-4b` dan `--rundown` dengan `--part=ui` lulus; portal bagian auth, owner dan pic lulus. Tes baru di `admin-client`, `msa-a2-3-ui` dan `msa-rundown-ui` terbukti gagal pada 5149bd9. Direproduksi dulu lalu dicek ulang di Mode Uji pada 376×715. Percobaan pertama portal owner berhenti karena file aplikasi diubah saat tes baru menyala; ulangannya lulus. Belum dicek di HP.
- Temuan cek HP dan tinjauan silang (sesudah e1c9c25): check ok, npm test 487/487 (1 baru); `--a2-3`, `--a2-4a`, `--a2-4b`, `--a2-4c`, `--rundown`, `--finance-ui`, `--stage9a`, `--stage9b1` dan `--stage9b2` dengan `--part=ui`, roles, partners, dan portal auth/owner/pic lulus. Tes baru di `admin-client`, `msa-a2-3-ui`, `msa-session1a-ui`, `msa-rundown-ui`, `msa-office-ui`, `msa-stage9a-ui` dan roles terbukti gagal pada e1c9c25; assertion baru di `msa-portal-browser` tidak dijalankan terhadap kode lama. Pesan sesudah koneksi putus saat mengurutkan jenis Mitra tidak punya tes sendiri.
- Cek HP (Chrome Android lewat ADB, data fiktif, 26 Desember 2026): e1c9c25 dengan pindah aplikasi sungguhan (HOME lalu kembali): pilihan siswa, posisi layar, lembar tinjau dan alasan koreksi tetap, dan absensi selesai sesudahnya; Beranda, formulir Akun Admin, Perangkat dan Field tetap. Sesudah perbaikan dicek ulang di HP: mengetik di pencarian tidak terputus dan keyboard tetap terbuka, pesan konfirmasi tetap ada sesudah "Coba lagi", dan pemberitahuan Perangkat dan Field terlihat di atas menu bawah. Delapan perbaikan dari tinjauan kedua hanya diuji otomatis, belum di HP.
- Batas formulir, daftar panjang dan tautan (sesudah 0b76d48): check ok, npm test 487/487; `--finance-ui` (termasuk kantor), `--inventory-ui`, `--stage9a`, `--stage9b1`, `--stage9b2`, `--volunteers`, `--rundown`, `--imports`, `--a2-3` dan `--a2-4a` dengan `--part=ui`, partners, access, assignments, roles, dan portal auth/owner/pic lulus. Tiap file tes yang ditambah (finance, office, inventory, 9a, partners, access, number-input) terbukti gagal pada 0b76d48; dalam satu file hanya assertion baru pertama yang terbukti. Formulir nota dilihat di Mode Uji pada 376×715. Percobaan pertama access gagal karena tiruan organisasi kedua di tesnya, bukan karena halaman. Belum dicek di HP. Bukan bagian putaran ini: `--a2-4b`, `--a2-4c`, recap dan stories tidak dijalankan ulang.
- Dikerjakan dan diuji di worktree `.claude/worktrees/test`, karena klaim folder utama masih dipegang agen yang dihentikan paksa sampai 04.19 WIB; sesudah itu dipindahkan ke `development`.
- Lebih dari 200 pelayanan (sesudah aa1c74d): check ok, npm test 491/491. Emulator: `--assignments`, `--partners`, `--authz`, `--program-pic`; `--stage9a`, `--stage9b1`, `--stage9b2` dan `--recap` dengan `--part=api`; `--stage9a`, `--stage9b1`, `--stage9b2`, `--rundown` dan `--imports` dengan `--part=ui`; `tests/msa-assignments-browser.mjs`, `tests/msa-partners-browser.mjs` dan `tests/msa-portal-browser.mjs` (auth, owner, pic): lulus. Tes baru gagal pada aa1c74d: unit (profil, mitra, katalog) dan HTTP dengan 460 pelayanan (masuk portal ditolak). Tinjauan read-only oleh tiga agen: tidak ada perubahan hak akses.
- Mode Uji dengan 2.063 pelayanan fiktif, Chrome desktop pada 376×715: Beranda 1,7 detik (jawaban 731 KB), Beranda pelayanan 2,0, daftar 4,5 (1,3 MB; sebelum dibatasi 100 kartu 6,5), Penugasan 2,5, Mitra 1,8. Tidak ada geser samping atau galat halaman. Belum diukur di HP atau di Firestore asli. Kartu ringkas di daftar tidak menampilkan tahun, jadi riwayat beberapa tahun sulit dibedakan (belum diubah).
- Lebih dari 200 penugasan (sesudah fb6fbdc): check ok, npm test 493/493. Emulator (API): penugasan, PIC program, cerita, laporan organisasi, Volunteer, undangan, penerimaan izin, penjaga gudang, unit aset, rekap, susunan acara, jenis materi, 9A, 9B.1, 9B.2. Emulator (Chrome): Volunteer, undangan, laporan, 9A, 9B.1, 9B.2. Browser: portal (auth, owner, pic), Penugasan, Volunteer, undangan. Semua lulus. `penerimaan izin`, `penjaga gudang`, `unit aset`, `rekap`, `susunan acara`, `jenis materi`, portal auth dan owner dijalankan sebelum jendela tujuh hari `teamSize` dipindah dari fungsinya ke daftar. Lima unit test baru atau berubah gagal pada kode lama. Tes HTTP baru: 300 penugasan dalam satu organisasi dan satu orang dengan 221 penugasan. Tes 2B sempat gagal karena jendela tujuh hari berlaku juga untuk detail; itu dibetulkan. Tiga peninjau read-only: tidak ada perubahan hak akses.
- Mode Uji, Chrome desktop pada 376×715, akun staf: tanpa riwayat Beranda 0,9 dan Pelayanan 1,3 detik; dengan 300 penugasan lewat 1,2 dan 1,7; dengan 900 penugasan lewat 1,7 dan 2,3. Belum diukur di HP atau di Firestore asli.
- Teks riwayat Volunteer (sesudah dc7407f): check ok, npm test 493/493, `tests/msa-volunteers-browser.mjs` (diperluas; gagal pada kode lama) dan Chrome Volunteer di emulator lulus. Dilihat pada 360 px. Belum dicek di HP.
- Nama di riwayat Volunteer (sesudah 91c59c0): check ok, npm test 494/494 (satu tes izin baru, gagal pada kode lama). Emulator (API): Volunteer dan penugasan (221 baris riwayat, semua bernama) pada kode akhir; undangan dan laporan organisasi sebelum pengetatan izin. Chrome di emulator: Volunteer pada kode akhir, undangan sebelum pengetatan izin. Browser: `tests/msa-volunteers-browser.mjs`, `tests/msa-invitations-browser.mjs`. Semua lulus. Dilihat pada 360 px, termasuk nama panjang.
- Dua peninjau read-only: satu temuan diterima dan dibetulkan (peran yang hanya mencakup satu program bisa membaca nama yang ditolak daftar Pelayanan dan daftar program). 1.000 penugasan: hitungan nama sekitar 0,1 detik di memori; belum diukur di Firestore asli. Belum dicek di HP.
- Tanggal di riwayat Volunteer (sesudah 2ffa890): check ok, npm test 494/494. Emulator (API): Volunteer, undangan, laporan organisasi, penugasan. Chrome di emulator: Volunteer. Browser: `tests/msa-volunteers-browser.mjs`, `tests/msa-invitations-browser.mjs`. Semua lulus; pemeriksaan tanggal yang baru gagal pada kode lama. Dilihat pada 360 px. Belum dicek di HP atau di Firestore asli.
- Sheet, malam tahun baru, kode mentah, pembaca layar (sesudah 1fb7b76): check ok, npm test 497/497. Chrome di emulator: kantor, Volunteer, rundown, inventaris (5 tes), 9A, 9B.1, 9B.2, A1, A2.2, A2.4A, impor, rekap, data terburuk. Browser: impor, rekap, Volunteer, mitra, Penugasan, akses, fokus portal, portal (auth, owner, pic). API: susunan acara. Semua lulus pada kode akhir, kecuali yang tidak menyentuh dua suntingan terakhir (`msa-users.js`, `msa-import.js`) dan karena itu tidak diulang.
- Pemeriksaan baru yang dibuktikan gagal pada 1fb7b76: kolom sheet, tengah malam di sheet, kartu pelayanan, perangkat, pratinjau impor, pengumuman rekap. Pemeriksaan baru untuk kantor, penanda Field, pinjaman, pengganti Mentor, batas tanggal, nomor mitra dan nomor Volunteer hanya dijalankan pada kode baru.
- Dilihat pada 360 px: pratinjau impor, kartu pelayanan (tahun lain, tanpa jam), absensi kantor pukul 00.30. Belum dicek di HP. Pengumuman untuk pembaca layar belum didengar dengan TalkBack; hanya teks dan `role`-nya yang diperiksa.
- Tujuh temuan backend (sesudah fef0975): check ok, npm test 505/505. Emulator (API): A1, A2.2, backup, perangkat, pairing, impor, rekap, pinjaman, unit, penjaga gudang, mitra, Volunteer, susunan acara, workbook, 9A, laporan organisasi. Chrome di emulator: A1, A2.2, A2.4A, impor, rekap, workbook, susunan acara, inventaris, laporan, 9A. Browser: impor, rekap, Volunteer, undangan, portal (owner, pic, auth), akses, mitra. Semua lulus pada kode akhir, sesudah perbaikan dari tinjauan (nama cerita, username, PERSIAPAN, Catatan).
- Tes unit yang baru atau berubah gagal pada fef0975 (18 tes). Tes emulator dan browser yang baru hanya dijalankan pada kode baru.
- Rumus workbook dihitung dengan LibreOffice: dua butir persiapan dengan nama lain mulai dari jam berangkat, sisanya dari jam pelayanan. Belum dibuka di Excel atau Google Sheets.
- Empat agen read-only meninjau diff: sebelas temuan, sepuluh terbukti. Sembilan dibetulkan; satu dibiarkan (dua admin lama tanpa nama, lihat risiko).
- Dilihat di Mode Uji pada 360 px: audit Pengguna dan rekap. Belum dicek di HP atau di Firestore asli.
- Alur per modul (sesudah e97ef1e): check ok, npm test 508/508. Chrome di emulator: A1, A2.2, A2.3, A2.4A, A2.4B, A2.4C, sesi, 9A, 9B.1, 9B.2, susunan acara, workbook, inventaris (5 tes), undangan, Volunteer, impor, rekap, laporan, keuangan, kantor, cerita, grup dan jenis pelayanan, data terburuk. Browser: impor, rekap, Volunteer, undangan, Peran, Penugasan, mitra, akses, fokus portal, cerita, portal (auth, owner, pic). Semua lulus pada kode akhir. API tidak diulang karena `backend/` tidak berubah.
- Tes kantor gagal sekali sebelum halaman dibuka (emulator sign-in menolak koneksi), lalu lulus saat diulang tanpa perubahan kode.
- Pemeriksaan baru di tes hanya dijalankan pada kode baru, belum dibuktikan gagal pada e97ef1e.
- Temuan berasal dari satu putaran pemeriksa read-only: 19 temuan, 17 terbukti, semuanya dibetulkan. Dua halaman (tinjauan identitas, Pengguna) ditulis Antigravity (Gemini Helium XHigh), diff-nya dibaca dan dirapikan. Tinjauan diff lengkap oleh model yang sama menemukan dua galat baru: `longDate` tidak terdefinisi di Susunan acara (halaman tidak terbuka) dan langkah Kembali ganda di Peran. Keduanya dibetulkan. `tests/check.mjs` tidak menangkap nama yang tidak terdefinisi; 37 file dipindai dengan `deno lint` (`no-undef`), tidak ada yang tersisa.
- Dilihat di Mode Uji pada 360 px: dialog konfirmasi (juga 320 px), penolakan backup (jawaban server ditiru), Beranda pelayanan, Peran, enam halaman Susunan acara, rekap. Tidak ada overflow atau galat halaman. Belum dicek di HP.
- Not tested: membuka WhatsApp dari undangan, bagikan gambar/PDF Field ke aplikasi lain, check-in kantor (meminta lokasi HP), WebKit, screen reader.

## Risks and open questions
- **Tidak diubah pada putaran alur per modul:** tab Keuangan, Kantor dan Inventaris tidak menambah langkah Kembali; isian yang belum disimpan tetap hilang bila sesi berakhir; tautan langsung sebelum masuk berakhir di Beranda.
- **Sisa temuan audit 26 Des:** kolom Tim dan Jumlah tim di ekspor rekap tetap kosong untuk pelayanan yang dibuat di MSA. Nama tim memerlukan izin `team:read`, yang tidak dimiliki semua pembaca rekap, dan `teamSize` hanya dihitung sampai tujuh hari sesudah pelayanan.
- Workbook: butir yang disisipkan di spreadsheet dengan kolom PERSIAPAN kosong dihitung sebagai pelayanan. Butir yang batasnya berbeda dari namanya berisi "Ya"/"Tidak" tetap, jadi tidak ikut berubah bila agendanya diganti di spreadsheet.
- Admin lama tidak punya nama, jadi tampil sebagai "Admin" atau "Superadmin". Dua PIC lama tidak bisa dibedakan di halaman Perangkat dan backup; UID-nya tetap tersimpan, dan audit Pengguna (Superadmin) menampilkan username.
- **Index produksi:** Beranda (`organizationId`, `status`, rentang `startDate`) dan kalender (`organizationId`, `status`, rentang `startDate`, kadang `programId`) memakai kesamaan ditambah rentang pada field lain. Firestore asli memerlukan composite index untuk bentuk itu, sedangkan `firestore.indexes.json` masih kosong dan emulator tidak memeriksanya. Pernyataan di `2026-12-17-claude-p1-p3-langkah-produksi.md` bahwa query yang ada tidak memerlukannya jadi tidak tepat. Ini sudah begitu sebelum perubahan ini.
- Daftar Pelayanan tetap membaca semua pelayanan organisasi pada setiap permintaan, juga saat difilter. Pada 2.000 pelayanan itu 2.000 pembacaan Firestore per bukaan. Jalan keluarnya filter tanggal di query, yang memerlukan composite index di atas.
- Perangkat lambat saat beberapa permintaan datang bersamaan: sudah dibetulkan untuk satu proses server (lihat "Perangkat lambat"). Empat tab Chrome desktop sekaligus di Mode Uji: semua siap dalam 3,3–8,7 detik (tiga putaran, dihitung dari membuka halaman). Belum diuji di Firestore asli. Beberapa proses server masih bisa bertabrakan pada dokumen `pairingLimits` yang sama; batasnya tetap dijaga oleh transaction. `listDevices` masih membaca riwayat tiap perangkat satu per satu (sekitar 0,05 detik untuk empat perangkat).
- PIC pelayanan yang ditugaskan bisa menyunting draf, tetapi tidak pelayanan terbit, karena itu juga perlu izin terbit (aturan lama, sama untuk PIC program).
- "Penugasan aktif" juga memuat tugas pada pelayanan yang dibatalkan, sama seperti status "Aktif" di Penugasan.
- Sheet harus terbuka untuk siapa saja yang punya link, jadi nama tim di dalamnya juga terbaca mereka. Alternatifnya tempel isi sel.
- Bila susunan kolom sheet berubah, impor ditolak dengan pesan. Nama tab MASTER dibaca dari halaman `/htmlview`; bila Google mengubahnya, isi FIELD yang dipakai.
- Butir yang Approved di sheet dicatat disetujui oleh akun yang menjalankan sync.
- Mode Uji dan test tidak memanggil Google secara otomatis; jalur baca nyata hanya diuji manual.

## Serah terima
- Task author and turn status: Claude, selesai.
- Baseline commit: a30f1cc; task scope/paths: lihat Changes.
- Local changes of other tasks that are kept: `.claude/launch.json` (sudah dirty sebelumnya; entri `msa-test` dari task ini juga ada di sana), `screenshots/` untracked.
- Remaining work, cross-area needs, or unresolved conflicts: none.

## For the reviewer
- Requested focus: pembacaan URL eksternal di `backend/msa-sheet-source.mjs`, merge ID butir di `rundown-sheet.js`.
- Diff: `git diff a30f1cc -- <task-paths>`
