# Fase 3J-1 — Registri aset per unit

Ditetapkan orkestrator Claude pada 16 Desember 2026 dalam sesi kerja mandiri. Paket ini membuka K15 untuk aset per unit. Acuan: [brief §8 "Asset Records"](BRIEF.md), [SPEC-3B katalog](SPEC-3B-katalog-barang.md). Flag baru: `ABC_MSA_INVENTORY_UNITS` (mati secara default; mati → 503). Tidak ada data pribadi: unit hanya menyimpan `uid` pelaku di riwayat, seperti modul inventaris lain.

## Keputusan (K60–K64)

| ID | Keputusan | Alasan |
| --- | --- | --- |
| K60 | Unit hanya untuk barang katalog `type: durable`, `tracking: individual`, status aktif. Buku besar jumlah (3C) tetap menolak barang `individual` (409); registri unit adalah sumber kebenaran untuk barang itu. | Katalog 3B sudah membedakan `individual` dari `quantity`. Dua sumber kebenaran untuk barang yang sama akan saling bertentangan. |
| K61 | Setiap unit punya `tag` unik per organisasi (1–40 karakter, huruf/angka/`-`/`_`/`.`; tanpa membedakan huruf besar-kecil), serial opsional (≤ 80 karakter), lokasi sekarang, `condition` (`good`, `damaged`, `maintenance`), dan `status` (`active`, `retired`). Keunikan tag dijaga dokumen `inventoryUnitTags` yang dibuat dalam transaksi yang sama. Tag tetap terpakai setelah unit dipensiunkan. | Tag adalah nilai yang ditulis atau dicetak sebagai QR/barcode; tag tidak boleh berpindah ke unit lain agar riwayat tidak tertukar. |
| K62 | Tindakan: `register` (POST tanpa id), `move` (lokasi tujuan aktif), `condition`, `retire` (terminal). Semua wajib `reason`, `requestId`, `expectedRevision`, `confirmed`. Setiap revisi menulis riwayat (`history/<revision>`) yang tidak diubah lagi. | Pola yang sama dengan transfer/opname: idempoten, kontrol revisi, jejak audit. |
| K63 | Izin memakai izin stok yang sudah ada: baca `inventory:stock:read`, ubah `inventory:stock:record`, dengan sumber lokasi sehingga kustodian lokasi (K19) ikut. `move` butuh izin di lokasi asal dan tujuan. Katalog izin authz tidak berubah. | Perubahan authorization hanya bila diminta; izin stok sudah berarti "mencatat barang di lokasi ini". |
| K64 | Unit aktif menulis marker `inventoryStockPresence/unit-<id>` (`itemId`, `locationId`, `unitId`), sehingga barang dan lokasinya tidak bisa diarsipkan. `retire` menghapus marker. Peminjaman per unit, transfer dengan status dalam perjalanan, foto (menunggu keputusan Storage, P2) dan cetak QR ditunda ke 3J-2. | Menjaga aturan arsip yang sudah ada tanpa mengubah modul barang/lokasi. |

## Kontrak

- `POST …/inventory-units`: `{itemId, locationId, tag, serial?, condition, expectedRevision: 0, requestId, confirmed, reason}` → `{id, revision, status, condition, locationId}`.
- `POST …/inventory-units/:id`: `{action: 'move', locationId}` | `{action: 'condition', condition}` | `{action: 'retire'}`, ditambah meta yang sama dan `expectedRevision`.
- `GET …/inventory-units?itemId=` atau `?locationId=` (daftar, `cursor`, `limit` ≤ 100); `?unitId=` (unit dan riwayatnya).

## Kriteria penerimaan
- Register dua unit dengan tag berbeda; tag sama (beda huruf besar-kecil) → 409; barang `quantity` → 409.
- Pindah unit ke lokasi lain: lokasi berubah, riwayat mencatat asal/tujuan; revisi lama → 409; kirim ulang `requestId` sama → hasil sama.
- Lokasi dengan unit aktif tidak bisa diarsipkan; setelah unit dipensiunkan bisa.
- Kustodian lokasi A bisa mendaftarkan unit di A tetapi tidak bisa memindahkan ke lokasi B di luar penugasannya.
- Flag mati → 503.

## 3J-2 — Peminjaman per unit (16 Desember 2026)

| ID | Keputusan | Alasan |
| --- | --- | --- |
| K65 | Peminjaman barang `individual` memuat `unitIds` (1–20 unit berbeda); `quantity` wajib sama dengan jumlah unit. Pengajuan menyimpan salinan tag (`unitTags`). Butuh flag `ABC_MSA_INVENTORY_UNITS` dan `ABC_MSA_INVENTORY_LOANS`. | Peminjam memilih unit yang nyata; tag tetap terbaca di kartu walau unit berubah. |
| K66 | Pinjam per unit tidak menulis pergerakan buku besar jumlah. Keluarkan menandai setiap unit dengan `loanId` (unit harus aktif, di lokasi pinjaman, bebas, kondisi baik). Unit yang dipinjam tidak bisa dipindah, diubah kondisinya, atau dipensiunkan. | Registri unit adalah sumber kebenaran barang `individual` (K60). |
| K67 | Pengembalian per unit wajib `unitResults` `{unitId: good|damaged|lost}` yang cocok dengan jumlah `good/damaged/lost`. `good`/`damaged` → unit kembali aktif dengan kondisi itu; `lost` → status unit `lost` dan marker lokasinya dihapus. Pengembalian boleh bertahap; hasil disimpan di pinjaman (`unitResults`). | Brief meminta Return → Inspection → Available/Maintenance per barang; kondisi rusak kini tercatat per unit. |
| K68 | Riwayat unit mencatat `loan-checkout` dan `loan-return` (dengan `loanId`, hasil dan kondisi sebelumnya). "Terakhir dipakai oleh" tetap diturunkan dari peminjaman 3G. | Jejak audit per unit tanpa duplikasi data peminjam. |

Kontrak: `POST inventory-loans` field opsional `unitIds`; `POST inventory-loans/:id` (`return`) field opsional `unitResults`; dokumen pinjaman: `unitIds`, `unitTags`, `unitResults`; status unit baru `lost`; field unit `loanId`.

## 3J-3 — Transfer unit dalam perjalanan (16 Desember 2026)

| ID | Keputusan | Alasan |
| --- | --- | --- |
| K71 | Aksi unit baru `dispatch` (dengan `locationId` tujuan) dan `receive`. `dispatch` butuh izin catat stok di asal dan tujuan; `receive` butuh izin catat stok di tujuan. Selama perjalanan unit tetap tercatat di lokasi asal dengan field `transit {locationId, locationPath, senderUid, at}`. | Sama dengan pola transfer jumlah 3E: barang belum pindah sampai diterima. |
| K72 | Penerima harus akun lain selain pengirim (403). Unit dalam perjalanan tidak bisa dipindah, diubah kondisinya, dipensiunkan, dikirim lagi, atau dikeluarkan untuk pinjaman. Unit yang sedang dipinjam tidak bisa dikirim. | Pemisahan tugas, dan satu unit hanya punya satu status aktif. |
| K73 | Selama perjalanan, marker `unit-<id>-in` melindungi lokasi tujuan dari pengarsipan; lokasi asal tetap terlindungi oleh marker unit biasa. `GET inventory-units?toLocationId=` menampilkan unit yang menuju sebuah lokasi. | Lokasi yang menunggu barang tidak boleh hilang dari daftar. |
| K74 | `move` (3J-1) tetap ada untuk pemindahan langsung oleh satu orang; `dispatch`/`receive` untuk serah terima antarpetugas. | Tidak memaksa dua langkah untuk pemindahan di dalam satu gedung. |

Kontrak: aksi `dispatch`/`receive` di `POST inventory-units/:id`; filter `toLocationId`; field unit `transit`. UI: `[data-act=unit-send]`, `[data-act=unit-receive]`, `#inv-h-unit-in`, `#un-dest`.
