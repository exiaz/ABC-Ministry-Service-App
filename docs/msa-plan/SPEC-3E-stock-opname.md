# Fase 3E — Stock opname: hitung fisik, varians, persetujuan dan penyesuaian

Ditetapkan orkestrator Claude pada 14 Desember 2026 atas delegasi keputusan dari pengguna (lihat [log keputusan Fase 3](../status/2026-12-14-claude-keputusan-fase3.md), K2–K5). Acuan [brief §7 Stocktaking](BRIEF.md) ("never silently overwrite inventory differences"), [buku besar 3C](SPEC-3C-buku-besar-stok.md) dan [transfer 3D](SPEC-3D-transfer-inventaris.md).

## Ruang lingkup

Satu sesi opname mencakup **satu lokasi** dan paling banyak **50 baris barang** (`tracking: quantity`). Penghitung mencatat jumlah fisik per barang. Server menyimpan saldo buku besar dan revisinya pada saat penghitungan, lalu menghitung varians. Setelah sesi diajukan, pemeriksa lain menyetujui atau menolak. Persetujuan menulis satu pergerakan penyesuaian 3C per baris bervarians, dalam satu transaksi. Penolakan tidak mengubah stok.

Di luar paket ini: opname per batch (3F), aset per unit, opname lintas lokasi dalam satu sesi, penutupan kehilangan barang dalam perjalanan 3D.

## Izin

| Operasi | Izin organisasi |
| --- | --- |
| Baca daftar dan detail opname | `inventory:stock:read` dan `inventory:counts:read` |
| Buka sesi, catat baris, ajukan, batalkan | Izin baca di atas dan `inventory:counts:record` |
| Setujui atau tolak | Izin baca di atas, `inventory:counts:approve` dan `inventory:stock:record` |

Superadmin platform dan Pengelola organisasi memiliki semua izin di atas secara bawaan. Pemeriksa persetujuan tidak boleh termasuk penghitung baris mana pun dalam sesi itu (pemisahan tugas), termasuk Superadmin. Identitas pelaku berasal dari sesi. Pilot berjalan lokal pada namespace `test-*` dengan `ABC_MSA_AUTHZ`, `ABC_MSA_AUTHZ_M3`, `ABC_MSA_INVENTORY_STOCK` dan `ABC_MSA_INVENTORY_COUNTS` bernilai `1`.

## Kontrak HTTP

Path dasar `/api/stage9a/organizations/:org/inventory-counts`.

- GET tanpa `countId` mengembalikan `{counts,nextCursor}` menurut ID. GET dengan `countId` mengembalikan `{count,history,nextCursor}` dengan revisi terbaru dahulu. `limit` 1–100 (default 50) dan `cursor`.
- Setiap POST memerlukan `requestId`, `expectedRevision`, `reason` dan `confirmed: true`. Hasil `{id,revision,status,lines,variance}`; `variance` adalah jumlah baris dengan varians ≠ 0.

| POST | Field tambahan | Status | Perubahan |
| --- | --- | --- | --- |
| Path dasar | `locationId`, revisi awal 0 | → `open` | Lokasi dan semua induknya harus aktif. |
| `/:id` | `action: record`, `itemId`, `counted` (bilangan bulat ≥ 0) | `open` | Simpan/ganti baris: `counted`, `expected` (saldo 3C saat ini), `ledgerRevision`, `variance = counted − expected`, `counterUid`, `at`. Mengganti baris tetap tercatat di riwayat. |
| `/:id` | `action: submit` | `open` → `submitted` | Minimal satu baris. |
| `/:id` | `action: approve` | `submitted` → `approved` | Untuk tiap baris bervarians: revisi buku besar saat ini harus sama dengan `ledgerRevision` baris; bila berbeda → 409 dan tidak ada yang ditulis (hitung ulang diperlukan). Tulis pergerakan `in` (varians positif) atau `out` (negatif) sebesar |varians| dengan `countId`, `acquisitionSource: null`. |
| `/:id` | `action: reject` | `submitted` → `rejected` | Tanpa perubahan stok. |
| `/:id` | `action: cancel` | `open` → `cancelled` | Tanpa perubahan stok. |

Revisi kedaluwarsa, transisi tidak sah, penggunaan ulang `requestId` dengan isi berbeda → 409. Pengulangan identik mengembalikan hasil pertama. Pelaku yang tidak boleh menyetujui → 403.

## Integritas

- Semua tulisan satu tindakan (sesi, riwayat, pergerakan, penanda, receipt) terjadi dalam satu transaksi; semua read sebelum write.
- Riwayat per revisi mencatat tindakan, pelaku, waktu, alasan dan isi baris yang berubah. Opname tidak pernah menimpa atau menghapus pergerakan; penyesuaian adalah pergerakan baru yang dapat ditelusuri ke `countId`.
- Selama sesi `open` atau `submitted`, penanda `count-<id>` di `inventoryStockPresence` (field `locationId`, `countId`) melindungi lokasi dari pengarsipan. Status akhir melepas penanda itu saja.
- Persetujuan menolak bila stok bergerak setelah penghitungan, sehingga selisih tidak pernah ditimpa diam-diam.

## Kriteria penerimaan

Isolasi organisasi; izin baca/catat/setujui; varians positif, negatif dan nol; persetujuan menulis pergerakan dengan `countId` dan saldo akhir sama dengan jumlah fisik; penghitung ditolak saat menyetujui; persetujuan ditolak setelah stok bergerak; penolakan dan pembatalan tanpa perubahan stok; pengarsipan lokasi ditolak selama sesi aktif; replay identik; dua persetujuan bersaing menghasilkan 200 dan 409; batas 50 baris.
