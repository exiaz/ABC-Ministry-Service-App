# Fase 3F — Batch, kedaluwarsa dan FEFO

Claude Opus (orkestrator, implementasi sendiri; lihat K8a) · development · baseline `1429b71` · 14 Desember 2026. Produksi NO-GO.

## Kontrak yang berubah

- Katalog: field opsional `expiryTracked` (hanya `consumable`, immutable); view katalog kini selalu memuat `expiryTracked` (lama → baru: kunci view +`expiryTracked`; tes `msa-inventory-items` diperbarui bersamaan).
- Stok POST: field `batch`, `batchId`, `purpose`, `fefoException` untuk barang ber-batch; stok GET: `batches` dengan rekomendasi FEFO dan peringatan kedaluwarsa. Detail: [SPEC-3F](../msa-plan/SPEC-3F-batch-fefo.md).
- Pergerakan memuat `batchId`, `batchCode`, `expiresOn`, `purpose`, `fefoException`, `recommendedBatchId` bila relevan. Koleksi baru `inventoryBatchBalances`.
- Transfer dan opname menolak barang ber-batch (409).

## Kebutuhan integrasi

Tanpa flag baru (memakai flag stok). Runner `node tests/stage3.mjs --inventory-batches` (mencakup seluruh suite inventaris). Produksi akan membutuhkan indeks equality `itemId`+`locationId` pada `inventoryBatchBalances` (Firestore biasanya melayani dua equality lewat index merge; belum dibuktikan di produksi). Usulan indeks: "14 Desember 2026 — Fase 3F batch, kedaluwarsa dan FEFO."

## Verifikasi

**IMPLEMENTED dan TESTED di emulator lokal.** `node tests/stage3.mjs --inventory-batches`: sintaks/import PASS, unit 442/442, HTTP 13/13 (lokasi 2, katalog 2, stok 3, transfer 2, opname 3, batch 1).

Skenario 7: tiga batch (kedaluwarsa kemarin, +10 hari, +90 hari; tanggal relatif agar tes tidak menua) → rekomendasi batch +10 hari, peringatan ≤ 30 hari, batch lama bertanda kedaluwarsa; distribusi batch kedaluwarsa 409; distribusi batch +90 tanpa pengecualian 409, dengan pengecualian tercatat beserta `recommendedBatchId`; saldo batch kurang 409; pemusnahan batch kedaluwarsa; batch habis 404; jumlah saldo batch = saldo; barang tanpa pelacakan menolak batch; transfer/opname barang ber-batch 409; `expiryTracked` tidak dapat diubah dan barang tahan lama ditolak.

Belum diuji: UI, laporan bulanan, produksi/indeks.

## Serah terima

Berkas baru: `tests/emulator/msa-inventory-batches.test.mjs`, `docs/msa-plan/SPEC-3F-batch-fefo.md`. Berkas berubah: `backend/msa-inventory-items.mjs`, `backend/msa-inventory-stock.mjs`, `backend/msa-inventory-transfers.mjs`, `backend/msa-inventory-counts.mjs`, `tests/emulator/msa-inventory-items.test.mjs`, `tests/stage3.mjs`.

**Summary** `feat(inventory): track batches and expiry with FEFO distribution`

**Description**

- Add expiry tracking for consumables with lot and expiry on every movement.
- Recommend the earliest eligible batch; record audited FEFO exceptions.
- Allow expired batches out only as disposal; keep batch balances in step with the ledger.
