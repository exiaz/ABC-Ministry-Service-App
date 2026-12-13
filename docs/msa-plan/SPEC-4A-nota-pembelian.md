# Fase 4A — Nota pembelian dengan status dan tindak lanjut

Ditetapkan orkestrator Claude pada 14 Desember 2026 atas delegasi keputusan dari pengguna ([log keputusan Fase 3](../status/2026-12-14-claude-keputusan-fase3.md) K22–K25). Acuan [brief §9 Receipt Management dan Receipt Follow-Up](BRIEF.md). Modul keuangan ringan, bukan akuntansi.

## Ruang lingkup

Staf mencatat pembelian (nota) untuk satu organisasi: penjual, tanggal beli, baris barang (uraian, jumlah, harga satuan dalam rupiah bulat, tautan opsional ke barang inventaris), kategori biaya, pelayanan terkait (opsional), catatan, dan keadaan bukti fisik (`kept` = nota asli disimpan, `missing` = nota hilang/belum ada). Total dihitung server dari baris; klien tidak dapat mengirim total.

Di luar paket ini: unggah foto/berkas nota (Firebase Storage belum dikonfigurasi; K23), kas kecil (4B), penautan otomatis ke stok masuk, kebijakan persetujuan yang dapat dikonfigurasi (Fase 5), laporan per periode.

## Status

`submitted` → `missing_info` (minta kelengkapan) → `submitted` (pembeli memperbaiki) → `pending_verification` (diteruskan pemeriksa) → `approved` / `rejected` → `reconciled` (dicocokkan dengan pembayaran; isi `reconcileRef`).

| Tindakan | Dari | Ke | Izin | Catatan |
| --- | --- | --- | --- | --- |
| buat | — | `submitted` | `finance:receipts:submit` | pembeli = pelaku |
| `edit` | `submitted`, `missing_info` | `submitted` | `finance:receipts:submit` | hanya pembeli; isi lengkap diganti |
| `request-info` | `submitted` | `missing_info` | `finance:receipts:review` | alasan wajib menjelaskan kekurangan |
| `forward` | `submitted` | `pending_verification` | `finance:receipts:review` | |
| `approve` / `reject` | `pending_verification` | `approved` / `rejected` | `finance:receipts:approve` | penyetuju ≠ pembeli |
| `reconcile` | `approved` | `reconciled` | `finance:receipts:review` | `reconcileRef` 1–120 karakter |

Semua baca memerlukan `finance:receipts:read`. Bawaan: Superadmin platform dan Pengelola organisasi. Akses organisasi lain selalu ditolak (skenario 5). Flag `ABC_MSA_FINANCE_RECEIPTS`, namespace `test-*`.

## Kontrak HTTP

Path dasar `/api/stage9a/organizations/:org/finance-receipts`. GET `{receipts,followUp,nextCursor}` dengan filter opsional `status`; `followUp` = jumlah `{submitted, missingInfo, pendingVerification, approvedUnreconciled, missingProof}`. GET `?receiptId=` → `{receipt,history,nextCursor}`. POST mengikuti pola metadata mutasi (`requestId`, `expectedRevision`, `reason`, `confirmed`); hasil `{id,revision,status,total}`.

Field nota: `vendor` (1–120), `purchaseDate` (YYYY-MM-DD, tidak di masa depan menurut Asia/Jakarta), `category` (1–60), `lines` (1–50 baris `{description 1–120, quantity bilangan bulat 1–100000, unitPrice bilangan bulat rupiah 0–1.000.000.000, itemId opsional}`), `eventId` opsional, `notes` (0–1000), `proof` (`kept` atau `missing`). Total = Σ jumlah × harga, harus ≤ `Number.MAX_SAFE_INTEGER`.

## Integritas

Satu transaksi per tindakan (nota, riwayat per revisi dengan isi sebelum/sesudah untuk `edit`, receipt idempotensi). Nota tidak pernah dihapus. Penolakan bersifat final; pembelian ulang dicatat sebagai nota baru.
