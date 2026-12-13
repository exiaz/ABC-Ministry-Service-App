# Fase 3C — Buku besar stok

Codex · development · baseline `1c00043` dengan perubahan lokal 3B · 12 Desember 2026

Terra memeriksa dependensi, Sol mengerjakan service dan tes HTTP. Orkestrator menghubungkan route, izin dan perlindungan arsip serta menambah tes konflik dengan pengarsipan. Produksi NO-GO.

## Kontrak yang berubah

- GET dan POST `/api/stage9a/organizations/:org/inventory-stock` membaca saldo serta riwayat dan mencatat barang masuk atau keluar per pasangan barang dan lokasi. Lihat [kontrak 3C](../msa-plan/SPEC-3C-buku-besar-stok.md).
- Superadmin platform dan Pengelola memiliki izin bawaan. Pencatatan memerlukan izin baca sekaligus catat karena respons memuat saldo. Flag `ABC_MSA_INVENTORY_STOCK` mati secara default.
- Setiap pergerakan memiliki revisi baru dengan saldo berjalan, snapshot barang dan jalur lokasi. Dokumen lama tetap tersimpan. Receipt mencegah duplikasi saat pengulangan. Penanda per pasangan bersaldo positif mencegah arsip di 3A dan 3B meski flag stok mati.

## Kebutuhan integrasi

Paket bergantung pada 3B yang masih lokal. Perubahan menyentuh service lokasi dan barang, router, pemuatan modul, izin, label akses, serta runner. Tidak ada perubahan aset statis atau cache. Usulan indeks untuk integrator adalah “12 Desember 2026 — Fase 3C API buku besar stok masuk dan keluar per lokasi.”

## Verifikasi

**IMPLEMENTED dan TESTED di emulator lokal.** Run pertama `node tests/stage3.mjs --inventory-stock` gagal pada tiga tes stok. Firestore mencatat `Firestore does not support descending key scans`. Perbaikan memakai urutan numerik `revision` menurun dan mengambil revisi dokumen cursor untuk halaman berikutnya.

Run ulang lulus pemeriksaan sintaks dan import 315 berkas, regresi unit 442/442 dan HTTP emulator 7/7 (katalog 2, lokasi 2, stok 3). Emulator terisolasi sudah ditutup. Tes memeriksa 205 pergerakan di tiga halaman, pembatasan izin termasuk replay, penolakan stok negatif, nama historis setelah pengarsipan, serta saldo positif di lokasi kedua. Dua pengeluaran masing-masing empat dari saldo lima menghasilkan satu sukses dan satu 409 dengan saldo akhir satu. Penerimaan pertama dan pengarsipan bersamaan juga menghasilkan satu sukses dan satu 409 untuk barang maupun lokasi.

Review baca-saja oleh Claude mencakup rencana dan diff. Satu penanda per pasangan memungkinkan saldo nol di satu lokasi tanpa menghilangkan perlindungan lokasi lain. Tinjauan diff tidak menemukan cacat material. Transport Codebase Memory terputus sehingga pemeriksaan menggunakan source langsung.

## Serah terima

Perubahan lokal 3B dipertahankan. Paket 3C menambahkan `backend/msa-inventory-stock.mjs` dan `tests/emulator/msa-inventory-stock.test.mjs`. Pilot mendukung bilangan bulat positif dan barang dengan pencatatan berdasarkan jumlah. UI, aset per unit, transfer, opname dan FEFO berada di luar paket. Browser, perangkat fisik dan produksi belum diuji.

**Summary** `feat(inventory): add a transactional stock movement ledger`

**Description**

- Record immutable receipts and issues by item and location.
- Prevent negative stock and block archival while stock remains.
- Test permissions, pagination, replay and concurrent changes.
