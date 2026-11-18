# P6 · Dasbor kehadiran dan Volunteer (D3, D4, D11)

**Terblokir** sampai pengguna menyetujui rancangan endpoint agregat (P6a). Tiga langkah berurutan.

## P6a · Rancangan endpoint agregat (Codex 6.1 Sol Medium, read; keluaran berupa dokumen usulan)
Baca dulu: `AGENTS.md`, `MASTER_BRIEF.md`, model absensi di `backend/`, `index.html` + `ui/pil-data.js` view Dasbor (untuk mengetahui angka apa yang diminta desain).

**Tujuan:** pengguna dapat menyetujui atau menolak sebuah kontrak API agregat tanpa membaca kode.

**Selesai bila usulan memuat:** endpoint, parameter, bentuk response; izin dan cakupan (sekolah/kelompok) yang ditegakkan di server; bukti bahwa response hanya memuat hitungan dan nama kelompok, tanpa data privat siswa dan tanpa baris per siswa di luar cakupan pemanggil; perlakuan versi koreksi absensi (hitung versi terbaru, histori tidak disentuh); sel berukuran kecil yang bisa membuka identitas; biaya baca Firestore; rencana tes. Tandai angka di mockup yang TIDAK dapat dipenuhi data sekarang.
**Batas:** tidak menyunting kode.

## P6b · Implementasi endpoint (Codex, write) — hanya setelah P6a disetujui pengguna
Lingkup: `backend/`, server terkait, `firestore.rules` bila perlu, tes. Selesai bila tes otorisasi (peran salah, cakupan salah, tanpa sesi) dan tes isi response lulus. Tinjauan adversarial independen disarankan sebelum integrasi (atas permintaan pengguna).

## P6c · Tampilan dasbor (Claude Sonnet 5.5, effort medium, write) — setelah P6b terintegrasi
Baca dulu: `docs/ui-overhaul/prompts/00-aturan-worker.md`, BRIEF 3.7, kontrak P6a, mockup D3/D4/D11, modul grafik bersama hasil P1.

**Tujuan:** Mentor/Admin membaca kehadiran kelompoknya dari data server, dengan grafik yang selalu disertai angka.

**Selesai bila**
- Cincin untuk proporsi, batang kapsul untuk tren, periode terakhir kuning bertepi tinta; setiap nilai ditulis sebagai angka; grafik punya alternatif teks/tabel untuk pembaca layar.
- Hanya angka dari endpoint P6b yang tampil; bagian mockup tanpa data dihilangkan, bukan diisi contoh. Tidak ada fixture di halaman operasional.
- Keadaan: memuat (bidang abu tanpa shimmer), kosong ("Belum ada absensi pada periode ini"), galat, tanpa izin.
- Layar detail memakai ikon kembali bulat; desktop mengikuti D11.

**Lingkup boleh:** halaman dan modul render dasbor baru, `ui/msa-admin.css`. **Dilarang:** `backend/`, endpoint, impor `ui/pil-data.js`.
**Verifikasi:** `check`, `npm.cmd test`, suite yang ditetapkan P6b, tangkapan 360/390/768/1365, uji data terburuk (0 sesi, 1 sesi, 52 pekan, kelompok 1 siswa).
