# Audit visual modul MSA dan pengelolaan Peran

Agent: Codex · Branch: development · Base: f48d978 · Date: 2026-12-21
Status: IMPLEMENTED · Production: NO-GO

## Summary
Audit melalui launcher passwordless Mode Uji dengan Superadmin fiktif. Perbaikan mencakup navigasi mobile, proporsi form dan tab, filter, serta alur pengelolaan Peran.

## Changes
- `msa-shell.css` memisahkan area navigasi dari konten saat scroll. Menu terbuka berada di atas bar Simpan dan toast. Tab Inventaris, Penugasan, Keuangan dan Susunan acara dapat membungkus ke baris berikutnya.
- `ui/msa-admin.css`, `ui/msa-partners.css` merapikan heading, field, dialog dan checkbox berlabel. Label checkbox tetap menjadi area sentuh minimal 48 px.
- `ui/msa-inventory.css` memulihkan keterbacaan baris lokasi dan breadcrumb yang terkena aturan tombol umum. CSS Keuangan, Volunteer, Rekap dan Laporan merapikan ringkasan, filter dan tombol cetak/ekspor.
- `msa-roles.js`, `ui/msa-roles.css` memisahkan peran khusus dan hanya baca. Pencarian, filter Aktif/Diubah, kategori dengan jumlah izin, Urungkan dan rincian perubahan sebelum konfirmasi menggunakan data yang sudah tersedia.
- Referensi alur dari riset Terra — [Discord Permissions FAQ](https://support.discord.com/hc/en-us/articles/206029707-Setting-Up-Permissions-FAQ) dan [Roles and Permissions](https://support.discord.com/hc/en-us/articles/214836687-Discord-Roles-and-Permissions). Pencarian izin dan filter perubahan disesuaikan untuk MSA. Tidak menambahkan hierarki role atau pengelolaan anggota.

## Kontrak yang berubah
Elemen Peran ditambah pencarian, filter, disclosure kategori dan tindakan reset. Simpan muncul saat ada perubahan. ID lama, hash route, endpoint, payload, pemeriksaan izin, alasan, password dan revisi tetap. Tidak ada perubahan backend atau data pengguna.

## Kebutuhan integrasi
- Tidak perlu bump cache sw.js atau modul server baru.
- Usulan indeks PROJECT_STATUS.md untuk 21 Desember 2026 — Audit awal 23 halaman di empat lebar dan perbaikan manajemen Peran.

## Actual verification
- Chrome Mode Uji, 23 halaman × 360, 390, 768, 1365 px. Beranda, Pelayanan, Keuangan, Inventaris, Mitra, Cerita, Volunteer, Penugasan, Rekap, Laporan, Impor, Peran, Pengguna, Akun Admin, Akses, Perangkat, Organisasi, Dasbor, Jenis mitra, Absensi kantor, Undangan, Susunan acara dan Field. Pada tampilan awal tidak terdeteksi overflow horizontal halaman, tab terpotong, benturan antarkontrol yang diukur di main, atau kontrol akhir tertutup navigasi setelah scroll penuh. Field memakai kondisi belum terbit. Ini bukan pengujian semua kombinasi data.
- Android BRP_NX1 via ADB, Chrome 376 × 715. Cek Pengguna, Inventaris dan sublokasi, Kelola di atas bar Simpan, serta Peran sampai preview perubahan dan pembatalan. Tidak mengirim perubahan izin. Screenshot Peran lokal di .emulator-data/visual-roles-20261221/.
- npm.cmd run check lulus 362 file. node tests/pil-browser.mjs lulus 424 assertion. Suite token, state, fokus portal dan browser Penugasan, Mitra, Impor, Rekap, Undangan serta Volunteer lulus 14/14 secara serial. Run awal paralel gagal karena pilot dipakai bersama dan aturan modul di CSS komponen umum. Aturan dipindahkan ke shell dan test dijalankan serial.
- node --test tests/msa-roles-browser.mjs tests/msa-roles.test.mjs lulus 12/12. Test browser baru memakai fixture lokal untuk pencarian, preview, pembatalan dan peran hanya baca.

## Risks and open questions
Belum menguji semua dialog, iOS, screen reader, semua peran, penyimpanan langsung di HP atau suite emulator penuh. Launcher passwordless hanya untuk data fiktif dan tidak menghapus kewajiban konfirmasi password.

## Serah terima
Codex selesai di development dari f48d978. Perubahan lokal .claude/launch.json dan screenshots/ tetap terpisah. Tidak ada push atau deploy.
