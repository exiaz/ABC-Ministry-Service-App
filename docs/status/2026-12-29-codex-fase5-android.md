# Fase 5 di Chrome Android

Codex · development · base b7d0897 · 29 Desember 2026

Status IMPLEMENTED. Produksi NO-GO.

## Ringkasan

Tindak lanjut laporan Claude 28 Desember dan Antigravity 29 Desember. Dua suite browser yang masih terbuka sudah dijalankan. Perubahan terbatas pada UI dan regression test.

## Perubahan

- `msa-access.js` dan `ui/msa-admin.css` mempertahankan pilihan selama simulasi, menampilkan nama izin lengkap sebelum dijalankan, dan menghapus hasil lama saat pilihan berubah. Request hanya memperbarui panel asal. Jika jaringan gagal, pengguna bisa mencoba lagi. Grid modul kini mengikuti ukuran teks.
- `msa-appearance.js` dan `ui/msa-appearance.css` menampilkan seluruh kode warna. Kode yang belum valid mengganti badge kontras dengan pesan kesalahan dan mencegah penyimpanan warna lama.
- `ui/msa-roles.css` memberi ruang untuk nama peran dan cakupannya. Status dan tombol Cabut turun ke baris berikutnya saat ruang sempit.
- Regression test di `tests/msa-phase5-browser.mjs` dan `tests/msa-roles-browser.mjs`.

## Kontrak yang berubah

Tambahan DOM `#acc-sim-output` serta `aria-describedby` dan `aria-invalid` pada input hex. Pilihan dan hasil simulasi berlaku selama panel terbuka. API, izin, hash route, flag default dan data tidak berubah.

## Kebutuhan integrasi

Tidak perlu perubahan `sw.js` atau `server.mjs`. Usulan indeks PROJECT_STATUS.md — 29 Desember, Fase 5 Android, perbaikan simulasi, warna dan kartu peran. Portal dan Akses efektif lulus.

## Verifikasi

- `node --test --test-concurrency=1 tests/msa-access-browser.mjs tests/msa-portal-browser.mjs` lulus 2/2 dengan pilot lokal. Dimulai sebelum perbaikan. `node --test tests/msa-access-browser.mjs` diulang setelah perubahan Akses, lulus 1/1.
- `node --test --test-concurrency=1 tests/msa-roles-browser.mjs tests/msa-phase5-browser.mjs tests/ui-state-markup.test.mjs` lulus 5/5. Termasuk simulasi dengan jaringan gagal dan 403. Sebelum perbaikan, test baru gagal pada pilihan kosong, kode hex terpotong dan lebar isi kartu peran. Satu run awal juga gagal di `reachable('#rol-label')` pada 793 × 120, lalu lulus tanpa mengubah assertion atau timeout tersebut.
- `npm.cmd run check` lulus 379 file. `npm.cmd test` lulus 532/532. `git diff --check` bersih dengan peringatan normalisasi CRLF pada `ui/msa-admin.css`.
- Android Emulator `Luna_API35` read-only, Chrome 124 via ADB dan CDP, Mode Uji lokal dengan Firestore dan Auth emulator, namespace `test-*`, data fiktif. `ABC_MSA_APPEARANCE=1` dan `ABC_MSA_TEMPLATES=1` hanya untuk proses uji. Viewport 360 × 675, menjadi 360 × 396 saat keyboard terbuka. Teks 200% diuji lewat ukuran font root CSS.
- Superadmin mencari staf, membuka detail Peran per akun dan melihat dua peran aktif. Pada 200%, lebar isi kartu pertama berubah dari 51 px menjadi 294 px tanpa tumpang tindih. Koneksi CDP sempat timeout, cek akhir berhasil setelah membuka ulang Chrome di emulator.
- Simulasi laporan organisasi staf menghasilkan 18 → 19 dengan pilihan tetap terisi. Lebar halaman pada 200% berubah dari 372 menjadi 360 px. Editor menolak hex tidak lengkap, menampilkan kedua kode valid secara utuh, menyimpan draf dan menerbitkan tema uji. Kategori barang berhasil dibuat dan muncul kembali setelah membuka ulang Templat. Mode Uji dan AVD ditutup.

## Risiko

Belum diuji di HP fisik, Safari/iOS atau TalkBack. Tidak melakukan perubahan grant, pencabutan atau rollback di Android. Belum ada uji khusus untuk berpindah akun saat respons simulasi tertunda. Integrasi Storage, Sheets dan WhatsApp/email tetap ditunda.

## Serah terima

Codex selesai di branch development, base b7d0897. Scope sesuai daftar perubahan. Perubahan lama di `.claude/launch.json` dan `screenshots/` tetap terpisah. Tidak ada push atau deploy.
