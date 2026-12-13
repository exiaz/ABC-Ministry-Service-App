# Fase 4A — Nota pembelian (API)

Claude Opus (orkestrator, implementasi sendiri; lihat K8a) · development · baseline `144ea71` · 14 Desember 2026. Produksi NO-GO.

## Kontrak yang berubah

- Endpoint baru `/api/stage9a/organizations/:org/finance-receipts` (GET daftar dengan `followUp` dan filter `status`; GET `?receiptId=`; POST buat; POST `/:id` dengan `action` edit/request-info/forward/approve/reject/reconcile). Detail: [SPEC-4A](../msa-plan/SPEC-4A-nota-pembelian.md).
- Izin baru `finance:receipts:read|submit|review|approve` (bawaan Superadmin dan Pengelola), kategori "Keuangan" di inspektor akses.
- `msa-route.mjs`: route inventaris kini juga melayani `finance-receipts`; prefiks diambil dari grup regex sehingga `inventory-receipts` dan `finance-stock` tidak cocok.

## Kebutuhan integrasi

Flag `ABC_MSA_FINANCE_RECEIPTS` mati secara default. Runner `node tests/stage3.mjs --finance-receipts`. Belum ada UI dan belum ada modul portal (sengaja: UI tidak boleh muncul sebelum alur disetujui). Usulan indeks: "14 Desember 2026 — Fase 4A API nota pembelian dengan status dan tindak lanjut."

## Verifikasi

**IMPLEMENTED dan TESTED di emulator lokal.**
- `node tests/stage3.mjs --finance-receipts`: sintaks/import 326 berkas PASS, unit 442/442, HTTP 2/2.
- `--inventory-loans` diulang setelah perubahan route: HTTP 15/15.
- Unit authz 35/35.
- Regresi penuh `node tests/stage3.mjs` (sebelum wiring 4A, setelah seluruh Fase 3): unit 442/442, integrasi 207/207, Chrome 13/13, portal 2/2, cold lifecycle PASS.

Skenario: total dihitung server (24×5.500 + 2×1.000 = 134.000); replay identik dan `requestId` dipakai ulang dengan isi berbeda → 409; minta kelengkapan → hanya pembeli yang dapat mengubah (403 untuk pemeriksa) → diteruskan → pembeli dan pengaju tanpa izin ditolak menyetujui → disetujui → reconcile wajib referensi → riwayat lengkap dengan isi sebelum edit; `followUp` menghitung nota menunggu, kurang lengkap, belum dicocokkan, dan bukti hilang; filter status; validasi (total dari klien, baris kosong, harga negatif, tanggal masa depan, bukti tidak dikenal); isolasi organisasi; setuju vs tolak bersaing → 200 dan 409; penolakan final; gerbang flag 503.

Belum diuji: UI, unggah berkas (ditunda, K23), produksi.

## Serah terima

Berkas baru: `backend/msa-finance-receipts.mjs`, `tests/emulator/msa-finance-receipts.test.mjs`, `docs/msa-plan/SPEC-4A-nota-pembelian.md`. Berkas bersama: `msa-auth`, `msa-authz`, `msa-access`, `msa-route`, `tests/msa-authz.test.mjs`, `tests/stage3.mjs`.

Berikutnya: 4B kas kecil (buku besar dana, saldo awal, pengisian ulang, pembayaran nota yang otomatis me-reconcile nota agar tidak terhitung ganda, rekonsiliasi kas fisik), lalu UI keuangan.

**Summary** `feat(finance): add purchase receipts with review, approval and reconciliation`

**Description**

- Record receipts with server-computed totals and proof state.
- Move receipts through missing info, verification, approval and reconciliation.
- Keep the purchaser out of approval; report follow-up counts per organization.
