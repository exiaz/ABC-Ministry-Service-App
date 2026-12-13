# Fase 3G — Peminjaman barang tahan lama

Ditetapkan orkestrator Claude pada 14 Desember 2026 atas delegasi keputusan dari pengguna ([log keputusan](../status/2026-12-14-claude-keputusan-fase3.md) K15–K18). Acuan [brief §7 Equipment Borrowing](BRIEF.md).

## Ruang lingkup

Peminjaman barang `durable` dengan `tracking: quantity` dari satu lokasi. Alur: **Permintaan → Persetujuan → Keluar → Kembali (inspeksi) → Selesai**, plus Tolak dan Batal. Pinjaman mencatat peminjam, penyetuju, pemeriksa pengeluaran, pemeriksa pengembalian, tanggal jatuh tempo, event terkait (opsional), jumlah, dan hasil inspeksi (baik, rusak, hilang). "Terakhir dipakai oleh" diturunkan dari pinjaman yang sudah selesai diinspeksi.

Di luar paket ini: aset per unit (`tracking: individual`), status pemeliharaan per unit, reservasi yang tertaut jadwal pelayanan, peminjam tanpa akun (relawan tanpa login), pengingat jatuh tempo.

## Izin

| Operasi | Izin organisasi (selalu bersama `inventory:stock:read` dan `inventory:loans:read`) |
| --- | --- |
| Ajukan, batalkan pinjaman sendiri | `inventory:loans:request` |
| Setujui atau tolak | `inventory:loans:approve` |
| Keluarkan barang, terima dan inspeksi pengembalian | `inventory:loans:release` dan `inventory:stock:record` |

Bawaan: Superadmin platform dan Pengelola. Peran custom (mis. relawan atau staf) dapat diberi `inventory:loans:request` saja. Peminjam tidak dapat menyetujui, mengeluarkan, atau menginspeksi pinjamannya sendiri (termasuk Superadmin); hanya peminjam yang dapat membatalkan. Flag `ABC_MSA_INVENTORY_LOANS` dan pilot stok aktif.

## Kontrak HTTP

Path dasar `/api/stage9a/organizations/:org/inventory-loans`. GET: `{loans,nextCursor}`; `?loanId=` → `{loan,history,nextCursor}`; `?itemId=` → `{loans,lastUsedBy,nextCursor}` (`lastUsedBy` = `{uid,loanId,returnedAt}` atau null). Setiap POST memerlukan `requestId`, `expectedRevision`, `reason`, `confirmed: true`; hasil `{id,revision,status,outstanding}`.

| POST | Field | Transisi | Stok |
| --- | --- | --- | --- |
| Path dasar | `itemId`, `locationId`, `quantity`, `dueOn` (YYYY-MM-DD), `eventId` opsional, revisi 0 | → `requested` | — (belum memesan stok) |
| `/:id` `approve` / `reject` | — | `requested` → `approved` / `rejected` | — |
| `/:id` `cancel` | — | `requested`/`approved` → `cancelled` | — |
| `/:id` `checkout` | — | `approved` → `checked_out` | `out` seluruh jumlah, `loanId`; saldo kurang → 409 |
| `/:id` `return` | `good`, `damaged`, `lost` (≥ 0, total ≥ 1, ≤ sisa) | tetap `checked_out` sampai semua tercatat → `closed` | `in` sebesar `good + damaged`, `loanId`; yang hilang tetap keluar |

## Integritas

Satu transaksi per tindakan (pinjaman, riwayat, pergerakan, penanda, receipt). Selama `checked_out`, penanda `loan-<id>` melindungi barang dan lokasi dari pengarsipan walau saldo rak nol. Barang rusak kembali ke stok dengan jumlah tercatat pada pinjaman dan riwayat; pelacakan pemeliharaan menunggu aset per unit.
