# Fase 3E — Stock opname: hitung fisik, varians, persetujuan dan penyesuaian

Claude Opus (orkestrator, implementasi sendiri) · development · baseline `c5b82fa` · 14 Desember 2026. Produksi NO-GO.

Delegasi ke Codex `gpt-6.3-astra` gagal dua kali dengan `SCOPE_CONFLICT`, karena shell latar belakang orkestrator menahan reservasi worktree sampai turn selesai (PROTOCOL agent-collab). Orkestrator lalu mengerjakan paket ini sendiri; lihat [log keputusan](2026-12-14-claude-keputusan-fase3.md) K8a.

## Kontrak yang berubah

- Endpoint baru `/api/stage9a/organizations/:org/inventory-counts` (GET daftar/detail, POST buka sesi, POST `/:id` dengan `action` record/submit/approve/reject/cancel). Kontrak lengkap: [SPEC-3E](../msa-plan/SPEC-3E-stock-opname.md).
- Izin baru `inventory:counts:read`, `inventory:counts:record`, `inventory:counts:approve` (bawaan Superadmin dan Pengelola); label Indonesia di `msa-access`.
- Pergerakan stok 3C dapat memuat `countId`; penyesuaian opname memakai `acquisitionSource: null`.
- `msa-inventory-stock.mjs`: `appendMovement` dipisah menjadi `planMovement` (fase read) dan `write` (fase write) agar persetujuan multi-baris membaca semua data sebelum menulis. Perilaku 3C/3D tidak berubah (suite lama tetap lulus).

## Kebutuhan integrasi

Flag `ABC_MSA_INVENTORY_COUNTS` mati secara default dan memerlukan pilot stok aktif. Runner: `node tests/stage3.mjs --inventory-counts` (mencakup lokasi, katalog, stok, transfer, opname). Tanpa perubahan UI, cache atau aset statis. Usulan indeks: "14 Desember 2026 — Fase 3E API stock opname dengan persetujuan terpisah."

## Verifikasi

**IMPLEMENTED dan TESTED di emulator lokal.** `node tests/stage3.mjs --inventory-counts`: sintaks/import 319 berkas PASS, unit 442/442, HTTP 12/12 (lokasi 2, katalog 2, stok 3, transfer 2, opname 3).

Skenario opname: varians +2, −2 dan 0 pada tiga barang; persetujuan oleh akun kedua menulis dua pergerakan bertanda `countId` dan saldo akhir sama dengan hitungan fisik; penghitung dan pembaca ditolak saat menyetujui (403); persetujuan sebelum diajukan dan pencatatan setelah diajukan ditolak (409); stok bergerak setelah dihitung → persetujuan 409 tanpa tulisan; penolakan dan pembatalan tidak mengubah stok; pengarsipan lokasi ditolak selama sesi terbuka; replay identik; `requestId` dipakai ulang dengan isi berbeda → 409; dua persetujuan bersaing → 200 dan 409; isolasi organisasi; pagination daftar; gerbang flag 503.

Belum diuji: batas 50 baris secara langsung (hanya logika kode), UI, browser, produksi.

## Serah terima

Berkas baru: `backend/msa-inventory-counts.mjs`, `tests/emulator/msa-inventory-counts.test.mjs`, `docs/msa-plan/SPEC-3E-stock-opname.md`. Berkas bersama: `msa-inventory-stock`, `msa-auth`, `msa-authz`, `msa-access`, `msa-route`, `tests/msa-authz.test.mjs`, `tests/stage3.mjs`.

Keterbatasan: satu lokasi per sesi; tidak ada opname per batch (menunggu 3F); kehilangan barang dalam perjalanan 3D belum dapat ditutup lewat opname.

**Summary** `feat(inventory): add stock counts with separate approval and adjustments`

**Description**

- Record physical counts per location and compute variance against the ledger.
- Require an approver who did not count; write adjustment movements atomically.
- Reject approval when the ledger moved after counting; never overwrite silently.
