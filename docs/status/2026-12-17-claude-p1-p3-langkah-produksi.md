# P1 dan P3: langkah produksi dan daftar cek uji manual

Agen: Claude (Opus) · Branch: development · Tanggal: 2026-12-17
Status: DOKUMEN · Tidak ada yang diterapkan ke produksi.

Keputusan pengguna 17 Des: P1 ditulis sebagai langkah yang Anda jalankan sendiri saat siap produksi; P3 berupa daftar cek singkat.

## P1 — TTL koordinat absensi kantor dan index Firestore (K42/K43)

Semua perintah di bawah menyentuh **proyek produksi**. Jalankan hanya setelah merge ke `main` dan keputusan go-live. Agen tidak menjalankannya.

### Yang sudah ada di repo
- `firestore.indexes.json` berisi `fieldOverrides` TTL untuk `officeAttendanceRaw.expiresAt` (koordinat mentah absensi kantor dihapus otomatis setelah waktu di `expiresAt`). `expiresAt` disimpan sebagai Timestamp, syarat TTL Firestore.
- `firebase.json` menunjuk `firestore.rules` dan `firestore.indexes.json`.
- Daftar `indexes` (composite) berisi tiga index (diperbarui 27 Desember 2026): `msaServiceEvents` untuk Beranda dan kalender (equality + range `startDate`, dengan dan tanpa `programId`), `serviceSessions` untuk `schoolId` + `date`. Query lain memakai equality saja, equality + urutan ID dokumen, atau range pada satu field, yang biasanya dilayani index satu field. Emulator tidak memeriksa index, jadi kepastiannya baru terlihat di proyek sungguhan.

### Langkah
1. Pastikan Firebase CLI masuk dengan akun yang berhak atas proyek produksi, lalu pilih proyeknya:

   ```powershell
   npx firebase-tools login
   ```

   ```powershell
   npx firebase-tools use <id-proyek-produksi>
   ```

2. Terapkan index dan TTL saja, tanpa rules dan tanpa hosting:

   ```powershell
   npx firebase-tools deploy --only firestore:indexes
   ```

3. Cek TTL di Google Cloud Console → Firestore → TTL. Status kebijakan `officeAttendanceRaw.expiresAt` harus **Serving**. Pembuatan pertama bisa memakan waktu beberapa menit.
4. Uji halaman dengan akun uji di proyek itu: Inventaris (daftar sublokasi), Absensi kantor (tinjau per staf dan per status), Laporan (bulan berjalan). Bila sebuah query butuh composite index, server menjawab `FAILED_PRECONDITION` dengan tautan "create index". Buka tautan itu, atau salin definisinya ke `indexes` di `firestore.indexes.json` lalu ulangi langkah 2. Kandidat yang paling mungkin: `officeAttendance` (`uid` + `status`), `inventoryLocations` (`parentId` + `status`).
5. Rules produksi (`firestore:rules`) adalah keputusan terpisah dan tidak termasuk langkah ini.

### Catatan
- Fitur MSA baru masih di balik flag dan gerbang namespace `test-`. Selama flag mati di produksi, index tambahan tidak berpengaruh pada pengguna.
- TTL menghapus dokumen dalam jangka waktu yang ditentukan Firestore, biasanya dalam 24 jam setelah `expiresAt`, bukan tepat pada detiknya.

## P3 — daftar cek uji manual di perangkat

Pakai data fiktif saja. Jalankan `Demo Inventaris.cmd` untuk inventaris; untuk halaman lain jalankan `Start MSA.cmd` dengan flag uji.

### Inventaris (demo)
- [ ] Ponsel 360 px: tidak ada geser horizontal di Stok, Barang, Lokasi, Transfer, Opname, Pinjam.
- [ ] Catat barang masuk dengan sumber Donasi dan pilih kategori donor (flag `ABC_MSA_INVENTORY_DONORS=1`); kategori tampil di riwayat.
- [ ] Unit aset: cetak label, lalu **pindai QR dengan kamera ponsel**. Hasilnya harus tepat tag unit (misalnya `PRJ-001`), tanpa URL.
- [ ] Label tercetak di kertas A4 dan stiker: QR tidak terpotong, teks tag terbaca.
- [ ] Kustodian satu gudang: header menyebut gudang yang dijaga.

### Absensi kantor (GPS nyata)
- [ ] Check-in di dalam radius titik kantor → status hadir.
- [ ] Check-in di luar radius atau akurasi GPS buruk → status perlu ditinjau, dengan pesan yang jelas.
- [ ] Izin lokasi ditolak di browser → pesan bantuan muncul, tidak macet.
- [ ] Reviewer melihat koordinat hanya sampai kedaluwarsa.

### Laporan
- [ ] Unduh XLSX lalu buka di Excel dan Google Sheets: angka bisa dijumlah (sel angka, bukan teks), judul bagian terbaca.
- [ ] Akun Pemimpin: menu Laporan ada; tidak ada nama vendor, barang, gudang atau orang.
- [ ] Tampilan Gabungan (akun dengan dua organisasi): kas tiap organisasi terpisah.
- [ ] Cetak laporan: formulir dan navigasi tidak ikut tercetak.

### Lain-lain
- [ ] Rundown: ubah sesuatu lalu tekan muat ulang → lembar "Buang perubahan dan muat ulang?" muncul (belum ada tes otomatis).
- [ ] Portal: salah kata sandi → fokus kembali ke kolom kata sandi dan pembaca layar membacakan pesannya.
- [ ] Safari iOS dan pembaca layar (VoiceOver/TalkBack) untuk Beranda, Pelayanan, Inventaris.

Catat temuan sebagai daftar singkat (halaman, perangkat, apa yang terjadi). Saya ubah menjadi perbaikan.
