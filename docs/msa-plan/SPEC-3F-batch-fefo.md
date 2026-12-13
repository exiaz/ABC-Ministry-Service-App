# Fase 3F — Batch, kedaluwarsa dan FEFO

Ditetapkan orkestrator Claude pada 14 Desember 2026 atas delegasi keputusan dari pengguna ([log keputusan](../status/2026-12-14-claude-keputusan-fase3.md) K10–K14). Acuan [brief §8 Donations & Expiry-Based Inventory dan skenario 7](BRIEF.md), [buku besar 3C](SPEC-3C-buku-besar-stok.md).

## Model

- Katalog 3B mendapat field opsional `expiryTracked` (boolean, default `false`). Hanya barang `consumable` yang boleh `true`; nilainya tetap setelah pembuatan. Baris lama tanpa field dianggap `false`.
- Batch diidentifikasi oleh barang + kode lot + tanggal kedaluwarsa (`batchId` deterministik). Penerimaan lot yang sama menambah batch yang sama.
- Buku besar 3C tetap menjadi sumber kebenaran. Setiap pergerakan barang ber-batch memuat `batchId`, `batchCode`, `expiresOn`, dan untuk pengeluaran `purpose`. Saldo per batch per lokasi (`inventoryBatchBalances`) adalah proyeksi yang ditulis dalam transaksi yang sama dengan pergerakannya. Jumlah saldo batch selalu sama dengan saldo pasangan.

## Kontrak (perluasan `/inventory-stock`)

| Arah | Barang `expiryTracked: true` | Barang lain |
| --- | --- | --- |
| `in` | Wajib `batch: {code (1–60 karakter), expiresOn (YYYY-MM-DD)}` | Field batch ditolak (400) |
| `out` | Wajib `batchId` dan `purpose` (`distribute` atau `dispose`); opsional `fefoException: true` | Field batch ditolak (400) |

Aturan pengeluaran (tanggal "hari ini" menurut Asia/Jakarta):

- `distribute` dari batch kedaluwarsa → 409 ("catat sebagai pemusnahan").
- `distribute` dari batch yang bukan kedaluwarsa paling awal di antara batch layak → 409, kecuali `fefoException: true`. Pengecualian dicatat pada pergerakan (`fefoException`, `recommendedBatchId`) bersama alasan wajib. Batch dengan tanggal kedaluwarsa sama dianggap setara.
- `dispose` boleh dari batch mana pun (kedaluwarsa atau rusak).
- Saldo batch kurang → 409; batch tidak ada atau habis di lokasi → 404.

GET stok untuk barang ber-batch menambahkan `batches`: `{batchId, code, expiresOn, balance, daysLeft, expired, expiringSoon (≤ 30 hari), recommended}` diurutkan FEFO; tepat satu batch layak bertanda `recommended`.

## Batas pilot

Transfer 3D dan opname 3E menolak barang ber-batch (409) sampai paket lanjutan menambahkan pemilihan batch. Laporan donasi dan pemakaian bulanan, data donor, serta penautan distribusi ke pelayanan menunggu UI dan paket laporan. FEFO tidak berlaku untuk barang tahan lama (ditolak di katalog). Flag yang dipakai sama dengan 3C; tidak ada flag baru.

## Kriteria penerimaan (skenario 7)

Tiga batch dengan kedaluwarsa berbeda: sistem merekomendasikan batch layak paling awal; distribusi dari batch lain ditolak tanpa pengecualian dan tercatat dengan pengecualian; batch kedaluwarsa hanya bisa dimusnahkan; jumlah saldo batch sama dengan saldo; barang tanpa pelacakan menolak field batch; transfer dan opname barang ber-batch ditolak; `expiryTracked` tidak dapat diubah.
