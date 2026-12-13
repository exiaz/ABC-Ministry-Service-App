# Log keputusan orkestrator — Fase 3 Inventaris (14 Desember 2026)

Claude Opus · `development`. Pada 13–14 Desember 2026 pengguna menyerahkan akses dev dan keputusan kreatif, mengizinkan delegasi ke Codex 6.3 Astra, dan meminta setiap keputusan penting dicatat untuk direview. Setiap butir dapat dibatalkan; kolom "Cara membatalkan" menunjukkan dampaknya.

| # | Keputusan | Alasan | Cara membatalkan |
|---|---|---|---|
| K1 | Commit paket Codex 3B (katalog), 3C (buku besar stok), 3D (transfer) sebagai satu commit `c5b82fa`. | Ketiganya berbagi berkas (`msa-auth`, `msa-authz`, `msa-route`, runner); suite `stage3 --inventory-transfers` lulus; diff saya baca (read-before-write, receipt idempotensi, cek revisi, otorisasi ulang). | `git revert c5b82fa` (belum di-push). |
| K1a | Perbaiki fixture `tests/msa-event-workbook.test.mjs` (`0a05433`): `validUntil` penugasan tim tidak lagi `Date.now()+1 hari`, tetapi dikunci ke tanggal event fiktif. | Tes gagal sejak 13 Des karena `validUntil` melewati batas `startAt + 7 hari` (`eventGraceDays`). Ini time bomb pada tes, bukan bug produk; aturan grace period tetap. | Revert commit; tes akan gagal lagi. |
| K2 | Urutan sisa Fase 3: **3E stock opname → 3F batch/kedaluwarsa/FEFO → 3G peminjaman → 3H penugasan kustodian/pemeriksa → 3I UI M6–M7 → uji penerimaan skenario 6 dan 7.** | 3E kecil dan menutup celah "selisih tidak boleh ditimpa diam-diam" sekaligus menjadi jalur koreksi; 3F adalah kasus nyata (Milo) tetapi menambah dimensi batch ke buku besar sehingga lebih aman setelah jalur penyesuaian ada; peminjaman membutuhkan kondisi/inspeksi; UI dibuat setelah kontrak API stabil agar tidak dikerjakan ulang. | Ubah urutan di antrean grand plan. |
| K3 | Opname per sesi = satu lokasi, maks 50 baris. | Satu transaksi Firestore (batas 500 write) cukup untuk persetujuan atomik; lokasi adalah unit kerja nyata pemeriksa gudang. | Naikkan batas atau izinkan multi-lokasi di revisi spesifikasi. |
| K4 | Penyetuju opname tidak boleh salah satu penghitung, termasuk Superadmin. | Mengikuti pola 3D (penerima ≠ pengirim) dan brief "approvals". | Hapus aturan pemisahan tugas di `msa-inventory-counts`. |
| K5 | Persetujuan opname ditolak (409) bila buku besar bergerak setelah baris dihitung. | Brief: "Never silently overwrite inventory differences". Alternatif (menghitung ulang varians otomatis) dapat menyembunyikan selisih. | Ganti menjadi rebase varians otomatis. |
| K6 | Penyesuaian opname memakai `acquisitionSource: null` dan field `countId` pada pergerakan. | Penyesuaian bukan perolehan; `countId` menautkan ke bukti opname seperti `transferId` di 3D. | Ubah ke sumber `other`. |
| K7 | Izin baru: `inventory:counts:read`, `inventory:counts:record`, `inventory:counts:approve`; bawaan Superadmin dan Pengelola. Flag `ABC_MSA_INVENTORY_COUNTS` mati secara default. | Sama dengan pola 3B–3D; flag menjaga produksi NO-GO. | Ubah matriks di `msa-authz.mjs`. |
| K8 | Implementasi 3E didelegasikan ke Codex `gpt-6.3-astra` (write, scope berkas eksplisit); orkestrator membaca diff, menjalankan tes dan commit. Tanpa push (D7). | Izin pengguna 13 Des; Codex memegang backend Fase 3 (ownership); kuota Codex longgar. | — |

| K8a | Delegasi 3E ke Codex gagal 2× (`SCOPE_CONFLICT`). Orkestrator mengerjakan 3E sendiri, tanpa percobaan ketiga. | Penyebab struktural: shell latar belakang orkestrator yang cwd/argumennya menyentuh repo menahan reservasi worktree sampai turn selesai (PROTOCOL baris 38). Percobaan ulang di turn yang sama pasti gagal. Delegasi berikutnya dijalankan di awal turn baru, tanpa shell latar belakang sebelumnya di repo. | — |
| K9 | `appendMovement` dipisah menjadi `planMovement` (read) + `write`. | Firestore mewajibkan semua read sebelum write; persetujuan opname menulis banyak pergerakan dalam satu transaksi. Perilaku lama dipertahankan melalui pembungkus. | Revert bagian `msa-inventory-stock.mjs`. |

Keputusan berikutnya ditambahkan di bawah tabel ini selama sesi.
