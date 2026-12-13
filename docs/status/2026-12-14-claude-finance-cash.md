# Fase 4B — Kas kecil (API)

Claude Opus (orkestrator, implementasi sendiri; K29) · development · baseline `f621e3e` · 14 Desember 2026. Produksi NO-GO.

## Kontrak yang berubah

- Endpoint baru `/api/stage9a/organizations/:org/finance-cash`; izin `finance:cash:read|manage|approve` (bawaan Superadmin dan Pengelola). Detail: [SPEC-4B](../msa-plan/SPEC-4B-kas-kecil.md).
- `payout` menulis ke nota 4A: status `reconciled`, `reconcileRef`, `fundId`, revisi + riwayat nota.

## Kebutuhan integrasi

Flag `ABC_MSA_FINANCE_CASH`. Runner `node tests/stage3.mjs --finance-receipts` kini menjalankan nota + kas kecil. Belum ada UI. Usulan indeks: "14 Desember 2026 — Fase 4B API kas kecil dengan pembayaran nota dan rekonsiliasi kas."

## Verifikasi

**IMPLEMENTED dan TESTED di emulator lokal.** `node tests/stage3.mjs --finance-receipts`: sintaks/import 327 berkas PASS, unit 442/442, HTTP 4/4 (nota 2, kas 2); unit authz 35/35.

Skenario: saldo awal 500.000 → isi 250.000 → bayar nota 300.000 (nota otomatis `reconciled`, referensi "#3") → bayar ulang nota sama 409 → nota belum disetujui 409 → bayar nota 50.000 → hitung 390.000 vs buku 400.000 → dana terkunci (isi ulang 409) → penghitung dan pembaca ditolak menyetujui → penyetuju lain → entri `adjust` keluar 10.000 → hitung sesuai; riwayat 7 entri lengkap dengan saldo berjalan dan pagination. Saldo tidak cukup 409; selisih ditolak tanpa mengubah saldo; isolasi organisasi; dua pengisian bersaing 200/409; gerbang flag 503.

Belum diuji: dua dana membayar nota yang sama secara bersamaan (dijaga oleh konflik transaksi pada dokumen nota, belum ada tes khusus), UI, produksi.

## Serah terima

Berkas baru: `backend/msa-finance-cash.mjs`, `tests/emulator/msa-finance-cash.test.mjs`, `docs/msa-plan/SPEC-4B-kas-kecil.md`.

**Summary** `feat(finance): add petty cash ledger with receipt payouts and cash counts`

**Description**

- Keep one append-only ledger per fund with opening, replenish, payout and adjust entries.
- Pay only approved receipts and reconcile them in the same transaction.
- Lock a fund on a count variance until another person approves or rejects it.
