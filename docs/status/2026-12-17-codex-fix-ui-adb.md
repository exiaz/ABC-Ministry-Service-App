# Perbaikan UI MSA dan verifikasi ulang Android

Codex · 17 Desember 2026 · development @ 817ffbc · IMPLEMENTED · Production NO-GO

Tindak lanjut [audit A01–A09](2026-12-17-codex-audit-ui-adb.md). Laporan audit awal dipertahankan. Bukti PNG tersimpan di `C:\Users\HYPE AMD\Documents\Codex\2026-12-17\ba\work` dan salinan ZIP di folder outputs sesi Codex.

## Hasil

| ID | Perubahan dan verifikasi | Bukti |
| --- | --- | --- |
| A01 | Visual Studio menghitung skala sesudah panel terlihat. Tinggi awal berubah dari 0 ke 600 CSS px di Chrome Android tanpa mengganti mode. | recheck-preview.png |
| A02 | Sheet Kelola dan Buat memakai CloseWatcher bila tersedia. Swipe Back di Visual Studio menutup Kelola, fokus kembali ke summary, swipe berikutnya kembali ke Beranda. | fix-menu.png, fix-back.png |
| A03 | Kalender memadankan ID PIC dengan pilihan resmi organisasi yang dapat diakses. Detail Ad Hoc pada dua jalur menampilkan “Anda”. Jika label tidak tersedia, UI menyatakan “Nama PIC tidak tersedia”. | fix-pic.png, recheck-detail.png |
| A04 | Halaman awal menunggu pemeriksaan sesi. Pelayanan tidak lagi mengklaim draf sudah tersimpan. Gangguan koneksi menyediakan Coba lagi. | final-loading.png, recheck-final.png |
| A05 | Kalender berada di bawah Pelayanan. Ketiga tab terlihat, scrollWidth dan clientWidth sama-sama 345 px di ponsel. | fix-calendar.png |
| A06 | Aksi Sunting dan Lihat di kalender muncul sebelum informasi tambahan. 13 kolom kosong dapat dibuka. Angka 0 tetap nilai terisi. | recheck-detail.png |
| A07 | Placeholder “Pilih anggota” dan bantuan singkat menggantikan instruksi berulang. | fix-form.png |
| A08 | Menu terbuka memakai latar gelap. Kuning tetap menunjukkan halaman aktif. | recheck-account.png, fix-menu.png |
| A09 | HTTP 503 khusus fitur rundown nonaktif menyediakan tautan kembali ke detail yang sama. Tautan diuji hingga detail Ad Hoc. Retry tetap tersedia untuk error sementara. | fix-rundown.png |

## Verifikasi dan data

- npm.cmd run check lulus untuk 355 file. npm.cmd test lulus 469/469. node tests/msa-stories-browser.mjs lulus dengan data fiktif dan port terisolasi. git diff --check bersih untuk file perubahan.
- Chrome lokal dengan API simulasi menguji 503 → retry → 401 → tampilan masuk, sesi valid dan preview. Uji layout tab terisolasi pada 360, 376, 390, 520 dan 768 px menghasilkan tinggi 48 px tanpa overflow.
- Ponsel melalui tools/phone-cdp.mjs dan ADB, 376 × 715 CSS px. Pilot sempat tidak dapat dihubungi. Setelah server tersedia dan pengguna masuk lagi, Kalender menampilkan tiga pelayanan yang cocok dengan audit awal (Ad Hoc, Reguler, PIC). Ad Hoc masih revisi 2. Beranda menunjukkan 1 mendatang, 0 tanggung jawab dan 0 draf tinjauan. Bukti recheck-home.png dan recheck-events.png. Tab dikembalikan ke Beranda.
- Tidak ada perubahan data pilot oleh pemeriksa. Ini pemeriksaan sampel, bukan perbandingan seluruh database. Tidak ada restart, reset, logout, publikasi, commit atau push.

## Kontrak yang berubah

Tidak ada perubahan API, izin, skema atau route. Teks awal “Draf pelayanan” menjadi “Pelayanan”. Kolom kosong mempertahankan nilai tampilan “—” di dalam details. Smoke test membuka kelompok itu sebelum memeriksa nilainya.

## Kebutuhan integrasi

Tidak ada perubahan server. Integrator perlu memeriksa versi cache bila aset ini masuk rilis PWA. Tidak mengubah sw.js, PROJECT_STATUS.md, .claude/launch.json atau screenshot lama.

## Serah terima

Belum menguji akun pic.pilot, seluruh suite browser emulator, atau editor rundown aktif. Browser tanpa CloseWatcher tetap menggunakan tombol tutup, ketuk luar atau Escape. Tidak ada perubahan kebijakan CSP atau konfigurasi fitur.

## Verifikasi lanjutan dan terminologi

- Ikon status memakai CSS tanpa data URL. Chrome dengan CSP pilot dan respons sesi simulasi 401 dan 503 menampilkan kedua ikon tanpa pelanggaran CSP. Gambar welcome bawaan termuat ketika metadata publik mengembalikan 404 sesuai kontrak.
- Field dan Undangan Volunteer menampilkan status fitur nonaktif dan jalan kembali saat menerima 503 khusus pilot. Gangguan sementara masih menyediakan retry. Ponsel kembali ke Beranda setelah pengecekan.
- Teks tampilan “Relawan” → “Volunteer” mencakup menu, judul halaman, filter, label aksesibilitas, penugasan, laporan, undangan, izin, dan pesan server. Hash lama `#relawan=`, ID, data dan permission tetap sama. Enam file backend diverifikasi hanya berubah pada istilah. Server tidak di-restart sehingga teks backend baru berlaku setelah proses berikutnya memuat source.
- Pemeriksaan akhir lulus untuk 355 file, 469 unit test dan browser smoke 2B, 2D, 2E. Skenario emulator UI diperbarui tetapi belum dijalankan. Bukti tambahan di arsip MSA-followup.zip mencakup auth-401.png, auth-503.png, after-field.png dan volunteer-invitations.png.
