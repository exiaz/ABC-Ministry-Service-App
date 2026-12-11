# Fase 3A — Hierarki lokasi inventaris

Codex · development · baseline `58624c9` · 11 Desember 2026

Status **IMPLEMENTED dan TESTED pada emulator lokal**. Produksi **NO-GO**.

Terra memeriksa status dan antrean grand plan. Pengguna menyetujui paket API dan matriks izin. Sol mengimplementasikan service dan regresi HTTP. Orkestrator menghubungkan route, katalog izin dan runner, memeriksa diff, lalu menjalankan verifikasi.

## Kontrak yang berubah

- `GET /api/stage9a/organizations/:org/inventory-locations` menampilkan anak langsung dengan pagination. POST pada koleksi membuat lokasi. POST pada `/:id` mengganti nama, memindah atau menonaktifkan lokasi dengan pemeriksaan revisi.
- ID dan tipe tetap. Pengarsipan bersifat terminal dalam pilot. Audit mencatat data serta jalur sebelum/sesudah. Perubahan induk dan jumlah anak aktif disimpan atomik.
- Izin baru `inventory:locations:read` dan `inventory:locations:manage` berlaku pada organisasi untuk Superadmin platform dan Pengelola secara bawaan. Flag pilot `ABC_MSA_INVENTORY_LOCATIONS` mati secara default. Lihat [spesifikasi dan matriks](../msa-plan/SPEC-3A-lokasi-inventaris.md).

## Verifikasi

- `node tests/stage3.mjs --inventory-locations` lulus. Pemeriksaan sintaks dan import 311 berkas, regresi unit 442/442, tes HTTP emulator 2/2. Emulator memakai data fiktif dan port terisolasi, lalu ditutup oleh runner.
- HTTP meliputi empat tingkat, ID tetap saat pindah, audit jalur, replay, konflik revisi, izin baca/kelola, pembatasan dan pencabutan grant, penolakan lintas organisasi, Superadmin pada organisasi nonaktif, dispatch portal, serta penolakan saat flag mati.
- Sebanyak 205 gedung dibaca melalui tiga halaman. Pada percobaan bersamaan antara menambah anak dan mengarsipkan induk, satu operasi berhasil dan satu menerima 409. Jumlah anak sesuai dengan lokasi yang tersimpan.
- Tinjauan baca-saja atas rencana dan diff dilakukan oleh Claude. Batas izin organisasi, urutan tingkat, transaksi induk/anak dan cursor tercakup dalam implementasi. Peran khusus dapat menerima izin baca dan kelola secara terpisah. Tidak ada temuan material pada tinjauan diff. Pemeriksaan kesesuaian header organisasi dengan URL diverifikasi lewat tes portal.

## Kebutuhan integrasi

Service dimuat dari `backend/msa-auth.mjs` dan didispatch melalui router Stage 9A yang ada. Tidak memerlukan perubahan cache atau modul statis. Usulan indeks untuk integrator di `PROJECT_STATUS.md` adalah “11 Desember 2026 — Fase 3A API hierarki lokasi inventaris, emulator PASS.”

## Serah terima

Working tree awal bersih. Perubahan lokal mencakup service, router, izin, label pemeriksa akses, runner, tes, spesifikasi dan laporan ini. Paket ini belum mempunyai layar pengguna. Mockup M6–M7, aset, stok dan transaksi inventaris menjadi pekerjaan lanjutan. Firestore produksi, perangkat fisik dan browser tidak diuji untuk paket backend ini.

**Summary** `feat(inventory): add pilot location hierarchy`

**Description**

- Add paginated inventory locations and audited hierarchy changes by organization.
- Verify permissions, pagination and concurrent updates in the emulator.
