# Tinjauan 1C — inti `msa-authz`

Peninjau: Claude (orkestrator) · Baseline: `190bfb8` (1C sudah di-commit pengguna) · Diff: `git show 190bfb8 -- backend/msa-authz.mjs tests/msa-authz.test.mjs tests/fixtures/msa-authz.mjs` · Tanggal: 2026-11-15
Berkas status yang dibaca: `docs/status/2026-11-15-codex-1c-msa-authz.md`

## Verifikasi ulang (dijalankan peninjau)
- `npm.cmd run check`: 260 berkas JS/MJS lulus.
- `npm.cmd test`: 355/355 lulus, 0 gagal/skip.
- Modul belum dipanggil kode aplikasi; tidak ada perubahan perilaku server.

## Temuan

### R1. Sidik jari step-up hanya menolak key persis `password`
- Severity: Medium
- Category: keamanan / privasi kredensial
- Evidence: `backend/msa-authz.mjs` `operationFingerprint`, pemeriksaan `k.toLowerCase()!=='password'`
- Expected: ADR §12.6 — kata sandi tidak boleh ikut ke mana pun selain broker. Laporan 1C menyatakan field password ditolak, termasuk yang bersarang.
- Actual: `newPassword`, `currentPassword`, `passwordConfirm` diterima dan di-hash SHA-256 tanpa salt. Sidik jari disimpan bersama token; bila bocor, kata sandi pendek dapat ditebak offline.
- Reproduksi: `operationFingerprint('x',{newPassword:'f'})` mengembalikan hash (diverifikasi peninjau; `{password:'f'}` dilempar).
- Koreksi terkecil: tolak key yang cocok `/pass(word)?|secret|token/i` (atau minimal `/password/i`).
- Regression test: tambahkan `newPassword`, `currentPassword`, `passwordConfirm` dan varian bersarang ke daftar `assert.throws` yang ada.
- Confidence: tinggi.

### R2. Superadmin lolos untuk izin `planned`
- Severity: Low
- Category: konsistensi katalog
- Evidence: `evaluate`, `isSuper` diperiksa sebelum `status!=='active'`.
- Expected: izin `planned` belum punya aksi; sebaiknya ditolak untuk semua pihak sampai aktif.
- Actual: Superadmin mendapat `allowed:true` untuk `inventory:*`, `finance:*`, `rundown:*`; `checkRestore` dokumen inventaris/keuangan ikut lolos bagi Superadmin.
- Koreksi terkecil: tukar urutan dua baris (status aktif diperiksa sebelum Superadmin).
- Regression test: Superadmin + `inventory:*` → ditolak.
- Confidence: tinggi; dampak nyata nol sampai ada konsumen.

### R3. Pembatasan basi diabaikan (fail-open) — sesuai ADR, perlu keputusan
- Severity: Low (desain)
- Category: spesifikasi
- Evidence: `evaluate` memakai `live(s,actor,now)` untuk pembatasan; tes `revocation and reactivation ...` baris 60 mengharapkan pembatasan dengan `accountRevision` lama tidak berlaku.
- Analisis: ini sesuai ADR §12.3 (semua sumber terikat revisi). Risikonya muncul bila M2 memberikan ulang hak setelah reaktivasi tanpa menerbitkan ulang pembatasan: pembatasan lama diam-diam hilang.
- Usulan: untuk M2, pembatasan cukup terikat `uid` + status + masa berlaku (fail-closed), atau alur pemberian ulang wajib menampilkan pembatasan lama untuk diterbitkan ulang. Keputusan pengguna/ADR, bukan koreksi diam-diam.

## Yang sudah benar (dicek di kode, bukan hanya laporan)
- Tolak default; gabungan sumber OR; pembatasan menang kecuali Superadmin (ADR §2.2, K1).
- `students:private:read` dibatasi kategori `staff|supervisor|leader`, berlaku juga pada peran custom (§12.8).
- Delegasi satu tingkat: hak pemberi dihitung tanpa penugasan (`assignments:[]`); sumber pemberi harus masih aktif dan `validUntil` tidak melewati sumbernya (§12.2).
- Rantai leluhur dan `previous` diperiksa; salinan `organizationId` palsu ditolak (§12.4).
- Penjaga Superadmin menghitung model `a1` dan `new` bersama (§12.5).
- Token step-up: `consumed` harus eksplisit `false`, masa ≤120 detik, `issuedAt` masa depan ditolak (§12.6).
- Pemetaan M1 konservatif; PIC lama tidak mendapat read tanpa grant read (lihat keputusan D1 di bawah).

## Keputusan yang menunggu pengguna (dari laporan 1C, disetujui peninjau sebagai sikap default)
- **D1 PIC lama:** tetap seperti kode sekarang (PIC tanpa grant read tidak dapat membaca). ADR §12.1 diselaraskan dengan perilaku nyata, bukan sebaliknya.
- **D2 Superadmin A1:** tidak otomatis menjadi `platform-superadmin` baru; peralihan eksplisit di M2/M3.
- **D3 `team:read`:** belum ada di katalog §3; tetap tidak aktif sampai 2C.

## Penutup
1. Confirmed defects: R1 (Medium), R2 (Low).
2. Suspected defects: tidak ada.
3. Missing coverage: varian key kata sandi (R1); Superadmin × izin planned (R2).
4. Pertanyaan spesifikasi: R3, D1–D3.
5. Kesiapan integrasi: **SIAP DENGAN CATATAN** — R1 wajib diperbaiki sebelum M2 memasang step-up; R2 sebaiknya sekalian.

Penulis menjawab tiap temuan di bagian "Jawaban atas tinjauan" pada berkas statusnya.
