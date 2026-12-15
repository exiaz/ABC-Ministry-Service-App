# Fase 3F-2 — Transfer dan opname untuk barang ber-batch

Ditetapkan orkestrator Claude pada 16 Desember 2026, dalam sesi kerja mandiri yang diizinkan pengguna ("Lanjutkan pekerjaan MSA sesuai grand plan…"). Paket ini menutup K14 ([log keputusan Fase 3](../status/2026-12-14-claude-keputusan-fase3.md)). Acuan: [SPEC-3F](SPEC-3F-batch-fefo.md), [SPEC-3D](SPEC-3D-transfer-inventaris.md), [SPEC-3E](SPEC-3E-stock-opname.md). Tidak ada data pribadi yang terlibat. Flag tetap sama (`ABC_MSA_INVENTORY_TRANSFERS`, `ABC_MSA_INVENTORY_COUNTS`, semua mati secara default).

## Keputusan (K51–K55)

| ID | Keputusan | Alasan |
| --- | --- | --- |
| K51 | Permintaan transfer barang `expiryTracked` wajib memuat `batchId` (batch bersaldo di lokasi asal). Kode batch dan tanggal kedaluwarsa disalin ke transfer saat permintaan. Barang tanpa pelacakan batch menolak `batchId` (400). | Penerima harus tahu batch mana yang datang; snapshot menjaga riwayat transfer tetap terbaca walau saldo batch asal habis. |
| K52 | Transfer tidak memakai aturan FEFO dan boleh memindahkan batch kedaluwarsa. Pergerakan transfer tidak memakai `purpose`; `transferId` sudah menandainya. | Transfer memindahkan stok, bukan membagikan. Batch kedaluwarsa sering dipindah ke titik pemusnahan. FEFO tetap berlaku saat distribusi. |
| K53 | Kirim: keluar dari batch asal (saldo batch kurang → 409). Terima (boleh bertahap): masuk ke batch yang sama di lokasi tujuan. `batchId` deterministik (barang + kode + kedaluwarsa), jadi batch tujuan sama dengan batch asal. | Proyeksi saldo batch tetap sama dengan jumlah saldo buku besar di kedua lokasi. |
| K54 | Opname barang ber-batch dicatat per batch: `record` wajib memuat `batchId` untuk barang ber-batch dan dilarang untuk barang lain. Baris opname berkunci `itemId` (barang biasa) atau `itemId~batchId` (barang ber-batch), dengan `expected` = saldo batch. Hanya batch bersaldo yang bisa dihitung; lot baru yang ditemukan dicatat sebagai barang masuk biasa. | Saldo batch adalah satuan yang bisa diperiksa di rak. Lot tak dikenal tidak punya kode/kedaluwarsa terverifikasi, jadi tidak boleh dibuat oleh opname. |
| K55 | Persetujuan opname: setiap baris berselisih menjadi satu pergerakan. Beberapa batch dari barang yang sama dirantai dalam satu transaksi (revisi buku besar +1 per pergerakan). Saldo batch ikut diperbarui. Pemeriksaan "stok berubah setelah dihitung" tetap memakai revisi buku besar barang+lokasi. | Satu revisi buku besar per pergerakan menjaga riwayat tetap utuh dan urut. |

## Kontrak

- `POST inventory-transfers` (request): field opsional baru `batchId`. Dokumen transfer menyimpan `batch: {batchId, code, expiresOn}` untuk barang ber-batch. Respons `list` menampilkannya apa adanya.
- `POST inventory-counts/:id` (`action: record`): field opsional baru `batchId`. Baris opname menyimpan `batchId`, `batchCode`, `expiresOn` untuk barang ber-batch.
- Pergerakan buku besar dari transfer/opname barang ber-batch memuat `batchId`, `batchCode`, `expiresOn` (tanpa `purpose`).
- UI `msa-inventory.html`: formulir transfer dan opname menampilkan pilihan batch untuk barang ber-batch.

## Kriteria penerimaan
- Transfer 5 dari batch A (saldo 8) di lokasi X ke Y, diterima 2 lalu 3: saldo batch A di X = 3, di Y = 5. Jumlah saldo batch di setiap lokasi sama dengan saldo buku besar.
- Transfer melebihi saldo batch → 409. Batch dari barang lain atau batch habis → 404. `batchId` pada barang biasa → 400.
- Opname dua batch satu barang dengan selisih +1 dan −2, lalu disetujui: dua pergerakan berurutan (revisi n+1, n+2), saldo batch dan saldo buku besar sesuai.
- Opname barang ber-batch tanpa `batchId` → 400. Opname barang biasa tetap seperti 3E.
