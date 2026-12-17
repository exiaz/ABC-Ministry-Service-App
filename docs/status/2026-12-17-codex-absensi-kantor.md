# Absensi kantor di pilot MSA

17 Desember 2026 · Codex · development · pilot lokal

## Kontrak yang berubah

Start MSA mengaktifkan AUTHZ, M3 dan OFFICE_ATTENDANCE di emulator terpadu. Role pilot-office memberi akun pemilik fiktif izin mencatat, meninjau dan mengatur titik kantor untuk kedua organisasi. PIC terbatas tidak mendapat izin absensi. Endpoint dan pemeriksaan izin tetap mengikuti organisasi pada request. ABC Movement dan Yayasan berbagi catatan harian, izin, titik, tinjauan, pengecualian dan retensi lokasi. Backend menyimpan data bersama pada path ABC Movement di emulator. Izin tinjauan di salah satu organisasi berlaku atas kumpulan absensi bersama. Organisasi lain tetap terpisah. Ringkasan bulanan memakai sharedOffice agar laporan gabungan dan XLSX menampilkan satu bagian absensi.

## Kebutuhan integrasi

Beranda dan Kelola membuka Absensi kantor. Tab Saya meminta catatan UID aktif. Tinjau mengecualikan catatan sendiri. Pilihan tanpa lokasi tidak memanggil GPS lagi. Pemberitahuan privasi versi server tetap ditampilkan sebelum check-in pertama. Pengelola cukup menetapkan titik sekali. Peta dimuat hanya saat pengelola membuka pemilih. Gambar peta memakai https://tile.openstreetmap.org sesuai https://operations.osmfoundation.org/policies/tiles/ dengan atribusi dan referrer origin. Koordinat manual tetap tersedia. Tidak ada pengiriman posisi check-in staf ke penyedia peta. Tanpa titik kantor, absensi dengan lokasi memerlukan tinjauan.

## Serah terima

- Check 355 file dan 469 test lulus. Perubahan akhir shortcut Beranda diuji lagi dengan node --check dan Chrome pada pilot terpisah 4377.
- Superadmin membuka absensi dari Beranda. PIC tidak mendapat menu dan akses langsung ditolak. Uji form pelayanan dan kalender lulus untuk kedua akun.
- Chrome dengan data dan koordinat fiktif pada 360 dan 768 px memeriksa titik kantor, privasi, check-in, tinjauan, check-out tanpa lokasi, pengecualian dan akses ditolak. Pengujian tidak mencatat kehadiran pengguna sebenarnya.
- Uji API lintas organisasi lulus untuk akses ditolak tanpa grant, satu check-in, penolakan duplikat, check-out dari organisasi kedua dan konflik pengajuan izin. Lima uji emulator lain lulus termasuk pemilih peta dengan tile simulasi dan satu bagian absensi di laporan gabungan.
- Sebelum restart global, kedua organisasi memiliki nol catatan absensi dan nol titik. Pilot memakai namespace baru. Tidak ada migrasi data lama atau deploy.
- Chrome Android 376 px pada port 4277 setelah restart global. Pemilih organisasi tidak tampil di halaman absen. Tile OSM asli dimuat, zoom dan perubahan koordinat diperiksa. Formulir dibatalkan tanpa GPS atau penyimpanan. Endpoint pengecualian mengembalikan 403 sesuai izin pilot. Setelah perapian akhir peta, node --check msa-office.js dan uji browser 4D-2 lulus lagi.

## Izin lokasi saat absen

Dialog check-in menampilkan ringkasan singkat dan Detail privasi. Permintaan posisi presisi tinggi dijalankan setelah konfirmasi, sekali tanpa cache. Browser mengatur prompt. Izin ditolak, timeout dan lokasi tidak tersedia memiliki pesan berbeda. Tidak ada perubahan kontrak API. Web Geolocation tidak memberi penanda Mock GPS Android. Pemeriksaan radius dan akurasi tetap untuk tinjauan.

Uji Chrome emulator dan kebijakan jarak lulus 2/2, termasuk nol pembacaan sebelum persetujuan, satu pembacaan setelah izin, dan simulasi penolakan tanpa pengambilan ulang. Chrome ponsel menunjukkan status prompt dan dialog ringkas tanpa scroll. Popup native tidak dipicu di ponsel. Tidak ada lokasi atau absensi nyata yang dikirim.
