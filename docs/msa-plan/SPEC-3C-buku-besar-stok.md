# Fase 3C — Buku besar stok per barang dan lokasi

Pengguna menyetujui API pilot, cakupan barang dengan pencatatan berdasarkan jumlah, dan matriks izin pada 12 Desember 2026. Acuan [brief §7](BRIEF.md), [grand plan Fase 3](../status/2026-11-14-claude-grand-plan-msa.md) dan [katalog 3B](SPEC-3B-katalog-barang.md).

## Izin dan batas pilot

| Operasi | Izin organisasi | Peran bawaan |
| --- | --- | --- |
| Baca saldo dan riwayat | `inventory:stock:read` | Superadmin platform dan Pengelola |
| Catat masuk atau keluar | `inventory:stock:record` dan `inventory:stock:read` | Superadmin platform dan Pengelola |

Pencatatan memerlukan izin baca karena hasil dan receipt menyertakan saldo. Server memeriksa ulang izin di dalam transaksi, termasuk saat menerima permintaan ulang. Izin katalog dan lokasi saja tidak memberikan izin stok.

Pilot berjalan lokal dalam namespace `test-*` dengan flag `ABC_MSA_AUTHZ`, `ABC_MSA_AUTHZ_M3` dan `ABC_MSA_INVENTORY_STOCK` bernilai `1`. Pembuatan master barang dan lokasi mengikuti flag masing-masing. Pengarsipan barang atau lokasi tetap memeriksa ketersediaan stok saat flag stok mati.

## Kontrak HTTP

Endpoint `/api/stage9a/organizations/:org/inventory-stock` mengikuti autentikasi portal dan pemeriksaan organisasi seperti katalog. Pasangan `itemId` dan `locationId` menentukan satu buku besar di organisasi tersebut.

- GET memerlukan kedua ID di query. Parameter opsional `limit` bernilai 1–100 dengan default 50. Gunakan `nextCursor` sebagai `cursor` halaman berikutnya hingga nilainya null. Hasil `{balance,revision,movements,nextCursor}` memuat saldo terkini dan riwayat dari revisi terbaru ke terlama. Pasangan valid tanpa transaksi memiliki saldo dan revisi nol.
- POST membutuhkan kedua ID, `direction` (`in` atau `out`), `quantity` berupa bilangan bulat positif dalam batas aman JavaScript, `requestId`, `expectedRevision` pasangan, `reason` dan `confirmed: true`. Setiap penerimaan memerlukan `acquisitionSource` aktual (`purchased`, `donated`, `transferred` atau `other`). Pengeluaran menolak field itu.
- Hasil POST berupa `{updated,id,revision,balance}`. ID pergerakan unik dalam pasangan. Revisi yang kedaluwarsa, saldo kurang dan penggunaan ulang ID permintaan dengan isi berbeda menghasilkan 409. Pengulangan identik mengembalikan hasil pertama.

## Integritas

Setiap entri baru menyimpan saldo berjalan dari saldo sebelumnya ditambah penerimaan atau dikurangi pengeluaran. Klien tidak dapat mengatur saldo, menyunting atau menghapus pergerakan. Transaksi menyimpan nama dan satuan barang serta jalur lokasi saat pencatatan. Perubahan nama dan pengarsipan master mempertahankan riwayat.

Barang harus aktif dan memakai `tracking: quantity`. Lokasi serta semua induknya harus aktif dan berurutan. Setiap pasangan bersaldo positif memiliki satu penanda di `inventoryStockPresence`. Transaksi yang menghabiskan saldo menghapus penanda pasangan itu saja. Pengarsipan memeriksa penanda berdasarkan barang atau lokasi. Aturan 3A juga menolak pengarsipan induk yang memiliki anak aktif.

Kriteria penerimaan mencakup isolasi organisasi, izin baca dan catat, saldo nol, penolakan saldo negatif, replay, konflik bersamaan, pengarsipan dan pagination riwayat. Penyesuaian hasil opname, transfer antar lokasi, FEFO, peminjaman, dan pelacakan per unit memerlukan paket tersendiri.
