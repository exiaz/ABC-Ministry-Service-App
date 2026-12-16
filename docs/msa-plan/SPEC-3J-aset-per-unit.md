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
