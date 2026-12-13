# Fase 3I — Halaman Inventaris (3I-a lokasi/barang/stok FEFO, 3I-b transfer/opname/pinjam)

Claude Opus (orkestrator, implementasi sendiri) · development · baseline `fe8a16a` · 14 Desember 2026. Produksi NO-GO.

## Kontrak yang berubah

- Halaman baru `/msa-inventory.html` (`msa-inventory.js`, `ui/msa-inventory.css`) dengan tab `#stok`, `#barang`, `#lokasi`. Dilayani `admin-server.mjs`.
- Portal: modul "Inventaris" muncul bila flag M3 dan `ABC_MSA_INVENTORY_LOCATIONS` aktif dan pengguna punya salah satu izin baca inventaris (`backend/msa-access.mjs`). Navigasi: grup "Ruang kerja", ikon `map-pin` (`msa-session.js`).
- Tidak ada perubahan API.

## Isi halaman

- **Stok:** pilih lokasi + barang → saldo, batch urut kedaluwarsa dengan badge teks+ikon ("Pakai dulu (FEFO)", "Segera kedaluwarsa", "Kedaluwarsa"), riwayat pergerakan (jenis: masuk/keluar/transfer/opname/pinjam, sumber, tujuan, batch, pengecualian FEFO) dengan "Muat riwayat lebih lama". Catat masuk (batch + tanggal kedaluwarsa untuk barang ber-batch) dan catat keluar (pilihan batch dengan rekomendasi terpilih, tujuan dibagikan/dimusnahkan, kotak pengecualian FEFO muncul dan wajib bila batch lain dipilih).
- **Barang:** daftar katalog, tambah barang (pelacakan kedaluwarsa hanya aktif untuk habis pakai), arsipkan, "Lihat stok".
- **Lokasi:** daftar berjenjang (indentasi per tingkat + jalur teks), tambah gedung/anak, arsipkan.
- Semua tindakan memakai lembar dialog dengan alasan wajib dan `requestId` tetap selama lembar terbuka.

## Kebutuhan integrasi

Runner `node tests/stage3.mjs --inventory-ui` (API inventaris + Chrome). Usulan indeks: "14 Desember 2026 — Fase 3I-a halaman Inventaris (lokasi, barang, stok FEFO)."

## Verifikasi

**IMPLEMENTED dan TESTED.** `node tests/stage3.mjs --inventory-ui`: sintaks/import PASS, unit 442/442, HTTP 15/15, Chrome 1/1: navigasi lewat menu Modul, batch FEFO dan peringatan tampil, keluar dari batch lain dengan pengecualian tercatat di server, tambah lantai, tambah barang tahan lama (kotak FEFO nonaktif), tanpa overflow horizontal di 360 dan 768 px, akun tanpa izin melihat status ditolak dan tanpa tautan navigasi, tanpa error halaman.

Perbaikan selama uji: batch yang disarankan dan sekaligus segera kedaluwarsa kini menampilkan kedua badge (sebelumnya hanya satu).

Belum diuji: perangkat fisik, Safari/iOS, pembaca layar, kontras terukur, daftar >100 lokasi per tingkat dalam satu pemuatan.


## Tambahan 3I-b (baseline `f5da6e0`)

- Tab baru `#transfer`, `#opname`, `#pinjam` (urutan tab: Stok, Transfer, Opname, Pinjam, Barang, Lokasi). Setiap kartu menampilkan status sebagai badge ikon+teks dan hanya tombol yang sesuai status: transfer (Kirim, Terima, Laporkan selisih), opname (Catat hitungan dengan varians "lebih/kurang/sesuai", Ajukan, Batalkan, Setujui, Tolak), pinjam (Setujui, Tolak, Batalkan, Keluarkan, Terima kembali dengan jumlah baik/rusak/hilang).
- Teks lembar menjelaskan pemisahan tugas (penerima ≠ pengirim, penyetuju ≠ penghitung, pemeriksa ≠ peminjam); server tetap yang menegakkan.
- Halaman merespons `hashchange` (back/forward berpindah tab tanpa memuat ulang). Data tab dimuat ulang setiap kali tab dibuka.
- Bagian yang ditolak (403) atau belum aktif (503) menampilkan pesan di panel tanpa menutup halaman.

**Verifikasi 3I-b:** `node tests/stage3.mjs --inventory-ui` → unit 442/442, HTTP 15/15, **Chrome 2/2**. Alur dua akun: transfer 4 kabel (gudang 10 → 6, kastil 0 → 4), opname hitung 5 vs buku 6 → disetujui akun lain → saldo 5, pinjam 2 → keluar (saldo 3) → kembali 1 baik + 1 hilang → Selesai (saldo 4); tanpa overflow di 360/768 px dan tanpa error halaman. Perbaikan selama uji: penanganan `hashchange`.

**Summary (3I-b)** `feat(inventory): add transfer, stock count and loan tabs to the inventory page`

## Serah terima

Keterbatasan: belum ada ringkasan semua saldo per lokasi (API stok per pasangan barang+lokasi); sunting barang/lokasi (selain arsip) belum tersedia di UI.

**Summary** `feat(inventory): add inventory page for locations, items and FEFO stock`

**Description**

- Add msa-inventory page with stock, item and location tabs behind the portal module.
- Show batches in FEFO order with recommendation and expiry warnings as text and icon.
- Record stock in and out, including audited FEFO exceptions; verify in Chrome at 360/768 px.
