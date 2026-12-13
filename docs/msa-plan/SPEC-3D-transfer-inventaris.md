# Fase 3D — Transfer barang antar lokasi

Pada 12 Desember 2026 pengguna menyetujui transfer internal satu organisasi untuk barang dengan `tracking: quantity`, pemeriksa penerimaan yang berbeda dari pengirim, penerimaan sebagian dan pelaporan selisih. Acuan [brief §7 dan skenario 6](BRIEF.md) dan [buku besar 3C](SPEC-3C-buku-besar-stok.md).

## Izin dan batas

Superadmin platform dan Pengelola organisasi memiliki seluruh izin di bawah secara bawaan. Server memeriksa organisasi aktif serta izin saat memproses dan mengulang permintaan. Identitas pelaku berasal dari sesi.

| Operasi | Izin organisasi yang diperlukan |
| --- | --- |
| Baca daftar atau riwayat | `inventory:stock:read` dan `inventory:transfers:read` |
| Minta transfer atau laporkan selisih | Izin baca di atas dan `inventory:transfers:manage` |
| Kirim atau terima | Seluruh izin di atas dan `inventory:stock:record` |

Pengirim tidak dapat menerima atau melaporkan selisih atas kirimannya sendiri, termasuk bila ia Superadmin. Pemeriksa yang masuk dicatat pada setiap penerimaan. API berjalan lokal pada namespace `test-*` dengan `ABC_MSA_AUTHZ`, `ABC_MSA_AUTHZ_M3`, `ABC_MSA_INVENTORY_STOCK` dan `ABC_MSA_INVENTORY_TRANSFERS` bernilai `1`.

## Kontrak HTTP

Path dasar `/api/stage9a/organizations/:org/inventory-transfers`. GET mengembalikan `{transfers,nextCursor}` menurut ID. GET dengan `transferId` mengembalikan `{transfer,history,nextCursor}` dengan revisi terbaru dahulu. Kedua bentuk menerima `limit` 1–100 (default 50) dan `cursor` dari halaman sebelumnya.

Setiap POST memerlukan `requestId`, `expectedRevision`, `reason` dan `confirmed: true`. Gunakan revisi transfer terakhir untuk tindakan berikutnya. Hasil memuat `id`, `revision`, `status`, `received` dan `inTransit`. Jumlah harus bilangan bulat positif dalam batas aman JavaScript.

| POST | Field tambahan | Perubahan |
| --- | --- | --- |
| Path dasar | `itemId`, `sourceId`, `destinationId`, `quantity`, revisi awal 0 | Status `requested`. Permintaan belum memesan stok. |
| `/:id` | `action: dispatch` | Periksa saldo saat pengiriman. Kurangi seluruh jumlah dari asal satu kali dan ubah status menjadi `in_transit`. |
| `/:id` | `action: receive`, `quantity` | Tambah stok tujuan sesuai jumlah diterima. Status menjadi `received` setelah seluruh jumlah diterima. |
| `/:id` | `action: report`, `quantity` dan uraian selisih pada `reason` | Catat laporan pada riwayat. Sisa tetap dalam perjalanan. |

Selisih dan penerimaan dibatasi sisa dalam perjalanan. Sebagai contoh, pengiriman 10 kabel diikuti penerimaan 4 membuat stok tujuan bertambah 4 dan menyisakan 6 dalam perjalanan. Laporan 2 kabel belum ditemukan mempertahankan sisa 6 sampai ada penerimaan berikutnya. Penyelesaian kehilangan melalui penyesuaian stok berada di luar paket ini.

## Integritas

Barang dan dua lokasi berbeda harus aktif di organisasi yang sama. Setiap pengiriman dan penerimaan menulis pergerakan 3C yang memuat `transferId`, status transfer, riwayat dan receipt dalam satu transaksi. Setiap revisi mencatat pelaku, waktu, alasan dan jalur kedua lokasi. Selama perjalanan, penanda per transfer melindungi barang serta kedua lokasi dari pengarsipan, termasuk saat flag transfer mati. Penerimaan lengkap melepas hanya penanda transfer tersebut. Pemeriksaan saldo positif 3C tetap berlaku.

Paket ini meliputi satu pengiriman penuh per permintaan dengan satu atau beberapa penerimaan. Aset per unit, pengiriman lintas organisasi, pembatalan dan koreksi kehilangan memerlukan keputusan terpisah.
