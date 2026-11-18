# Brief mockup M2 — Direktori mitra, katalog cerita, event diperluas

Dari: Claude (orkestrator) · Tanggal: 16 November 2026 · Paket 2A/2B · Acuan: `docs/msa-plan/SPEC-fase2.md` §2–§3

## Aturan umum (sama dengan M1)
- Bahasa Indonesia, data fiktif saja (organisasi "Yayasan Contoh", "ABC Contoh"; gereja, sekolah dan orang fiktif). Tidak ada data anak.
- Lebar wajib 360 px dan 1365 px (768 opsional). Gaya Pil seperti prompt mockup M1: token warna, radius kapsul, Baloo 2 + Nunito Sans, navigasi bawah pil putih dengan tab aktif kuning; tombol tengah navigasi tetap "Buat pelayanan".
- Target sentuh ≥48 px, kontras AA, status ikon + teks, label selalu terlihat, satu aksi utama per layar, `prefers-reduced-motion`.
- Kontak (nomor/email) hanya tampil pada varian "pengguna berizin kontak"; varian tanpa izin menampilkan "Kontak hanya untuk pengguna berwenang".
- 2–3 varian per layar bila arah belum jelas. Keadaan wajib: kosong, memuat, galat, ditolak, berhasil.

## Layar A — Direktori mitra
Siapa: staf, supervisor, pengelola organisasi. Data: nama, jenis (Gereja/Sekolah/Yayasan/Komunitas/Lainnya), area, status (Aktif/Diarsipkan), jumlah pelayanan, pelayanan terakhir. Daftar + cari + filter jenis/area/status; aksi utama "Tambah mitra". Peringatan duplikat lunak saat nama mirip ("Mungkin sudah ada: GBI Contoh, Surabaya").

## Layar B — Detail mitra
Kepala (nama, jenis, area, status); Kontak (banyak: nama, peran, WhatsApp/email, kontak utama) dalam dua varian izin; Riwayat pelayanan (tanggal, program, tema, peserta anak/dewasa), terbaru di atas; aksi sekunder "Arsipkan" dengan konfirmasi.

## Layar C — Formulir pelayanan diperluas
Bagian tambahan pada formulir pelayanan yang ada: Mitra (pilih dari direktori atau "Tanpa mitra"), Kontak mitra, Tema, Cerita panggung boneka (pilih banyak dari katalog, chip), Jenis kegiatan, Target peserta anak/dewasa. Bagian "Setelah pelayanan": peserta anak/dewasa aktual (kosong berbeda dari 0), evaluasi, tindak lanjut, tautan dokumentasi. Ukuran tim tampil baca-saja ("6 orang dari penugasan").

## Layar D — Katalog cerita panggung boneka
Daftar sederhana (judul, tema, audiens, durasi, format), tambah dan arsip.

## Layar E — Jenis mitra (dasbor Superadmin)
Daftar jenis mitra (lima bawaan + tambahan), tambah, ganti label, ubah urutan, arsipkan (jenis yang dipakai tidak dapat dihapus). Hanya Superadmin; pengguna lain tidak melihat layar ini.

## Yang dikembalikan
Satu berkas HTML mockup + catatan pilihan desain dan kelemahan per varian. Orkestrator mengaudit lalu menulis spesifikasi UI.

## Varian terpilih
_(belum)_
