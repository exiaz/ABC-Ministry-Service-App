# Fase 3B — API pilot katalog barang

Pada 12 Desember 2026 pengguna menyetujui katalog barang dan matriks izin berikut. Acuan [brief §7](BRIEF.md) dan [grand plan Fase 3](../status/2026-11-14-claude-grand-plan-msa.md).

## Batas dan izin

Satu entri katalog mendefinisikan jenis barang milik satu organisasi. Sumber perolehan adalah pilihan awal untuk penerimaan berikutnya. Misalnya, sebuah proyektor tetap merupakan aset tahan lama baik saat dibeli maupun saat diterima sebagai donasi. Bukti penerimaan, unit fisik, lokasi penyimpanan, saldo dan pergerakan stok masuk paket berikutnya.

| Izin organisasi | Operasi | Peran bawaan |
| --- | --- | --- |
| `inventory:items:read` | Baca katalog | Superadmin platform dan Pengelola organisasi |
| `inventory:items:manage` | Buat, sunting, arsipkan | Superadmin platform dan Pengelola organisasi |

Peran custom dapat menerima kedua izin secara terpisah. Izin lokasi dan penugasan kustodian tidak memberi akses katalog. Server memeriksa izin dan status organisasi dalam transaksi, termasuk saat mengulang permintaan. Pilot lokal membutuhkan namespace `test-*` dan flag `ABC_MSA_AUTHZ`, `ABC_MSA_AUTHZ_M3` serta `ABC_MSA_INVENTORY_ITEMS` bernilai `1`.

## Kontrak

Path dasar `/api/stage9a/organizations/:org/inventory-items`. Bila diberikan, header `X-MSA-Organization` harus cocok dengan organisasi pada URL.

- GET mengembalikan `{items,nextCursor}` menurut ID dokumen, termasuk arsip. Gunakan `limit` 1–100 (default 50) dan `cursor` dari halaman sebelumnya. Nilai null pada `nextCursor` menandai halaman terakhir.
- POST pada koleksi membuat barang aktif dengan `expectedRevision: 0`. POST pada `/:id` menyimpan data lengkap dengan revisi terakhir. Sertakan `requestId`, `confirmed` dan `reason`. Hasil berupa `{updated,id,revision,status}`. Perubahan, audit sebelum/sesudah dan receipt ditulis atomik.

| Field | Aturan pilot |
| --- | --- |
| `name`, `category` | Wajib, masing-masing maksimal 120 karakter |
| `description` | Maksimal 1.000 karakter, menjadi kosong bila dihilangkan |
| `type` | `durable` atau `consumable` |
| `unit` | Satuan wajib, maksimal 40 karakter |
| `tracking` | `individual` atau `quantity`. Barang habis pakai hanya mendukung `quantity` |
| `acquisitionSource` | `purchased`, `donated`, `transferred` atau `other` |
| `status` | `active` atau `archived` |

ID, jenis, satuan dan cara pencatatan tetap setelah pembuatan. Arsip bersifat final pada pilot. Kriteria penerimaan mencakup isolasi organisasi, penolakan perubahan stok, pembatasan izin, pagination lebih dari 200 barang, replay dan konflik revisi bersamaan.
