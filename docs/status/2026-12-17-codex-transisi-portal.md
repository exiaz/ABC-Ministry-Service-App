# Transisi portal dan waktu pemeriksaan sesi

Codex · development @ 20537de · 17 Desember 2026 · IMPLEMENTED · Production NO-GO

## Perubahan

- Pemeriksaan modul independen berjalan paralel per request. Urutan menu, pemeriksaan akhir identitas, expiry, revocation, dan aturan izin dipertahankan. Tidak ada cache izin.
- Setelah sesi dan akses halaman terverifikasi, navigasi dan data halaman disiapkan bersamaan. Beranda, Pelayanan dan halaman dengan status awal standar menampilkan kerangka konten. Status tetap tersedia untuk screen reader. Animasi mengikuti prefers-reduced-motion.
- Beranda terautentikasi melewati request gambar welcome. Formulir baru mengambil organisasi dan opsi dari organisasi yang boleh membuat pelayanan. Daftar dimuat saat diperlukan. Kalender tidak lagi didahului dashboard. Perubahan hash saat request berjalan diproses sesudahnya dengan pemeriksaan isian dan operasi tertunda.
- Perubahan lokal lama di .claude/launch.json dan screenshot Stage 9A tidak disentuh.

## Verifikasi

- Chrome Android 376 × 715, pilot 4277 tanpa restart. Sebelum perubahan, tombol + menjalankan tujuh request API dan formulir terlihat pada sampel 9,74 detik. Dengan frontend baru, tiga request selesai pada sekitar 5,52 detik, fokus di nama pelayanan dan Batal memuat daftar. Backend lama masih membutuhkan sekitar 4 detik untuk sesi.
- Pilot fiktif terpisah port 4377 dengan backend baru, Chrome headless 376 × 715. Sampel terakhir dalam milidetik dari Navigation Timing dan Resource Timing. Waktu halaman mencakup penantian selector oleh Playwright.

| Halaman | Sesi Superadmin | Halaman Superadmin | Sesi PIC | Halaman PIC |
|---|---:|---:|---:|---:|
| Beranda | 935 | 2513 | 750 | 1991 |
| Formulir baru | 893 | 2964 | 690 | 2477 |
| Kalender | 871 | 4129 | 555 | 3025 |
| Dashboard Pelayanan | 804 | 2990 | 689 | 2470 |

- Satu uji awal timeout saat Batal langsung diikuti navigasi Kalender. Regression test menahan respons daftar saat perubahan hash. Uji ulang lulus termasuk membuka ulang + setelah Batal.
- npm.cmd run check lulus 355 file. npm.cmd test lulus 469/469. Smoke browser 2B, 2D dan 2E lulus. Pemeriksaan terpisah untuk respons sesi 401/503, fallback gambar, preview dan lebar tab 360–768 px lulus.
- Angka dari dua lingkungan berbeda, bukan benchmark produksi. Pilot sementara sudah ditutup. Ponsel kembali di Beranda. Pada reload terakhir di ponsel blok statistik diukur 120 CSS px saat memuat dan sesudah data tampil. Tidak ada error console pada reload ini.

## Lanjutan kalender

- Kalender meminta katalog filter dan jadwal secara paralel. Kembali ke agenda memulihkan fokus ke kartu asal jika kartu masih tersedia dan revisi detail sama dengan daftar. Jika revisi berbeda atau detail dibuka langsung, aplikasi mengambil ulang daftar.
- Chrome Android pada pilot 4277, backend lama. Request katalog dan jadwal dimulai dengan selisih 1 ms. Setelah membuka detail dan kembali, fokus berada di kartu asal dan jumlah request jadwal tetap satu. Ponsel kembali ke Beranda dengan sesi aktif.
- UI 2B smoke lulus dengan respons katalog ditahan dan dengan simulasi perubahan revisi. Pilot terpisah 4377 lulus untuk Superadmin dan PIC. Pada navigasi kalender, pemeriksaan sesi masing-masing memakan 976 ms dan 637 ms di Chrome headless. Waktu ini belum diverifikasi di ponsel dengan backend baru.

## Kontrak yang berubah

Tidak ada perubahan endpoint, skema data, cookie, izin atau hash. Teks pemeriksaan sesi tetap tersedia untuk teknologi bantu.

## Kebutuhan integrasi

Backend aktif setelah restart berikutnya. Jangan restart pilot 4277 dalam tugas ini. Integrator memeriksa cache PWA saat rilis.

## Serah terima

Sesuai pilihan pengguna, sesi aktif dan data sekarang dipertahankan. Setelah restart berikutnya, ukur ulang pada perangkat fisik. Tidak ada push atau deploy.
