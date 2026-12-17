# Audit UI dan alur MSA di Chrome Android

Codex · 17 Desember 2026 · development @ 817ffbc · PARTIAL · Production NO-GO

Pratinjau Visual Studio kosong pada dua kunjungan. Gestur Back saat Kelola terbuka meninggalkan halaman di bawahnya. Di Kalender, keterangan penanggung jawab berbeda dari detail pengelolaan untuk pelayanan yang sama. Audit ini hanya menghasilkan laporan.

## Metode dan bukti

- Ponsel Android fisik, Chrome, viewport 376 × 715 CSS px, pilot fiktif di `http://127.0.0.1:4277`, sesi Superadmin. Pemeriksaan melalui `node tools/phone-cdp.mjs`, screenshot, pengukuran DOM, `history.back()` dan swipe dari tepi kiri lewat ADB. Click CDP bersifat programatis.
- Semua nama PNG di bawah relatif terhadap `C:\Users\HYPE AMD\Documents\Codex\2026-12-17\ba\work\`. Bukti lokal di luar Git. Untuk mengulang, buka URL dari Beranda yang sudah masuk, tunggu navigasi tampil dan gulir ke bawah untuk gambar berakhiran `-end`.
- Acuan lokal [BRIEF §8](../ui-overhaul/BRIEF.md#8-prinsip-desain-dan-ux-dipindah-dari-agentsmd), AGENTS.md, checklist web-pwa dan quality-assurance. Acuan eksternal [Android navigation](https://developer.android.com/guide/navigation/principles), [Material 3 bottom sheets](https://m3.material.io/components/bottom-sheets/guidelines), [Learn PWA](https://web.dev/learn/pwa) dan [WCAG 2.2](https://www.w3.org/TR/WCAG22/). Penilaian severity berdasarkan dampak pada tugas pengguna.

## Temuan

### A01 · Tinggi · flow · /visual-studio.html

Buka Visual Studio lalu gulir ke Pratinjau. Teks menyatakan gambar bawaan tampil, tetapi area gambar hilang. Pada dua kunjungan, `.preview-wrap` berukuran 281 × 0 dan `#layout-preview` memakai `scale(0)`. Saat mode Komputer memicu event `input`, tinggi menjadi 185 px dan gambar muncul. Pengguna tidak bisa memeriksa hasil awal sebelum menyimpan. Ini menghambat pemeriksaan visual yang diminta checklist QA. Bukti `preview.png`, `preview-repeat.png`, `preview-fixed.png`.

Di `visual-studio.js:55–63,110`, `layout()` mengukur lebar sebelum `#studio` ditampilkan. Tampilkan panel sebelum mengukur atau panggil ulang `fitPreview()` segera setelah panel terlihat. Uji kedua mode sejak kunjungan pertama tanpa resize.

### A02 · Sedang · flow · /visual-studio.html dan /msa-events.html

Dari Akun Admin buka Visual Studio, buka Kelola lalu swipe Back. Chrome kembali ke Akun Admin. Dari detail pelayanan, `history.back()` saat Kelola terbuka juga langsung kembali ke Beranda. Pengguna kehilangan posisi ketika hanya ingin menutup sheet. Bukti `studio-menu.png` → `gesture.png` dan `detail-menu.png` → `back.png`. Acuan Android Back dan Material 3 bottom sheets.

Di `msa-session.js`, tangani permintaan tutup dari sistem saat sheet aktif, misalnya dengan `CloseWatcher` bila tersedia. Kembalikan fokus ke pemicu dan lepas handler saat sheet ditutup. Uji Back kedua agar tetap menuju halaman sebelumnya.

### A03 · Sedang · intuitif · /msa-events.html#kalender

Buka Pelayanan Ad Hoc Fiktif dari Kalender, lalu dari Kelola pelayanan. Revisi 2 yang sama menampilkan “PIC belum bernama” di Kalender dan “Anggota 47e107f7 (Anda)” di pengelolaan. Pengguna sulit memastikan tanggung jawabnya. Bukti `adhoc2.png` dan `manage-top.png`. Acuan BRIEF §8 tentang kejelasan dan kesesuaian data dengan izin.

Periksa `picDetail(e.picLabel)` dan `picName(e.picMembershipId)` di `msa-events.js:85–89,126,193`. Gunakan “Anda” hanya bila identitas diri terverifikasi. Bila label tidak tersedia, nyatakan “Nama PIC tidak tersedia” tanpa menebak status penugasan atau membuka identitas tambahan.

### A04 · Sedang · flow · / dan /msa-events.html#baru

Tombol + sempat menampilkan “Draf pelayanan” dan “Pelayanan tersimpan sebagai draf” sebelum formulir kosong tampil. Saat Back, layar Masuk terlihat meski sesi pulih sendiri. Dua transisi ini bisa membuat pengguna mengira data sudah disimpan atau sesi berakhir. Bukti `baru.png`, `baru-loaded.png`, `form.png`, `back.png`, `backhome.png`. Acuan Learn PWA dan BRIEF §8 mengenai status yang jelas.

Tampilkan status netral selama pemeriksaan sesi dan pemilihan route. Tampilkan ajakan masuk hanya setelah status anonim terkonfirmasi. Pertahankan pemeriksaan sesi pada `pageshow` di `msa-session.js`. Screenshot membuktikan transisi, penyebab bfcache belum diisolasi.

### A05 · Sedang · intuitif · /msa-events.html#kalender

Tab “Kelola pelayanan” terpotong di kanan. Tepi kanan `#draft-show` mencapai x=433 pada viewport 376. Tab dapat digulir, tetapi fungsi pengelolaan sulit dikenali. Kalender juga menyorot Kelola pada bottom nav sementara formulir baru menyorot Pelayanan. Bukti `calendar.png`, `manage.png`, `form.png`. Acuan navigasi Android dan BRIEF §8.

Pendekkan label tab lokal menjadi “Kelola” dengan konteks Pelayanan yang jelas, atau izinkan baris kedua di `#calendar-nav`. Pastikan tab aktif terlihat dan tentukan satu induk navigasi untuk Kalender. Uji ulang pada 360 px.

### A06 · Sedang · ruang kosong · /msa-events.html → Kelola pelayanan

Detail Ad Hoc menampilkan deretan kolom kosong dari Mitra hingga Dokumentasi. Setiap label dan tanda “—” memakai baris terpisah. Pengguna harus melewati lebih dari satu layar untuk mencapai Sunting pelayanan dan Riwayat perubahan. Bukti `manage-top.png`, `manage-detail.png`. Acuan BRIEF §8 tentang alur ringkas.

Di `extDetail` pada `msa-events.js`, ringkas nilai opsional kosong menjadi satu baris yang dapat dibuka. Pertahankan nilai nol, informasi wajib yang belum lengkap dan semua nilai terisi.

### A07 · Rendah · intuitif · /msa-events.html#baru

Placeholder Penanggung Jawab Pelayanan terpotong. Petunjuk mengulang “penanggung jawab oleh penanggung jawab” tanpa menjelaskan siapa yang dapat dipilih. Bukti `pic.png`. Acuan [WCAG 3.3.2](https://www.w3.org/WAI/WCAG22/Understanding/labels-or-instructions.html) sebagai panduan kejelasan, tanpa menyimpulkan pelanggaran AA.

Pertahankan label lengkap. Gunakan “Pilih anggota” pada `#draft-pic` dan “Pilih anggota yang sudah memiliki izin. Pilihan ini tidak mengubah hak akses.” pada `#pic-help`.

### A08 · Rendah · intuitif · /

Beranda tetap kuning ketika Kelola atau Akun juga mendapat latar kuning. Dua penanda serupa mempersulit pembedaan halaman saat ini dari menu terbuka. Bukti `kelola.png`, `akun.png`. Acuan Material 3 dan BRIEF §8. Bedakan gaya pemicu terbuka dari destinasi aktif di `#msa-navigation`. Pertahankan semantik halaman aktif dan focus ring.

### A09 · Rendah · flow · /msa-rundown.html?org=fictional-yayasan-abc&event=fictional-adhoc-event

Pilot mengembalikan HTTP 503 untuk rundown dan invitations. Kartu tidak muncul di detail pengelolaan. URL langsung memberi pesan “Susunan acara uji tidak aktif” dengan aksi utama “Coba lagi”. Retry tidak dapat mengaktifkan fitur. Bukti `manage-detail.png`, `rundown.png`. Acuan checklist web-pwa tentang pemulihan dari layanan yang tidak tersedia.

Untuk status fitur nonaktif yang dikenali, utamakan kembali ke pelayanan. Pertahankan retry untuk gangguan sementara. Jangan tampilkan kartu terlarang atau mengubah izin. Ini batas konfigurasi pilot, belum terbukti sebagai kegagalan editor.

## Cakupan dan hasil lain

| Area | Bukti dan hasil |
| --- | --- |
| Beranda, Akun, Kelola, + | `home.png`, `akun.png`, `kelola.png`, `form.png`. Sheet memiliki scrim dan tombol tutup. Sepuluh tautan Kelola terukur 313 × 56 px. Lima label pendek termuat dalam aria-label lengkap. Tombol + membuka formulir dan fokus pada Nama pelayanan. |
| Pelayanan | `msa-events.png`, `msa-events-end.png`, `calendar-end.png`, `detail2.png`, `detail-end.png`. Pada posisi awal, sebagian “Lihat detail” tertutup bottom nav. Setelah scroll tombol terlihat seluruhnya. Tambahkan ruang sebelum tombol bila perlu agar langsung terbaca. |
| Organisasi dan Dasbor kehadiran | `msa-core-end.png`, `msa-dashboard.png`. Administrasi platform dapat dicapai. Dasbor memberi arahan memilih sekolah. |
| Pengguna, Identitas, Pemulihan | `msa-users-end.png`, `identity-review.png`, `account-recovery.png`. Empty state tampil. Tidak ada permintaan yang diproses. |
| Kesiapan migrasi | `migration-readiness.png`, `migration-readiness-end.png`. Hasil struktur dan keputusan produksi punya lingkup berbeda. Istilah “GO” dan “NO-GO” berdekatan, sehingga label lingkup perlu dipertahankan. |
| Perangkat dan Akun Admin | `msa-devices-end.png`, `msa-accounts-end.png`, `checkbox.png`. Checkbox 48 × 24 px berada pada label yang dapat diketuk setinggi 48–56 px. |

Lebar dokumen pada sampel terukur sama dengan viewport 376 px. Scroll horizontal lokal di tab berbeda dari overflow halaman. Tidak ditemukan konten terakhir yang tetap tertutup setelah scroll maksimum pada halaman panjang yang diperiksa. Tinggi minimum 48 px adalah aturan proyek. [WCAG 2.5.8 AA](https://www.w3.org/WAI/WCAG22/Understanding/target-size-minimum.html) memakai 24 × 24 CSS px dengan pengecualian tertentu. Console mencatat HTTP 404 untuk `/visual/published/welcome`. Gambar bawaan tetap terlihat di `back.png`.

Swipe Back dari Organisasi, Dasbor kehadiran, Pengguna, Identitas, Pemulihan, Kesiapan migrasi, Perangkat, Akun Admin, dashboard Pelayanan dan Kalender kembali ke Beranda dengan navigasi aktif. Saat pengujian #baru, sesi berakhir. Endpoint `/api/portal/session` mengembalikan HTTP 401 dan formulir Masuk tetap muncul (`gesture-form.png`). Penyebab berakhirnya sesi belum diketahui. Kontrol ponsel dihentikan. Swipe dari #baru, detail, rundown dan Beranda belum terverifikasi. Sebelumnya `history.back()` dari #baru dan detail kembali ke Beranda, dari rundown kembali ke Pelayanan.

## Kontrak yang berubah

Tidak ada. Hanya laporan ini yang ditambahkan. Source, data, konfigurasi pilot, `.claude/launch.json` dan 32 screenshot lama di repo tidak diubah oleh audit.

## Kebutuhan integrasi

Tidak perlu cache bump, perubahan server, deploy, atau perubahan PROJECT_STATUS.md. Tidak ada commit atau push.

## Serah terima

Urutan lima perbaikan yang disarankan untuk Claude setelah disetujui pengguna

1. Ukur Pratinjau setelah panel terlihat (A01).
2. Tutup Kelola dengan Back sebelum meninggalkan halaman (A02).
3. Selaraskan keterangan PIC sesuai izin (A03).
4. Gunakan status netral selama sesi dan route dimuat (A04).
5. Pastikan tab Kelola pelayanan terbaca dan posisi Kalender konsisten (A05).

### Batas verifikasi

- Seluruh pemeriksaan terautentikasi memakai Superadmin. Akun pic.pilot tidak diuji. Modul inventory, finance, office, volunteers, reports, partners, stories dan recap tidak muncul sebagai pilihan modul pada sesi ini. Tidak ada pergantian akun.
- Editor rundown dan Field tidak dapat diuji karena fitur pilot nonaktif. Tidak ada draft baru, penyimpanan, publikasi, penghapusan, ekspor, reset password atau klik Keluar. Konfirmasi Keluar hanya diperiksa di source `msa-session.js:181–195`.
- Tidak menguji desktop sign-in, standalone PWA, offline, viewport 360 px, keyboard virtual, TalkBack atau seluruh rasio kontras. Audit ini tidak menyatakan kepatuhan WCAG AA. Tidak ada data lapangan persentil ke-75 untuk [Core Web Vitals](https://web.dev/articles/vitals). Jeda CDP bukan pengukuran LCP, INP atau CLS.
- Tidak menjalankan build atau test suite karena hanya laporan yang ditulis dan pilot aktif harus dipertahankan.
