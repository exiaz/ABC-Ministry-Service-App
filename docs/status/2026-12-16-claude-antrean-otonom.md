# Kerja mandiri grand plan setelah overhaul R0–R11

Agent: Claude · Branch: development · Base: development @ 089e676 · Date: 2026-12-16
Status: PARTIAL (berjalan) · Production: NO-GO

## Summary
Pengguna meminta kerja mandiri sesuai grand plan setelah overhaul R0–R11. Aturannya: commit lokal boleh. Push ke `development` boleh malam ini bila check, unit test dan suite yang relevan lulus. Yang tetap menunggu pengguna: merge ke main/produksi, deploy, rules/index Firestore produksi, migrasi data, hapus branch/worktree, dan keputusan data pribadi (anak, relawan, lokasi staf). File ini mencatat antrean, keputusan, hasil per item, dan titik lanjut.

Catatan push: `development` sudah ter-push ke `089e676` sebelum pesan "Belum push dulu" (atas "Ya, push" sebelumnya). Push ulang yang diminta pengguna menjawab "Everything up-to-date".

## Antrean (dari grand plan §6, pembaruan 15 Desember, dan item terbuka `PROJECT_STATUS.md`)

| # | Item | Status | Catatan |
| --- | --- | --- | --- |
| 1 | 3F-2 transfer/opname barang ber-batch (K14) | ✅ selesai `67646d7` (ter-push) | K51–K55; lihat bagian item 1 |
| 2 | `window.confirm` saat gagal geolokasi di `msa-office.js` | ✅ selesai | UI saja; tidak ada keputusan data baru |
| 3 | Laporan donasi/pemakaian bulanan (Fase 3, sisa) | antre | Data agregat inventaris, tanpa data pribadi |
| 4 | Ringkasan saldo per lokasi | antre | |
| 5 | Dasbor per tanggung jawab (Fase 4) | antre | Perlu dicek apakah menyentuh lokasi staf |
| — | Aset per unit (K15–K16) | ditunda | Model data baru (nomor seri/QR); dikerjakan setelah item kecil |

## Keputusan yang menunggu pengguna

| ID | Hal | Mengapa menunggu |
| --- | --- | --- |
| P1 | TTL koordinat absensi kantor dan composite index produksi (K42/K43) | Rules/index Firestore produksi menunggu pengguna |
| P2 | Unggah foto nota (K23) | Butuh keputusan Firebase Storage, biaya dan kebijakan privasi |
| P3 | Uji manual di perangkat fisik (demo Inventaris, GPS nyata absensi kantor) | Hanya pengguna yang bisa melakukannya |
| P4 | Chip tim di kartu Pelayanan | Butuh tautan data `msaServiceEvents` ↔ Kelompok; menyangkut model data Absensi |

## Item 1 — 3F-2 transfer dan opname barang ber-batch

### Changes
- `backend/msa-inventory-stock.mjs`: `batchAt` (batch bersaldo atau 404), `planBatchChange` (ubah saldo batch tanpa FEFO), `planMovement` menerima kepala buku besar opsional untuk merangkai revisi dalam satu transaksi.
- `backend/msa-inventory-transfers.mjs`: `batchId` pada permintaan, salinan `batch` pada transfer, saldo batch berubah saat kirim/terima. Shortcut 409 K14 dihapus.
- `backend/msa-inventory-counts.mjs`: baris opname per batch (`itemId~batchId`), persetujuan merangkai revisi. Shortcut 409 K14 dihapus.
- `msa-inventory.js`: pemilih batch di formulir transfer dan opname (dimuat dari GET stok pasangan barang+lokasi). Barang ber-batch kini muncul di daftar barang transfer/opname. Kartu transfer dan baris opname menampilkan kode batch.
- `docs/msa-plan/SPEC-3F-2-batch-transfer-opname.md` (baru), log keputusan K51–K55, baris 15 grand plan.

### Kontrak yang berubah
- `POST …/inventory-transfers` (request): field opsional `batchId`. Barang ber-batch tanpa `batchId` → 400 (dulu 409 "belum didukung").
- `POST …/inventory-counts/:id` (`record`): field opsional `batchId`. Barang ber-batch tanpa `batchId` → 400 (dulu 409).
- Dokumen transfer: field `batch`. Baris opname: `batchId`, `batchCode`, `expiresOn`.
- Teks UI: hint transfer "Barang ber-batch (kedaluwarsa) belum dapat ditransfer." → "Barang ber-batch dipindah per batch. Aturan FEFO tidak berlaku untuk transfer." (tidak dipakai assertion).
- Tes: `msa-inventory-batches.test.mjs` assertion 409 → 400 untuk dua kasus di atas.
- Elemen baru: `#tr-batch`, `#ct-batch` (`name="batchId"`), pembungkus `.inv-batch`.

### Kebutuhan integrasi
- `sw.js`: tidak ada. Modul baru di `server.mjs`: tidak ada. Flag tetap `ABC_MSA_INVENTORY_TRANSFERS` / `ABC_MSA_INVENTORY_COUNTS` (mati secara default).

### Actual verification
- Emulator inventaris (batches, transfers, counts, stock, loans, custodian): 14/14.
- Chrome `msa-inventory-ui.mjs` 3/3 (dengan langkah baru: transfer barang ber-batch lewat pemilih batch, tanpa overflow 360/768 px).
- `npm.cmd run check` 345 berkas lulus; `npm.cmd test` 460/460.
- Belum diuji: perangkat fisik, Safari/iOS, pembaca layar.

### Risks
- `pairBatches` masih membaca semua batch satu pasangan (shortcut lama dari 3F); cukup untuk puluhan batch.

## Serah terima (titik lanjut, 16 Desember 2026)
- Sesi berhenti karena kuota Claude 5 jam mencapai 88% (aturan kuota: dari 90% tidak memulai pekerjaan baru). Kuota mingguan 15%; Codex sekitar 43%.
- Commit terakhir: `67646d7` (3F-2), sudah di `origin/development`. Working tree bersih setelah commit serah terima ini.
- Langkah berikutnya: item 2. Di `msa-office.js` `stepSheet()`, `confirm('Lokasi tidak dapat diambil…')` memblokir dan tidak sesuai pola sheet. Ganti dengan langkah kedua di sheet yang sama: bila `locate()` mengembalikan `null`, tampilkan banner dengan teks yang sama dan tombol "Tetap catat tanpa lokasi" / "Coba lagi". Tanpa perubahan API. Regresi: `npm.cmd test`, tes Chrome absensi kantor di `tests/emulator/` (cari `msa-office`), dan pastikan tes tidak bergantung pada dialog `confirm`.
- Setelah itu lanjut item 3–5 sesuai tabel antrean. Item yang butuh keputusan dicatat di tabel "Keputusan yang menunggu pengguna".
- Pembaca berikutnya membaca file ini, `git log -5` dan diff terbaru sebelum menulis.

## Item 2 — pilihan "tanpa lokasi" di sheet absensi kantor (lanjutan, kuota 5 jam sudah reset)

Keputusan K56: bila `locate()` gagal, sheet check-in/check-out tetap terbuka, menampilkan pesan galat dan kotak centang "Tetap catat tanpa lokasi. Absensi akan ditinjau supervisor." Pengguna kirim ulang setelah mencentang. Alasan: `window.confirm` memblokir, tidak mengikuti pola sheet, dan tidak bisa diuji tanpa dialog native. API tidak berubah; server tetap menandai `no-location` untuk ditinjau. Tidak ada data lokasi baru yang dikumpulkan.

- Changes: `msa-office.js` (`stepSheet`), `tests/emulator/msa-office-ui.mjs` (langkah check-out dengan geolokasi gagal; dialog native membuat tes gagal).
- Kontrak yang berubah: elemen baru `.of-noloc` dengan `name="noLocation"` (tidak dikirim ke API). Teks galat baru "Lokasi tidak dapat diambil. …".
- Verifikasi: emulator + Chrome absensi kantor 2/2; `npm.cmd run check` 345 berkas; `npm.cmd test` 460/460.
