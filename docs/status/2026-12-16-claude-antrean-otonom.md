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
| 3 | Laporan donasi/pemakaian bulanan (Fase 3, sisa) | ✅ selesai (per barang+lokasi) | K57; data donor ditunda (P5) |
| 4 | Ringkasan saldo per lokasi | ✅ sudah ada (overhaul R5) | `GET inventory-stock?locationId=` + daftar barang bersaldo di tab Stok (`74862e9`); tidak ada kode baru |
| 5 | Dasbor per tanggung jawab (Fase 4) | sebagian (K59) | Beranda R2 sudah berbasis izin; ditambah tugas kustodian. Tanpa data lokasi staf |
| 6 | Aset per unit (K15–K16) | ✅ 3J-1 selesai | K60–K64; 3J-2 (pinjam/transfer per unit, QR) berikutnya |

## Keputusan yang menunggu pengguna

| ID | Hal | Mengapa menunggu |
| --- | --- | --- |
| P1 | TTL koordinat absensi kantor dan composite index produksi (K42/K43) | Rules/index Firestore produksi menunggu pengguna |
| P2 | Unggah foto nota (K23) | Butuh keputusan Firebase Storage, biaya dan kebijakan privasi |
| P3 | Uji manual di perangkat fisik (demo Inventaris, GPS nyata absensi kantor) | Hanya pengguna yang bisa melakukannya |
| P4 | Chip tim di kartu Pelayanan | Butuh tautan data `msaServiceEvents` ↔ Kelompok; menyangkut model data Absensi |
| P5 | Data donor (brief §8 "Donor records") | Donor bisa orang pribadi; nama/kontak donor adalah keputusan data pribadi. Laporan bulanan K57 hanya memakai sumber perolehan `donated` |
| P6 | Branch `origin/claude/login-logistik-ux` (6 commit, 14 Des, bercabang dari `b6079bf` sebelum overhaul R0–R11) belum di-merge | Bukan pekerjaan cloud semalam (`claude/otonom-16des` dan bundle tidak ada). Isinya tumpang tindih dengan overhaul dan item 2 (`54ca75b` juga mengganti `confirm` lokasi). Merge butuh keputusan Anda: ambil sebagian, rebase, atau tutup |
| P7 | Label QR untuk tag unit (3J) | Repo tidak punya encoder QR; dependensi runtime hanya `firebase-admin`. Pilihan: (a) setujui dependensi npm encoder QR; (b) encoder buatan sendiri tanpa dependensi (sekitar 250 baris, perlu tes vektor); (c) cetak label teks tag saja (tanpa QR). Pengguna memilih (c) "Label teks dulu" (16 Des); (a)/(b) tetap terbuka bila pemindaian dibutuhkan |
| P8 | Laporan aktivitas organisasi (5A), D1–D5 di [SPEC-5A](../msa-plan/SPEC-5A-laporan-aktivitas-DRAF.md) §7 | D1 laporan gabungan lintas organisasi, D2 jumlah partisipasi relawan, D3 rangkuman absensi kantor (data relawan/staf: keputusan data pribadi), D4 izin `reports:organization:read` untuk Pemimpin, D5 ekspor XLSX. 5A-1 (layanan, inventaris, keuangan dengan izin yang sudah ada) tidak terblokir |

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

## Item 3 — laporan donasi dan pemakaian bulanan (3F-R)

Cek awal sesi lanjutan: `origin` tidak punya `claude/otonom-16des` dan folder project tidak punya file `.bundle`, jadi tidak ada pekerjaan cloud semalam untuk digabung. Lihat P6 untuk branch lain yang ditemukan.

| ID | Keputusan | Alasan |
| --- | --- | --- |
| K57 | Laporan bulanan per pasangan barang+lokasi: `GET …/inventory-stock?itemId&locationId&month=YYYY-MM` di balik flag baru `ABC_MSA_INVENTORY_REPORTS` (mati → 503). Isi: saldo awal/akhir, diterima per sumber (dibeli/donasi/pindahan/lainnya), dikeluarkan (dibagikan/dimusnahkan/ditransfer/dipinjamkan/lainnya), penyesuaian opname, kembali dari pinjaman, jumlah pengecualian FEFO, dan masuk/keluar per batch. Batas bulan mengikuti Asia/Jakarta. Izin sama dengan membaca stok pasangan (`inventory:stock:read`, kustodian lokasi ikut). | Brief §8 meminta "Monthly donation and usage reports"; skenario Milo memakai satu lokasi. Query rentang `at` di subkoleksi pergerakan tidak butuh composite index baru, jadi tidak ada perubahan index produksi. Laporan seluruh organisasi butuh collection group query + index → ditunda sampai keputusan index (P1). |
| K58 | `isoDate` di `msa-inventory-stock.mjs`, `msa-inventory-loans.mjs`, `msa-finance-receipts.mjs` kini memeriksa rentang bulan/hari sebelum `toISOString`. | Bug lama: tanggal seperti `2026-13-01` membuat `toISOString` melempar RangeError → 500; sekarang 400. |

- Changes: `backend/msa-inventory-stock.mjs` (`monthReport`), `backend/msa-route.mjs` (filter `month` diizinkan di route stok), tiga `isoDate`, `msa-inventory.js` (bagian "Laporan bulanan" di detail stok), tes emulator `msa-inventory-batches.test.mjs` (3F-R + tanggal kedaluwarsa bulan 13), Chrome `msa-inventory-ui.mjs` (langkah laporan).
- Kontrak yang berubah: query `month` baru di `GET inventory-stock`; elemen baru `#inv-month`, `[data-act=stock-report]`, heading `#inv-h-lapor`. Tanggal tidak valid seperti `2026-13-01` kini 400 (dulu 500).
- Kebutuhan integrasi: flag baru `ABC_MSA_INVENTORY_REPORTS` (mati secara default); tidak ada perubahan `sw.js` atau index.
- Shortcut: satu transaksi membaca semua pergerakan bulan itu, maksimal 2000 (lebih → 409).
- Verifikasi: emulator inventaris + finance receipts + Chrome Inventaris 24/24; `npm.cmd run check` 345 berkas; `npm.cmd test` 460/460.

## Item 5 — dasbor per tanggung jawab: tugas Beranda untuk kustodian gudang

Beranda (R2, `msa-home-summary.mjs`) sudah menjadi dasbor per tanggung jawab: tugas dan aksi muncul menurut izin di organisasi aktif. Brief §10 "Inventory Custodian/Checker" meminta transfer, barang kedaluwarsa dan selisih; selisih opname sudah ada (`count-variance`).

| ID | Keputusan | Alasan |
| --- | --- | --- |
| K59 | Dua tugas Beranda baru. `transfer-incoming`: transfer `in_transit` yang bukan dikirim akun ini; butuh `inventory:transfers:manage` dan `inventory:stock:record` (izin yang sama dengan menerima). `batch-expiring`: batch bersaldo yang kedaluwarsa ≤ 30 hari atau sudah lewat, seluruh organisasi, lewat `GET inventory-stock?expiring=1` (izin `inventory:stock:read`); tugasnya butuh `inventory:stock:record`. | Hanya akun yang bisa bertindak yang melihat tugas. Query `expiresOn <=` di satu koleksi memakai index field tunggal, jadi tidak ada index produksi baru. Kustodian berlingkup lokasi belum melihat tugas ini, karena Beranda menilai izin di tingkat organisasi (sama seperti `count-variance`). |

- Changes: `backend/msa-home-summary.mjs`, `backend/msa-inventory-stock.mjs` (`expiring`), `backend/msa-route.mjs` (filter `expiring`), `msa-portal.js` (label tugas), tes unit `tests/msa-home-summary.test.mjs`, tes emulator `msa-inventory-batches.test.mjs`.
- Kontrak yang berubah: query `expiring=1` baru di `GET inventory-stock` (`{batches:[{itemId,locationId,batchId,code,expiresOn,balance,expired}],more}`); jenis tugas Beranda baru `transfer-incoming` dan `batch-expiring`.
- Shortcut: transfer dihitung dari 100 transfer pertama; batch dari 500 baris dengan kedaluwarsa terbaru sampai batas (baris saldo 0 ikut terbaca).
- Verifikasi: emulator home + batches + stock + custodian + transfers 13/13; `npm.cmd test` 461/461; `npm.cmd run check` 345 berkas. Tes Chrome portal (sekitar 11 menit) tidak dijalankan ulang: perubahan `msa-portal.js` hanya menambah dua entri peta `TASKS`, dan logika render tidak berubah.

## Item 6 — 3J-1 registri aset per unit

Keputusan K60–K64: lihat [SPEC-3J](../msa-plan/SPEC-3J-aset-per-unit.md) dan log keputusan Fase 3.

- Changes: `backend/msa-inventory-units.mjs` (baru), `backend/msa-inventory-stock.mjs` (membuat modul unit), `backend/msa-auth.mjs` (`api.inventoryUnits`), `backend/msa-route.mjs` (`inventory-units`), `msa-inventory.js` (bagian "Unit aset di sini" pada tampilan lokasi: daftarkan, pindahkan, ubah kondisi, pensiunkan; disembunyikan bila API menjawab selain 200).
- Kontrak yang berubah: endpoint baru `GET/POST /api/stage9a/organizations/:org/inventory-units[/:id]`; koleksi baru `inventoryUnits`, `inventoryUnitTags`, `msaInventoryUnitReceipts`; marker `inventoryStockPresence/unit-<id>`. Elemen UI baru `#inv-h-unit`, `[data-act=unit-add|unit-move|unit-cond|unit-retire]`, `#un-item`, `#un-tag`, `#un-serial`, `#un-cond`, `#un-loc`.
- Kebutuhan integrasi: flag baru `ABC_MSA_INVENTORY_UNITS` (mati). `firestore.rules` tidak berubah (akses lewat server). Query daftar memakai equality + urutan id dokumen (index otomatis).
- Verifikasi: emulator `msa-inventory-units.test.mjs` 1/1; items/locations/stock/custodian 9/9; Chrome `msa-inventory-ui.mjs` 4/4 (termasuk 3J-1 di 360/768 px); `npm.cmd run check` 347 berkas; `npm.cmd test` 461/461.
- Catatan uji: run gabungan pertama macet sekitar satu jam di tes Chrome terakhir tanpa proses Chrome tersisa. Proses run itu saya hentikan (`taskkill` pada pohon proses tes saya sendiri). Setelah itu tes 3J-1 sendiri (20 s) dan seluruh file UI (4/4, sekitar 2 menit) lulus. Penyebab macet belum diketahui dan tidak terulang.

## Titik lanjut (16 Desember 2026, setelah 3J-1)

- Commit terakhir: `7d3649b` (3J-1), sudah di `origin/development`. Working tree bersih.
- Selesai sesi ini: 3F-2 `67646d7`, `confirm` lokasi `ceedef3`, laporan bulanan `0f8da22`, tugas Beranda kustodian `edd65c1`, 3J-1 `7d3649b`.
- Langkah berikutnya (3J-2), satu paket per commit:
  1. Pinjam per unit: `inventory-loans` menerima `unitIds` untuk barang `individual` (checkout menandai unit `onLoan`, return per unit dengan kondisi). Unit yang dipinjam tidak bisa dipindah/dipensiunkan. Pola: `backend/msa-inventory-loans.mjs` + `msa-inventory-units.mjs`.
  2. Transfer per unit dengan status dalam perjalanan (opsional; `move` 3J-1 sudah mencatat perpindahan langsung).
  3. Cetak label QR berisi tag (UI saja; tanpa dependensi baru: cek dulu apakah ada encoder QR di repo, kalau tidak ada catat sebagai keputusan "tambah dependensi" yang menunggu pengguna).
- Item lain yang tidak terblokir: tugas Beranda untuk pinjaman terlambat (`inventory:loans:release`), ringkasan supervisor "Pending inventory/finance items" (brief §10).
- Keputusan yang menunggu tetap P1–P6 (tabel di atas).

## Item 7 — 3J-2 peminjaman per unit

Keputusan K65–K68: lihat [SPEC-3J](../msa-plan/SPEC-3J-aset-per-unit.md) bagian 3J-2.

- Changes: `backend/msa-inventory-units.mjs` (`planLoan`, status `lost`, unit dipinjam terkunci), `backend/msa-inventory-loans.mjs` (`unitIds`, `unitResults`, tanpa pergerakan stok untuk pinjam per unit), `backend/msa-inventory-stock.mjs` (urutan pembuatan modul), `msa-inventory.js` (pilihan unit berupa kotak centang di formulir pinjam, pemeriksaan per unit saat kembali, tag unit di kartu pinjaman).
- Kontrak yang berubah: lihat SPEC-3J. Elemen UI baru: `.inv-units`, `input[name=unitIds]`, `select[data-unit]` di sheet pengembalian.
- Verifikasi: emulator unit (3J-1 + 3J-2), loans, custodian 5/5; Chrome 3J-2 1/1; `npm.cmd run check` 347 berkas; `npm.cmd test` 461/461. Regresi inventaris lengkap (11 berkas emulator + Chrome) 29/29.

## Titik lanjut (16 Desember 2026, setelah 3J-2)

- Commit terakhir: `b82d538` (3J-2), sudah di `origin/development`. Working tree bersih.
- Langkah berikutnya, satu paket per commit:
  1. Tugas Beranda "pinjaman terlambat" (`inventory:loans:release`; pinjaman `checked_out` dengan `dueOn` < hari ini, Asia/Jakarta) di `backend/msa-home-summary.mjs` + label di `msa-portal.js`.
  2. Label QR untuk tag unit: cek dulu apakah repo punya encoder QR. Kalau tidak ada, catat "tambah dependensi" sebagai keputusan yang menunggu pengguna (aturan: tanpa dependensi npm baru tanpa persetujuan).
  3. Transfer per unit dengan status dalam perjalanan (opsional; `move` 3J-1 sudah mencatat perpindahan langsung).
- Keputusan yang menunggu tetap P1–P6.

## Item 8 — tugas Beranda "pinjaman terlambat"

K69: Beranda menampilkan `loan-overdue` bagi akun dengan `inventory:loans:release`: pinjaman `checked_out` dengan `dueOn` sebelum hari ini (Asia/Jakarta; jatuh tempo hari ini belum terlambat). Alasan: brief §8 meminta verifikasi pengembalian, dan pelepas barang adalah pihak yang menindaklanjuti. Peminjam tidak mendapat tugas ini (pengingat untuk peminjam butuh kanal komunikasi; ditunda).

- Changes: `backend/msa-home-summary.mjs` (izin `inventory:loans:release`, parameter `today`), `msa-portal.js` (label), `tests/msa-home-summary.test.mjs`.
- Kontrak yang berubah: jenis tugas Beranda baru `loan-overdue`.
- Shortcut: dihitung dari 100 pinjaman pertama organisasi.
- Verifikasi: `npm.cmd test` 462/462; `npm.cmd run check` 347 berkas; emulator home summary + loans 4/4.
- Titik lanjut berikutnya: label QR untuk tag unit (cek encoder QR di repo; kalau tidak ada, dependensi baru menunggu persetujuan), lalu transfer per unit dalam perjalanan.

## Titik lanjut (16 Desember 2026, setelah item 8)

- Commit terakhir: `1f6766a`, sudah di `origin/development`. Working tree bersih.
- Label QR menunggu P7. Item tidak terblokir berikutnya: transfer per unit dengan status dalam perjalanan (3J-3), atau label teks tag yang bisa dicetak (opsi (c) dari P7, UI saja).
- Keputusan yang menunggu: P1–P7.

## Item 9 — label teks tag unit (P7 opsi c, dipilih pengguna)

K70: bagian "Unit aset di sini" mendapat tombol "Cetak label tag". Tombol itu membuat lembar label (tag besar monospace, nama barang, serial, jalur lokasi) lalu memanggil `window.print()`. Pada media cetak hanya lembar label yang tampil (3 kolom, garis potong putus-putus); di layar lembar itu tersembunyi dan dihapus setelah `afterprint`. Tanpa QR dan tanpa dependensi baru.

- Changes: `msa-inventory.js` (`printLabels`), `ui/msa-inventory.css` (aturan `@media print`), `tests/emulator/msa-inventory-ui.mjs` (langkah cetak di tes 3J-1; `window.print` diganti stub, lalu dicek dengan `emulateMedia('print')`).
- Kontrak yang berubah: elemen baru `[data-act=unit-labels]`, `#inv-print`, `.inv-label`.
- Verifikasi: Chrome Inventaris 5/5; `npm.cmd run check` 347 berkas; `npm.cmd test` 462/462. Belum diuji: cetak ke printer fisik dan ukuran kertas label.
- Titik lanjut: transfer per unit dengan status dalam perjalanan (3J-3), atau keputusan P1–P7.

## Item 10 — 3J-3 transfer unit dalam perjalanan

Keputusan K71–K74: lihat [SPEC-3J](../msa-plan/SPEC-3J-aset-per-unit.md) bagian 3J-3.

- Changes: `backend/msa-inventory-units.mjs` (aksi `dispatch`/`receive`, field `transit`, marker tujuan, filter `toLocationId`), `backend/msa-route.mjs` (filter), `msa-inventory.js` (tombol Kirim, status dalam perjalanan, bagian "Unit menuju lokasi ini" dengan tombol Terima), tes emulator 3J-3 dan langkah Chrome di tes 3J-2.
- Aturan baru dari pengguna (16 Des): setiap run tes emulator dibatasi 5 menit (`timeout 300`). Regresi dipecah menjadi dua run.
- Verifikasi: emulator inventaris + Beranda (10 berkas) 25/25; Chrome Inventaris 5/5; `npm.cmd run check` 347 berkas; `npm.cmd test` 462/462.
- Titik lanjut: antrean 3J selesai kecuali QR (P7). Keputusan yang menunggu: P1–P7. Item tidak terblokir berikutnya ada di grand plan §6 (ringkasan "item tertunda" untuk supervisor).

## Item 11 — ringkasan supervisor "Pending inventory/finance items" (brief §7)

Pemeriksaan: tugas Beranda yang sudah ada sudah mencakup sebagian besar daftar ini, yaitu nota menunggu (`receipts-waiting`), selisih opname (`count-variance`), transfer masuk, batch segera kedaluwarsa dan pinjaman terlambat. Yang belum ada: pengajuan pinjaman yang menunggu persetujuan.

K75: tugas Beranda `loan-approval` untuk akun dengan `inventory:loans:approve`, yang menghitung pinjaman berstatus `requested` dari akun lain (akun tidak boleh menyetujui pengajuannya sendiri, sesuai aturan modul pinjaman). Pinjaman hanya dibaca sekali untuk tugas persetujuan dan tugas terlambat (100 pertama, shortcut yang sama).

- Changes: `backend/msa-home-summary.mjs`, `msa-portal.js` (label), `tests/msa-home-summary.test.mjs`.
- Verifikasi: `npm.cmd test` 463/463; `npm.cmd run check` 347 berkas; emulator Beranda + loans 4/4 (batas 5 menit). Tes Chrome portal tidak dijalankan ulang, karena hanya entri peta label yang bertambah.
- Titik lanjut: P1–P7 menunggu pengguna. Item tidak terblokir yang tersisa di brief §7: "Missing documentation" (nota tanpa foto, terblokir P2), laporan aktivitas organisasi (perlu spesifikasi).

## Item 12 — spesifikasi laporan aktivitas organisasi (5A, DRAF)

- Spesifikasi: [SPEC-5A](../msa-plan/SPEC-5A-laporan-aktivitas-DRAF.md). Laporan bulanan per organisasi, hanya angka. Bagian: layanan, relawan, kantor, inventaris, keuangan. Setiap bagian memakai izin modul sumbernya, dan bagian yang tidak boleh dibaca tidak dikirim. Flag `ABC_MSA_ORG_REPORTS`.
- Alasan: brief §7 meminta "Organizational activity reports" untuk Supervisor dan ringkasan operasional untuk Pemimpin. Data sumbernya sudah ada di modul 2H-c, 3C/3E/3G dan 4A/4B/4D, jadi laporan cukup membaca, tanpa model baru.
- Keputusan yang menunggu: P8 (D1–D5). Bagian relawan dan kantor (D2/D3) menyangkut data pribadi relawan/staf, jadi ditunda sampai pengguna menjawab.
- Titik lanjut: 5A-1 (bagian layanan, inventaris, keuangan) bisa dikerjakan di balik flag mati.

## Item 13 — 5A-1 laporan aktivitas: bagian layanan, nota, kas kecil (API)

- Changes: `backend/msa-org-reports.mjs` (baru), `backend/msa-route.mjs` (`reportsRoute`), `backend/msa-auth.mjs` (`api.orgReports`), `tests/msa-org-reports.test.mjs`, `tests/emulator/msa-org-reports.test.mjs`.
- Keputusan K76 dan temuan peran `org-manager` tanpa `events:read`: lihat SPEC-5A §8.
- Kontrak baru: `GET …/reports?month=YYYY-MM` (flag `ABC_MSA_ORG_REPORTS`, mati bawaan).
- Verifikasi: `npm.cmd run check` 350 berkas; `npm.cmd test` 464/464; emulator nota + kas kecil + rekap + Beranda + laporan 8/8 (batas 5 menit).
- Titik lanjut: 5A-1b bagian inventaris (baca pergerakan per pasangan barang-lokasi, tanpa indeks collection-group baru), lalu 5A-3 UI `msa-reports.html`. P1–P8 menunggu pengguna.

## Item 14 — 5A-1b bagian inventaris laporan

- Changes: `backend/msa-inventory-stock.mjs` (`orgMonth`, `movementKind` dipakai bersama laporan per barang), `backend/msa-org-reports.mjs` (bagian `inventory`, 503 juga melewatkan bagian), tes unit dan emulator laporan.
- Keputusan: K77 dan rincian di SPEC-5A §8. Tanpa indeks Firestore baru.
- Kontrak baru: `GET inventory-stock?month=YYYY-MM` (tanpa `itemId`/`locationId`) → `{organizationReport}`.
- Verifikasi: `npm.cmd run check` 350 berkas; `npm.cmd test` 465/465; emulator laporan 2/2; regresi inventaris (batch, stok, kustodian, pinjam, opname, transfer) 16/16, setiap run di bawah 5 menit.
- Titik lanjut: 5A-3 UI `msa-reports.html` (bulan, kartu per bagian, cetak). P1–P8 menunggu pengguna.

## Item 15 — 5A-3 halaman laporan organisasi

- Changes: `msa-reports.html`, `msa-reports.js`, `ui/msa-reports.css` (baru); `admin-server.mjs` (berkas statis), `backend/msa-access.mjs` (modul "Laporan"), `msa-session.js` (ikon dan grup Kantor); `tests/emulator/msa-reports-ui.mjs` (baru).
- K78: menu "Laporan" muncul bila flag `ABC_MSA_ORG_REPORTS` aktif dan akun punya salah satu izin bagian. Halaman hanya menampilkan bagian yang dikirim API; menyembunyikan menu bukan kontrol akses.
- Verifikasi: Chrome 5A-3 1/1 (360/768 px tanpa overflow, cetak, ganti bulan, tanpa error halaman); regresi katalog modul (stage9b1), Chrome absensi kantor, emulator laporan 15/15; `npm.cmd run check` 352 berkas; `npm.cmd test` 465/465. Semua run emulator di bawah 5 menit. Belum diuji: perangkat fisik, Safari/iOS, pembaca layar, cetak ke printer.
- Titik lanjut: 5A selesai untuk bagian yang tidak terblokir. Sisa 5A menunggu P8 (D1–D5). P1–P8 menunggu pengguna.

## Jawaban pengguna (16 Desember 2026)

| ID | Jawaban | Akibat |
| --- | --- | --- |
| P2 | Tunda unggah foto nota | Nota tetap memakai field bukti `kept`/`missing`; tidak ada Firebase Storage |
| P6 | Tinjau branch `claude/login-logistik-ux`, ambil yang berguna | Bandingkan 6 commit dengan `development`, port hanya yang belum ada lewat commit baru. Branch tidak di-merge dan tidak dihapus |
| P8 D2/D3 | Boleh, angka saja | Bagian `volunteers` (relawan unik, slot terisi; `volunteers:read`) dan `office` (hari dengan check-in, koreksi dan izin per status; `office:attendance:review`). Tanpa nama, koordinat atau baris per orang |
| P8 D4 | Ya, semua bagian | Izin baru `reports:organization:read` untuk peran Pemimpin; membuka semua bagian laporan, angka saja, termasuk total keuangan yang disetujui |

Masih menunggu: P1, P3, P4, P5, P7 (QR), P8 D1 (laporan gabungan) dan D5 (XLSX).

## Item 16 — P6: tinjauan branch `claude/login-logistik-ux`

Enam commit dibandingkan dengan `development`. Branch tidak di-merge dan tidak dihapus.

| Commit | Isi | Hasil |
| --- | --- | --- |
| `5c20b76` | Form masuk portal, ubin modul Beranda | Diport sebagian: placeholder yang mengulang label dihapus, `enterkeyhint` next/go, dan gagal masuk menandai kata sandi (`aria-invalid`, `aria-describedby`) serta mengembalikan fokus ke sana (WCAG 3.3.1). Ubin modul tidak diambil karena Beranda sudah didesain ulang di R2. Teks intro tidak diubah |
| `69694d1` | Ringkasan lokasi, konteks kustodian, pilih otomatis satu lokasi | Diport: header kustodian menyebut lokasi yang dijaga. Tidak diambil: ringkasan lokasi (sudah ada di R5 `74862e9`) dan pilih otomatis satu lokasi (bertabrakan dengan daftar akar lokasi R5; 2 tes Chrome gagal, lalu dibuang) |
| `054fbb3` | Lencana demo "Fokus K49 · Kustodian" | Diport: "Penjaga satu gudang" |
| `54ca75b` | Absensi kantor tanpa `confirm` | Sudah ada di `development` (K56); tidak diambil |
| `d205ca1` | Rundown: lembar in-app sebelum membuang perubahan | Diterapkan apa adanya (`git apply`, bersih) |
| `89da06a` | Laporan status branch | Tidak disalin; ringkasannya ada di tabel ini |

- Kontrak yang berubah: `#portal-username`/`#portal-password` tanpa atribut `placeholder`; teks lencana demo kustodian (old: "Fokus K49 · Kustodian" → new: "Penjaga satu gudang"; tidak di-assert tes).
- Verifikasi: Chrome Inventaris + Rundown 6/6; `node tests/stage3.mjs --a2-3` PASS (Chrome portal: login, navigasi, kedaluwarsa sesi); `npm.cmd run check` 352 berkas; `npm.cmd test` 465/465. Semua run di bawah 5 menit. Tidak ada tes yang menjalankan jalur lembar "Buang dan muat ulang" Rundown; perlu cek manual.
- Saran: branch `origin/claude/login-logistik-ux` sudah tidak perlu digabung. Penghapusannya tetap keputusan Anda.

## Titik lanjut (16 Desember 2026, setelah P6)

- Commit terakhir: `c8ae170` di `origin/development`. Working tree bersih.
- Berikutnya: P8 D2/D3/D4, sesuai rancangan di [SPEC-5A](../msa-plan/SPEC-5A-laporan-aktivitas-DRAF.md) §9. Urutan: D2 relawan, D3 kantor, lalu D4 (izin baru di katalog; tinjauan collaborator baca-saja untuk rencana dan diff).
- Masih menunggu pengguna: P1, P3, P4, P5, P7 (QR), P8 D1 (laporan gabungan) dan D5 (XLSX). Penghapusan branch `claude/login-logistik-ux` juga keputusan pengguna.
- Aturan sesi: setiap run tes emulator dibatasi 5 menit (`timeout 300`).

## Item 17 — P8 D2/D3: bagian relawan dan absensi kantor di laporan

- Changes: `backend/msa-volunteers.mjs` (`aggregate`), `backend/msa-office-attendance.mjs` (`attendance.aggregate`), `backend/msa-auth.mjs` (ekspor method), `backend/msa-org-reports.mjs` (bagian `volunteers`, `office`), `backend/msa-access.mjs` (menu), `msa-reports.js` (kartu), tes unit/emulator/Chrome laporan.
- Rincian dan catatan tes old → new: SPEC-5A §10.
- Verifikasi: emulator laporan 3/3 + Chrome laporan; absensi kantor, relawan, Beranda, katalog modul, Chrome kantor dan relawan, semuanya lulus (6/6 dan 16/16); `npm.cmd run check` 352 berkas; `npm.cmd test` 466/466. Setiap run di bawah 5 menit.
- Titik lanjut: D4 (izin `reports:organization:read` untuk Pemimpin) sesuai SPEC-5A §9. Perubahan katalog izin, jadi butuh tinjauan collaborator baca-saja untuk rencana dan diff.

## Item 18 — P8 D4: izin `reports:organization:read` untuk Pemimpin

- Perubahan katalog izin (berisiko tinggi): izin baru hanya untuk peran `leader`. Laporan kini dibaca lewat `aggregate()` di tiap modul (hanya jumlah); `list()` modul tidak menerima izin baru. Rincian: SPEC-5A §11.
- Tinjauan: collaborator Codex baca-saja, 2 panggilan (rencana dan diff). Semua temuan sudah ditangani: entry inventaris terpisah, scope rekap dipertahankan, cek ulang izin setelah baca di rekap dan kantor, validasi baris tersimpan di keuangan, batas dana 2000.
- Kontrak yang berubah: izin baru `reports:organization:read` (label "Baca laporan bulanan organisasi (jumlah saja)"); peran Pemimpin melihat menu Laporan; `buildOrgReport` tidak lagi menerima `monthStart/monthEnd` dan membaca hanya `aggregate()`.
- Verifikasi: `npm.cmd run check` 352 berkas; `npm.cmd test` 467/467; emulator laporan (termasuk akun Pemimpin) + Chrome laporan, keuangan nota/kas, rekap, absensi kantor, relawan, Beranda, katalog modul, stok inventaris: semua lulus (8/8, 8/8, 20/20). Setiap run di bawah 5 menit.
- Kebutuhan integrasi: produksi belum; rules/index Firestore tidak berubah (query `purchaseDate` dan `date` satu field).

## Item 19 — tes Chrome Laporan untuk Pemimpin (17 Desember 2026)

- `tests/emulator/msa-reports-ui.mjs`: akun Pemimpin masuk lewat portal, melihat menu Laporan, kartu kas dan inventaris dengan angka yang sama, tanpa nama barang, gudang atau dana, tanpa overflow pada 360 px. Lulus 1/1 (di bawah 5 menit).
- Grand plan baris 18 diperbarui: tersisa P8 D1 dan D5.
- Titik lanjut: semua item antrean yang tersisa menunggu keputusan pengguna (P1, P3, P4, P5, P7 QR, P8 D1/D5) atau uji manual. Tidak ada item tidak terblokir yang tersisa di grand plan §6.

## Item 20 — P8 D1/D5: laporan gabungan dan unduh XLSX (17 Desember 2026)

- Keputusan pengguna: D1 = gabungkan laporan organisasi yang sudah boleh dibaca akun itu, tanpa izin baru, keuangan tetap per organisasi; D5 = XLSX sekarang. Rincian: SPEC-5A §12.
- Changes: `msa-reports.js` (pilihan Organisasi + "Gabungan semua organisasi", tombol `[data-act=xlsx]`), `msa-session.js` (`msaOrganizations()`, opsi `organization` di `msaFetch`; penanganan organisasi dicabut hanya untuk organisasi aktif), `admin-server.mjs` (menyajikan `xlsx.js`), tes Chrome laporan.
- Kontrak yang berubah: elemen baru `#rp-scope` dan `[data-act=xlsx]`; `msaFetch` menerima `options.organization`.
- Verifikasi: Chrome laporan 1/1 (Pemimpin di dua organisasi: kg 25 + 5 = 30, kas Rp 150.000 dan Rp 50.000 terpisah, tidak pernah Rp 200.000; XLSX berisi baris layar tanpa nama barang/gudang/dana); `npm.cmd run check` 352 berkas; `npm.cmd test` 467/467; `stage3 --a2-3` PASS. Setiap run di bawah 5 menit.
- P8 selesai. Keputusan yang masih menunggu: P1, P3, P4, P5, P7 (QR).

## Item 21 — P7 label QR dan P5 kategori donor (17 Desember 2026)

Keputusan pengguna 17 Des: "saya ikuti saran anda" (P7 a, P5 a, P4 field opsional, P1 langkah tertulis, P3 daftar cek). Untuk P7 pengguna menyetujui paket `qrcode-generator` 2.0.4 secara eksplisit (MIT, tanpa dependensi).

- **P7 (K79):** label cetak unit memuat QR berisi tag saja (tanpa URL atau data pribadi), level koreksi M, quiet zone 4 modul. `admin-server.mjs` menyajikan `/vendor/qrcode.mjs` dari paket terpasang dan memberi MIME JavaScript untuk `.mjs`. Bila encoder gagal dimuat, label teks tetap tercetak. Tes Chrome 3J-1 membandingkan path SVG di halaman dengan keluaran encoder untuk `PRJ-001`.
- **P5 (K80):** barang masuk dari donasi boleh membawa `donorCategory` (`individual`, `church`, `institution`, `business`, `unrecorded`), tanpa nama atau kontak donor, di balik flag `ABC_MSA_INVENTORY_DONORS`. Ditolak 400 bila flag mati, sumber bukan donasi, atau nilai di luar daftar. Respons buku besar memberi `donorCategories` (status flag); laporan organisasi memberi `byUnit[].donors` per kategori (donasi lama dihitung `unrecorded`); halaman Laporan menampilkan "Donasi dari …" dan menjumlahkannya di tampilan gabungan.
- Kontrak yang berubah: respons GET buku besar stok menambah `donorCategories` (tes lama: old `{balance,revision,movements,nextCursor}` → new dengan `donorCategories:false`); field opsional `donorCategory` pada POST stok dan baris buku besar; `package.json` menambah `qrcode-generator`.
- Verifikasi: Chrome 3J-1 1/1; emulator stok + laporan 7/7 lalu 5/5; `npm.cmd run check` 352 berkas; `npm.cmd test` 467/467. Run Chrome inventaris penuh melewati 5 menit, jadi tes dijalankan per nama. Belum dites di Chrome: pilihan kategori donor pada lembar "Catat barang masuk".

## Item 22 — P4: Kelompok opsional di Pelayanan dan chip tim (17 Desember 2026)

- Keputusan pengguna 17 Des: tautan sebagai field baru yang opsional; data Absensi tidak diubah (K81).
- Dikerjakan worker Sonnet (standing delegation) dari brief orkestrator; diff dibaca dan dites ulang oleh orkestrator.
- Flag `ABC_MSA_EVENT_GROUPS` (mati bawaan). `backend/msa-events.mjs`: field opsional `groupIds` (maks. 20, pola `storyIds`); Kelompok baru harus ada di scope sumber legacy aktif organisasi itu (400 bila tidak); `options` memberi `groups:[{id,name}]`; `list` memberi `teamStatus:{groups,withoutMentor}` dari Mentor tetap pada tanggal Pelayanan (`defaultMentorAt`; pengganti per sesi di luar lingkup; maks. 200 Kelompok per permintaan). Tanpa nama Mentor.
- UI: fieldset "Kelompok yang melayani" di formulir Pelayanan; chip "Tim lengkap" / "N Kelompok tanpa Mentor" (ikon + teks) di kartu Pelayanan (`serviceCardHtml`).
- Kontrak yang berubah: field opsional `groupIds` pada event; `options.groups`; `teamStatus` di daftar Pelayanan (hanya bila flag hidup). Flag mati: permintaan dengan `groupIds` ditolak 400.
- Verifikasi: `npm.cmd run check` 354 berkas; `npm.cmd test` 469/469; emulator `msa-event-groups` + `msa-stage9a` + Chrome `msa-stage9a-ui` 11/11 (di bawah 5 menit). Belum dites di Chrome dengan flag hidup: fieldset Kelompok dan chip di kartu.
- Semua keputusan P1–P8 sudah dijawab. Yang tersisa untuk pengguna: uji manual (daftar cek P3), langkah produksi P1, merge/deploy, hapus branch `claude/login-logistik-ux`.

## Item 23 — tes Chrome P5 dan P4 (17 Desember 2026)

- `tests/emulator/msa-inventory-ui.mjs` (K49): dengan `ABC_MSA_INVENTORY_DONORS`, kustodian mencatat barang masuk sumber Donasi dengan kategori Gereja; riwayat menampilkan "Donasi (Gereja)". Lulus 1/1.
- Baru `tests/emulator/msa-event-groups-ui.mjs`: dengan `ABC_MSA_EVENT_GROUPS`, formulir Pelayanan menampilkan "Kelompok yang melayani" (baris ≥48 px), dua Kelompok dicentang dan tersimpan, kartu menampilkan "1 Kelompok tanpa Mentor" tanpa id/nama Mentor, tanpa overflow pada 360 px. Lulus 1/1.
- `npm.cmd run check` lulus. Celah tes Chrome P4/P5 tertutup.
