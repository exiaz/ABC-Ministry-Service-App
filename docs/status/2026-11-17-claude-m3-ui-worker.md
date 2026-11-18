# UI 2C — halaman Penugasan, Divisi dan Tag

Agen: Claude (worker write, tanpa shell, tanpa delegasi) · Worktree: `m3-ui`, branch `agent/m3-ui` · Tanggal: 2026-11-17
Status: **DIIMPLEMENTASI, BELUM DIJALANKAN** (tanpa shell; orkestrator menjalankan tes). Produksi: NO-GO (mengikuti batas API 2C).

## Perubahan
- `msa-assignments.html` (baru): kerangka halaman, `<dialog id="asg-dialog">`, toast.
- `msa-assignments.js` (baru): tab berhash `#pelayanan|#program|#mentor|#divisi|#tag`.
  - **Pelayanan (M3A):** pilih pelayanan, PIC, kartu Divisi (dapat dilipat) + "Tanpa divisi", jumlah tim dari `teamSize` API, menu `⋯` per orang (Pindahkan ke divisi lain, Akhiri penugasan), riwayat, status ikon + teks.
  - **Dialog tugaskan (M3B):** cari kandidat (API, debounce 300 ms), Mulai baca-saja, batas akhir + `limitText` dan kartu Dampak dari `/assignments/preview`, alasan wajib, tombol "Tugaskan <nama>". Penerima ditolak pratinjau: pesan server tampil, tombol nonaktif.
  - **Program (M3D):** satu aksi utama di kepala; "Ganti PIC" per kartu sekunder; banner "N penugasan perlu ditugaskan ulang" menggantikan aksi utama (K2).
  - **Mentor (M3C):** baca-saja + "Penggantian Mentor menyusul", tanpa tombol ubah.
  - **Divisi (M3E):** tambah/ubah hanya bila `canManage`; selain itu "Dikelola staf fulltimer".
  - **Tag (M3F):** katalog, Superadmin (`canDefine`) tambah/ubah (palet tetap 5 warna, tingkat pemasangan); pasang/lepas tag (`canAssign`) dengan alasan; akun diri sendiri disaring dari hasil.
  - Keadaan: memuat (kerangka), kosong, galat + "Coba lagi", ditolak (gembok, tanpa data).
- `ui/msa-assignments.css` (baru): dicakup `body.msa-assignments`, token/komponen Pil yang ada.
- `tests/msa-assignments-browser.mjs` (baru).

## Kontrak yang berubah
Tidak ada kontrak/hook lama yang diubah (semua berkas baru). Endpoint yang dipakai: seluruh tabel "Kontrak yang berubah" laporan 2C, kecuali `POST /assignments/mentors` (sengaja tidak dipanggil).

## Kebutuhan integrasi
- **Orkestrator:** daftarkan `/msa-assignments.html`, `/msa-assignments.js`, `/ui/msa-assignments.css` di `admin-server.mjs` (aset statis) dan `sw.js` bila berlaku. Tanpa ini halaman 404.
- Ikon rujukan tab/menu: `navIcons` di `msa-session.js` tidak memuat `/msa-assignments.html` (jatuh ke `info`); tambahkan ikon (mis. `users`) dan masukkan ke grup "Ruang kerja" bila diinginkan (di luar lingkup saya).
- Tes baru perlu didaftarkan pada runner bila ada daftar tes.

## Verifikasi
Tidak ada yang dijalankan (tanpa shell). Tes baru: pilot portal nyata (flag `ABC_MSA_AUTHZ=1` + `ABC_MSA_AUTHZ_M3=1`, namespace `test-*`, data fiktif) untuk sesi dan kerangka; API penugasan ditiru `page.route` (suntikan modul Penugasan ke profil). Cakupan: tugaskan tim dengan pratinjau + isi permintaan, kandidat tidak memenuhi syarat, pindah dan akhiri, banner ulang-tugas (satu aksi utama), Program, Mentor baca-saja, Divisi (diizinkan/ditolak), Tag (tambah, pasang, diri sendiri tidak dapat dipilih, penolakan server), ditolak/galat/kosong, tangkapan 360/390/768/1365 tanpa overflow, target ≥48 px, teks ≥12 px, `#msa-navigation` disembunyikan saat `fullPage`.

## Belum diuji / batas
- Seluruh kode belum dieksekusi; kemungkinan ada perbaikan kecil pada selector tes atau CSS.
- Tidak ada uji terhadap API emulator nyata (mock); integrasi emulator bergantung pada dependensi worktree (lihat laporan 2C).
- Supervisor yang hanya berizin cakupan program memerlukan `programId` pada `/assignments/catalog`; UI memanggil tanpa `programId`, sehingga akun itu melihat keadaan ditolak. Dicatat sebagai tindak lanjut.
- "Ganti PIC" program = tugaskan PIC baru lalu akhiri PIC lama (dua mutasi tidak atomik; bila akhir gagal, toast memberi tahu). Kebijakan PIC program masih menunggu keputusan (laporan 2C).
- Urutan divisi/tag diatur lewat angka urutan, tanpa tombol naik/turun.
- Retry di dalam dialog (pencarian kandidat gagal) belum tersedia; tutup dan buka ulang.

## Serah terima
Baseline: HEAD worktree `agent/m3-ui` (6af207e). Lingkup ditulis: lima berkas di atas. Perubahan lokal awal (`.agents/*`, `.codex/config.toml`) tidak disentuh. Penerima membaca ulang berkas sebelum menyunting.

## Usulan commit
Summary: `feat(ui): halaman Penugasan, Divisi dan Tag (2C)`

Description:
- Tambah halaman Penugasan: PIC, tim, divisi, program, Mentor baca-saja, tag.
- Teks batas, dampak dan alasan penolakan diambil dari server.
- Tambah tes browser dengan API tiruan dan tangkapan empat lebar.
