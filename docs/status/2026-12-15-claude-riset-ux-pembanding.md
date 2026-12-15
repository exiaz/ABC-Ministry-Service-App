# Riset UX: aplikasi pembanding untuk redesign MSA

Tanggal: 15 Desember 2026 · Agen: Claude (orkestrator) · Jenis: riset, tanpa perubahan kode.

## Tujuan

Pengguna menilai UI/UX MSA kurang intuitif dan meminta riset aplikasi/web dengan prinsip yang sama. Prinsip MSA (dari `docs/msa-plan/BRIEF.md` §0, §10 dan `docs/ui-overhaul/BRIEF.md` §8): satu hub operasional untuk relawan, staf, supervisor dan pimpinan; tampilan ditentukan izin, organisasi dan tanggung jawab saat ini; mobile-first 360 px; satu aksi utama per layar; alur Mentor dan Relawan ringkas.

## Pembanding

| Aplikasi | Kemiripan dengan MSA | Pola yang relevan | Catatan sumber |
|---|---|---|---|
| Planning Center (Services, Church Center, app Planning Center 2026) | Pelayanan gereja, jadwal relawan, admin vs relawan | Aplikasi/tampilan dipisah per peran: admin punya hub sendiri, relawan cukup "My Schedule". Permintaan dan undangan yang perlu dijawab ditaruh paling atas, di bawahnya linimasa jadwal. Terima/tolak langsung dari daftar; push notification membuka item terkait. | Blog dan changelog vendor |
| Connecteam | Hub semua-dalam-satu untuk pekerja lapangan: absensi GPS/geofence, checklist, formulir, jadwal | Satu aplikasi dengan banyak modul, tapi tiap orang hanya melihat modul miliknya. Pengguna baru cepat paham tanpa pelatihan. Kelemahan yang dikeluhkan: tampilan jam kerja kurang jelas, tata letak membingungkan saat modul banyak. | Ulasan G2/Capterra; satu ulasan dari pesaing (bias) |
| Sortly | Inventaris per lokasi (folder bersarang = gedung/ruang/rak), pinjam-kembali | Lokasi sebagai folder yang bisa ditelusuri, foto barang besar, pindai untuk keluar/masuk, "siapa memegang apa". Kelemahan: aplikasi ponsel tanpa aksi massal. | Situs vendor, ulasan |
| Brightwheel | Absensi anak oleh guru di ponsel | Absensi per kelas: ketuk anak atau "Pilih semua", lalu aksi di bilah bawah. Klaim "satu ketuk per anak" dari vendor; alur resminya beberapa langkah. Mengoreksi absensi dikeluhkan lambat. | Situs dan help center vendor, ulasan App Store |
| Ramp | Pengajuan nota, persetujuan | Antrean "Needs action" untuk penyetuju; notifikasi nota yang kurang langsung membuka transaksinya; rekomendasi keputusan berdasarkan kebijakan. | Situs dan help center vendor |
| Breeze ChMS | Manajemen gereja kecil-menengah | Dipuji karena sederhana; vendor sedang merombak semua bagian agar lebih mobile-friendly. | Ulasan G2 |

Tidak ditemukan uji kegunaan independen untuk alur jadwal relawan di ChurchSuite, Elvanto atau Breeze.

## Temuan pada MSA saat ini (dari kode, belum uji pengguna)

- Navigasi disusun per modul/halaman: `msa-session.js` mengelompokkan sampai 10 halaman di "Ruang kerja" dan 10 di "Pengelolaan". Pengguna harus tahu modul mana yang berisi tugasnya.
- Ikon dipakai berulang untuk tujuan berbeda (`list-checks` 4×, `users` 5×, `file-pen` 3×), sehingga ikon tidak membantu membedakan menu.
- Beranda belum menjadi daftar "yang perlu saya kerjakan"; dasbor per tanggung jawab (BRIEF §10) belum dibuat.

## Pola yang disarankan untuk MSA

1. **Beranda = kotak tugas ("Perlu tindakan")**, gabungan dari semua modul yang diizinkan: undangan pelayanan untuk dijawab, absensi kelompok hari ini, nota menunggu verifikasi, opname menunggu persetujuan, pinjaman siap diserahkan, absensi kantor bertanda. Setiap kartu punya satu tombol aksi. Sumber: Planning Center, Ramp.
2. **Navigasi per peran, bukan per modul**: Relawan/Mentor cukup Beranda, Jadwal, Riwayat, Akun. Modul pengelolaan masuk satu menu "Kelola" yang hanya muncul bila ada izinnya. Sumber: pemisahan aplikasi admin/relawan Planning Center, Connecteam.
3. **Hari ini di atas, sisanya di bawah**: kartu "Hari ini" (pelayanan, check-in kantor) di puncak Beranda, lalu linimasa minggu ini.
4. **Inventaris sebagai penelusuran lokasi**: Gedung → Ruang → Rak, dengan barang dan aksi (catat masuk/keluar, serahkan pinjaman) di dalam lokasi, bukan tab terpisah per jenis transaksi. Sumber: Sortly.
5. **Absensi daftar-lalu-bilah-aksi**: pilih banyak anak, aksi di bilah bawah; koreksi dari tempat yang sama tanpa membuka profil satu per satu (menghindari keluhan Brightwheel).
6. **Ikon unik per tujuan** dan label yang memakai kata kerja tugas ("Ajukan nota", "Hitung stok") alih-alih nama modul.

## Batas riset

- Sumber sebagian besar materi vendor dan situs ulasan, bukan uji kegunaan independen.
- Belum ada tangkapan layar atau uji tugas dengan pengguna MSA nyata; temuan MSA berasal dari membaca kode navigasi.
- Belum dicek aplikasi lokal Indonesia.

## Langkah berikutnya yang diusulkan

Pilih arah (misalnya Beranda kotak tugas + navigasi per peran), lalu buat mockup 360 px untuk 2–3 peran sebelum kode apa pun. Perubahan Beranda yang menggabungkan data lintas modul butuh endpoint ringkasan baru di `backend/` (bukan pekerjaan tampilan saja).

## Sumber

- https://www.planningcenter.com/blog/2026/04/planning-center-app
- https://www.planningcenter.com/changelog/services/4402895291419-new-my-services-in-church-center
- https://www.planningcenter.com/changelog/services/new-household-scheduling-support-in-church-center
- https://help.planningcenter.com/en/140937-view-your-scheduled-plans.html
- https://clockify.me/reviews/connecteam-review
- https://www.capterra.com/p/153140/Connecteam/reviews/7215208/
- https://sortly.com/business-inventory-app/
- https://www.sortly.com/industries/facilities-inventory-management-software
- https://intercom.help/brightwheel/en/articles/1031829-log-student-attendance-as-staff
- https://mybrightwheel.com/child-care-attendance-tracking/
- https://support.ramp.com/ramp-mobile-app
- https://ramp.com/expense-management
- https://www.g2.com/compare/yourgiving-inc-breeze-chms-vs-elvanto
