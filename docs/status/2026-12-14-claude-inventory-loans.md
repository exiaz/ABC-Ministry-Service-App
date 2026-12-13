# Fase 3G — Peminjaman barang tahan lama

Claude Opus (orkestrator, implementasi sendiri; lihat K8a) · development · baseline `d1f703d` · 14 Desember 2026. Produksi NO-GO.

## Kontrak yang berubah

- Endpoint baru `/api/stage9a/organizations/:org/inventory-loans`; izin baru `inventory:loans:read|request|approve|release` (bawaan Superadmin dan Pengelola). Detail: [SPEC-3G](../msa-plan/SPEC-3G-peminjaman.md).
- Pergerakan stok dapat memuat `loanId`; `activePair` kini juga mengembalikan `itemType` (internal).

## Kebutuhan integrasi

Flag `ABC_MSA_INVENTORY_LOANS` mati secara default. Runner `node tests/stage3.mjs --inventory-loans` menjalankan seluruh suite inventaris Fase 3. Usulan indeks: "14 Desember 2026 — Fase 3G API peminjaman dengan inspeksi pengembalian."

## Verifikasi

**IMPLEMENTED dan TESTED di emulator lokal.** `node tests/stage3.mjs --inventory-loans`: sintaks/import 321 berkas PASS, unit 442/442, HTTP 15/15 (lokasi 2, katalog 2, stok 3, transfer 2, opname 3, batch 1, pinjam 2).

Skenario: permintaan + replay; peminjam ditolak menyetujui dan menginspeksi (403); checkout sebelum disetujui 409; checkout mengurangi stok 4 → 1; arsip barang ditolak saat dipinjam; pengembalian melebihi sisa 409; pengembalian sebagian (1 baik, 1 rusak) lalu 1 hilang → `closed`, stok 3; riwayat lengkap; `lastUsedBy` dari pinjaman terverifikasi; tolak; batal hanya oleh peminjam; dua checkout bersaing atas stok terbatas → 200 dan 409; isolasi organisasi; izin; validasi tanggal; pagination.

Belum diuji: UI, pengingat jatuh tempo, produksi.

## Serah terima

Berkas baru: `backend/msa-inventory-loans.mjs`, `tests/emulator/msa-inventory-loans.test.mjs`, `docs/msa-plan/SPEC-3G-peminjaman.md`. Berkas bersama: `msa-inventory-stock`, `msa-auth`, `msa-authz`, `msa-access`, `msa-route`, `tests/msa-authz.test.mjs`, `tests/stage3.mjs`.

**Summary** `feat(inventory): add equipment loans with approval and inspected returns`

**Description**

- Request, approve, check out and return durable items with ledger movements.
- Keep the borrower out of approval, release and inspection of their own loan.
- Record good, damaged and lost quantities; derive last used by from verified returns.
