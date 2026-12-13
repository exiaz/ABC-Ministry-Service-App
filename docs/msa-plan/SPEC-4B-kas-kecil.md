# Fase 4B — Kas kecil sebagai buku besar

Ditetapkan orkestrator Claude pada 14 Desember 2026 ([log keputusan](../status/2026-12-14-claude-keputusan-fase3.md) K26–K28). Acuan [brief §9 Petty Cash](BRIEF.md): "Use an auditable transaction ledger. Do not allow silent balance manipulation."

## Model

Satu dana kas (`financeFunds/{id}`) per kebutuhan (mis. "Kas Kantor"), milik satu organisasi. Setiap perubahan menambah satu entri di `entries/{revisi}` dengan jenis, arah, jumlah (rupiah bulat), saldo setelahnya, pelaku, waktu dan alasan. Entri tidak pernah diubah atau dihapus. Saldo tidak dapat diatur langsung.

| Tindakan | Field | Entri | Izin (selalu + `finance:cash:read`) |
| --- | --- | --- | --- |
| Buat dana | `name`, `openingBalance` (≥ 0), revisi 0 | `opening` | `finance:cash:manage` |
| `replenish` | `amount` > 0 | `replenish` (masuk) | `finance:cash:manage` |
| `payout` | `receiptId` | `payout` (keluar) sebesar total nota | `finance:cash:manage` + `finance:receipts:review` |
| `count` | `counted` (uang fisik) | `count` (jumlah 0) bila sesuai; bila selisih: `count-pending` dan dana terkunci | `finance:cash:manage` |
| `approve-variance` | — | `adjust` sebesar selisih | `finance:cash:approve`, pelaku ≠ penghitung |
| `reject-variance` | — | `reject-variance` (jumlah 0), saldo tetap | `finance:cash:approve`, pelaku ≠ penghitung |

## Aturan

- **Tanpa hitung ganda:** `payout` hanya untuk nota 4A berstatus `approved` di organisasi yang sama. Nota langsung menjadi `reconciled` (referensi "Kas kecil <nama> #<revisi>", `fundId`) dalam transaksi yang sama. Nota yang sudah dicocokkan tidak dapat dibayar lagi.
- Saldo tidak boleh negatif. Selama ada selisih hitung yang menunggu, pengisian, pembayaran dan hitung baru ditolak (409) sehingga saldo yang dibandingkan tidak bergeser.
- Pola idempotensi, revisi dan isolasi organisasi sama dengan modul lain. Flag `ABC_MSA_FINANCE_CASH`, namespace `test-*`.

## Kontrak HTTP

Path dasar `/api/stage9a/organizations/:org/finance-cash`. GET `{funds,nextCursor}`; GET `?fundId=` → `{fund,entries,nextCursor}` (terbaru dahulu). POST hasil `{id,revision,balance,pending}`.

Di luar paket ini: UI keuangan, banyak mata uang, kebijakan persetujuan berbasis nominal (Fase 5), laporan per periode, pemindahan antar dana.
