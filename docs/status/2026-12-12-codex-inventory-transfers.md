# Fase 3D — Transfer inventaris antar lokasi

Codex · development · baseline `1c00043` dengan perubahan lokal 3B dan 3C · 12 Desember 2026

Terra melakukan scan baca-saja. Orkestrator mengerjakan implementasi, pemeriksaan diff dan pengujian. Transport Codebase Memory terputus sehingga penelusuran memakai source langsung. Produksi NO-GO.

## Kontrak yang berubah

- `/api/stage9a/organizations/:org/inventory-transfers` menerima GET daftar atau riwayat dan POST permintaan. POST `/:id` memproses pengiriman, penerimaan atau laporan selisih. [Kontrak dan matriks izin 3D](../msa-plan/SPEC-3D-transfer-inventaris.md).
- Hak bawaan diberikan kepada Superadmin platform dan Pengelola organisasi. Pemeriksa penerimaan harus berbeda dari pengirim. Pencatatan menggunakan identitas sesi dan revisi transfer.
- Pergerakan stok 3C yang terkait memuat `transferId`. Pengiriman mengurangi saldo asal, penerimaan menambah saldo tujuan sesuai jumlah aktual, dan laporan selisih mempertahankan saldo. Penanda per transfer di `inventoryStockPresence` melindungi kedua lokasi dan barang selama perjalanan.

## Kebutuhan integrasi

Paket 3D bergantung pada perubahan 3B dan 3C di working tree. Service baru dimuat melalui modul stok. Flag `ABC_MSA_INVENTORY_TRANSFERS` mati secara default dan memerlukan pilot stok aktif. Tanpa perubahan cache atau aset statis. Usulan indeks untuk integrator adalah “12 Desember 2026 — Fase 3D API transfer antar lokasi dan penerimaan sebagian.”

## Verifikasi

**IMPLEMENTED dan TESTED di emulator lokal.** `node tests/stage3.mjs --inventory-transfers` lulus pemeriksaan sintaks dan import 317 berkas, 442/442 tes unit dan 9/9 tes HTTP (lokasi 2, katalog 2, stok 3, transfer 2). Runner menutup emulator terisolasi.

Pengiriman 10 unit dan penerimaan 4 menyisakan 6 dalam perjalanan. Laporan selisih 2 mempertahankan saldo dan penerimaan 6 berikutnya menyelesaikan transfer. Pengirim ditolak saat mencoba menerima sendiri. Arsip barang dan kedua lokasi ditolak saat transit walau flag transfer mati. Dua pengiriman yang bersaing atas stok sama menghasilkan 200 dan 409. Dua penerimaan yang bersaing pada revisi sama juga menghasilkan 200 dan 409. Pengulangan identik tidak menggandakan saldo dan pencabutan izin memblokir replay.

## Serah terima

Perubahan 3B dan 3C dipertahankan. Berkas baru mencakup `backend/msa-inventory-transfers.mjs`, `tests/emulator/msa-inventory-transfers.test.mjs`, spesifikasi dan laporan. Perubahan bersama mencakup service stok, auth, izin, label, router, tes izin dan runner.

Pilot membatasi transfer pada satu organisasi dan barang berbasis jumlah. Permintaan tidak menahan stok. Barang yang belum diterima tetap dalam perjalanan, termasuk yang dilaporkan selisih. Penyelesaian kehilangan, pembatalan, aset per unit dan UI belum tercakup. Browser, perangkat fisik dan produksi belum diuji.

**Summary** `feat(inventory): track transfers and partial receipts between locations`

**Description**

- Link dispatch and receipt transactions to the stock ledger.
- Enforce separate receiving checks and protect inventory in transit.
- Test partial receipts, discrepancy reports, retries and concurrent writes.
