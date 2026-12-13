# Fase 3B — Katalog barang inventaris

Codex · development · baseline `1c00043` · 12 Desember 2026

**IMPLEMENTED dan TESTED di emulator lokal. Produksi NO-GO.** Fase 3A sudah di-commit. Pengguna menyetujui API katalog 3B serta izin bawaan Superadmin platform dan Pengelola organisasi. Terra memeriksa antrean dan Sol mengerjakan service dan tes HTTP.

## Kontrak yang berubah

- GET dan POST pada `/api/stage9a/organizations/:org/inventory-items` membaca dan membuat entri. POST `/:id` menyunting atau mengarsipkan. [Spesifikasi 3B](../msa-plan/SPEC-3B-katalog-barang.md) merinci field dan validasi.
- `inventory:items:read` dan `inventory:items:manage` berlaku terpisah dari izin lokasi. Flag `ABC_MSA_INVENTORY_ITEMS` mati secara default dan memerlukan M3 di namespace uji.
- Jenis, satuan dan cara pencatatan tetap setelah pembuatan. Arsip bersifat final untuk pilot. Sumber perolehan merupakan nilai awal di katalog. Saldo, lokasi fisik dan penerimaan barang belum diterapkan.

## Verifikasi

- `node tests/stage3.mjs --inventory-items` dan `node tests/stage3.mjs --inventory-locations` lulus. Masing-masing memeriksa 313 berkas, 442/442 tes unit dan 2/2 tes HTTP dalam emulator terisolasi. Kedua emulator sudah ditutup.
- Tes katalog mencakup 205 barang dalam tiga halaman, teks multibyte, penolakan field stok dan lokasi, isolasi organisasi, portal, pencabutan izin, serta riwayat. Dua perubahan bersamaan pada revisi yang sama menghasilkan 200 dan 409. Dua permintaan identik bersamaan menghasilkan satu entri audit.
- Tinjauan Claude atas rencana memunculkan dugaan wildcard dan benturan receipt. Pemeriksaan source menunjukkan pencocokan izin persis dan koleksi receipt terpisah. Tinjauan diff tidak menemukan cacat material. Koneksi Codebase Memory terputus saat verifikasi akhir sehingga pemeriksaan dilanjutkan langsung pada source.

## Kebutuhan integrasi

Router dan pemuatan service digunakan bersama dengan 3A. Tidak ada aset statis atau perubahan cache. Usulan indeks `PROJECT_STATUS.md` untuk integrator adalah “12 Desember 2026 — API pilot katalog barang 3B dan regresi lokasi 3A lulus emulator.”

## Serah terima

Working tree bersih sesudah commit 3A. Perubahan 3B mencakup `backend/msa-inventory-items.mjs`, router, auth, katalog izin, label akses, runner, tes unit dan HTTP, spesifikasi dan laporan. UI, browser dan produksi belum diuji untuk paket API ini. Buku besar stok memerlukan paket lanjutan.

**Summary** `feat(inventory): add pilot item catalog`

**Description**

- Add an organization-scoped catalog with independent item permissions and audited revisions.
- Verify pagination, request replay, concurrent updates and location regressions.
