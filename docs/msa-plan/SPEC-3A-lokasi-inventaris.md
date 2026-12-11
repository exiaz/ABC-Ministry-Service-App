# Fase 3A — API pilot hierarki lokasi inventaris

Pengguna menyetujui paket backend dan matriks izin pada 11 Desember 2026. Acuan bisnis adalah [brief §7](BRIEF.md) dan [ADR-001](adr/ADR-001-model-izin.md). UI M6–M7 dan operasi stok merupakan paket lanjutan.

## Model lokasi

Organisasi aktif menjadi akar. Setiap gedung berada langsung di bawah organisasi, lantai di bawah gedung, ruang atau gudang di bawah lantai, dan rak di bawah ruang. ID dan tipe lokasi tetap. Pemindahan hanya dapat mengubah induk ke lokasi aktif pada tingkat yang tepat dan di organisasi yang sama. Keturunan tetap merujuk ke ID induknya.

Pengarsipan menonaktifkan lokasi. Lokasi dengan anak aktif harus dikosongkan atau anaknya dinonaktifkan dahulu. Lokasi dan riwayatnya tetap dapat dibaca setelah pengarsipan. Pemulihan lokasi yang sudah diarsipkan berada di luar paket ini.

## Matriks izin

| Izin | Cakupan | Pemberian bawaan |
| --- | --- | --- |
| `inventory:locations:read` | Organisasi | Superadmin platform dan Pengelola organisasi |
| `inventory:locations:manage` | Organisasi | Superadmin platform dan Pengelola organisasi |

Pengelola dapat membuat, mengganti nama, memindahkan dan menonaktifkan lokasi di organisasinya. Peran bawaan lain, termasuk Pemilik organisasi, memerlukan grant eksplisit. Peran custom dapat memuat izin baca dan kelola secara terpisah. Kewenangan diperiksa server di dalam transaksi. Izin lokasi ini tidak mengaktifkan izin rencana `inventory:*` atau penugasan kustodian. Perpindahan lokasi tidak mengubah organisasi maupun cakupan izin pilot.

## Kontrak HTTP

Path dasar adalah `/api/stage9a/organizations/:org/inventory-locations`. Route mengikuti autentikasi lokal Stage 9A. Pilot memerlukan namespace `test-*`, `ABC_MSA_AUTHZ=1`, `ABC_MSA_AUTHZ_M3=1`, dan `ABC_MSA_INVENTORY_LOCATIONS=1`.

| Operasi | Input | Hasil |
| --- | --- | --- |
| GET daftar anak | Hilangkan `parentId` untuk daftar gedung. Gunakan `limit` 1–100 (default 50) dan `cursor` dari halaman sebelumnya | `{locations, nextCursor}`, urut ID dokumen, termasuk lokasi arsip |
| POST buat | `name`, `type` (building/floor/room/rack), `parentId` (null untuk gedung), `status: active`, metadata mutasi dengan `expectedRevision: 0` | `{updated,id,revision,status}` |
| POST `/:id` ubah | Field lengkap, status active/archived, metadata mutasi dengan revisi terakhir | Bentuk hasil sama, ID tetap |

Metadata mutasi mencakup `requestId`, `expectedRevision`, `reason` dan `confirmed`. Pengulangan permintaan identik menghasilkan receipt yang sama sesudah pemeriksaan izin. Perubahan lokasi, jumlah anak aktif pada induk yang terdampak, receipt dan audit sebelum/sesudah ditulis dalam satu transaksi. Jalur lokasi pada saat perubahan dicatat di audit.

## Kriteria penerimaan

- Uji HTTP pada emulator dengan dua organisasi fiktif, termasuk penolakan akses lintas organisasi, akun tanpa izin dan kondisi flag mati.
- Buat keempat tingkat, uji rename dan pindah dengan ID tetap, tolak induk atau tingkat yang salah dan tolak penonaktifan induk yang masih mempunyai anak aktif.
- Periksa riwayat, replay, konflik revisi dan konsistensi mutasi bersamaan.
- Baca lebih dari 200 lokasi melalui beberapa halaman tanpa duplikasi pada data yang tetap. Tolak cursor dari induk atau organisasi lain.
