# Isian aman, jumlah tim di rekap, saringan sumber dana aset

Agent: Claude (dua subagent Claude menulis fitur rekap dan inventaris) · Branch: development · Base: development @ 91b186e · Date: 2026-12-28
Status: IMPLEMENTED · Production: NO-GO

## Summary
Temuan audit isian dan fokus dibetulkan di delapan halaman. Dua fitur kecil ditambahkan: jumlah anggota tim di Rekap riwayat dan saringan "Sumber dana" untuk unit aset per lokasi.

## Changes
Isian tidak hilang tanpa ditanya ("Buang isian?"):
- `account-recovery.js`: Muat ulang mempertahankan isian peninjau. Centang bukti hanya dipertahankan bila pengajuan belum berubah. Membuka pengajuan dari antrean bertanya dulu.
- `msa-core.js`: ganti organisasi bertanya dulu bila formulir program sudah diisi; organisasi semula tetap terpilih sampai dijawab.
- `msa-registration-ui.js`: cakupan (sekolah, kelompok, pelayanan) yang diubah juga dihitung sebagai isian.
- `msa-import.js`, `account-devices-ui.js`: tombol "Kembali"/"Batal" di dialog alasan ikut memakai penjaga isian bersama.
- `msa-reports.js`: bulan atau organisasi yang baru dipilih tidak kembali ke nilai lama saat laporan selesai dimuat.

Permintaan yang sedang dikirim:
- `msa-users.js`: dialog konfirmasi tetap terbuka sampai server menjawab. Dulu "Batal" menutupnya, padahal perubahan tetap berjalan.

Fokus bertahan sesudah layar digambar ulang:
- `msa-access.js` (saringan hasil), `msa-invitations.js` dan `msa-recap.js` ("Coba lagi"), `account-devices-ui.js` ("Muat ulang perangkat").

Fitur:
- `backend/msa-recap.mjs`, `msa-recap.js`: pelayanan yang dibuat di MSA kini menampilkan "N orang" (orang berbeda di tim dan divisi yang belum dicabut). Nama dan UID tidak dikirim.
- `msa-inventory.js`: chip "Sumber dana" dengan jumlah unit di lokasi yang dibuka, muncul bila ada dua sumber atau lebih. "Cetak label tag" mengikuti saringan.

## Kontrak yang berubah (mandatory, for other agents)
- API rekap: `teamCount` kini berisi angka untuk pelayanan yang dibuat di MSA (dulu `null`), juga di kolom ekspor "Jumlah tim". `team` tetap `null`. Lebih dari 6.000 penugasan dalam satu kelompok 30 pelayanan dijawab 409.
- `data-fund` baru di Inventaris. `data-close` baru di tombol batal dialog pembatalan impor dan pencabutan perangkat.

## Kebutuhan integrasi (for the integrator)
- New modules in `server.mjs`: no
- Proposed `PROJECT_STATUS.md` index line: Isian dan fokus di delapan halaman portal terjaga; rekap menampilkan jumlah tim; unit aset bisa disaring per sumber dana.

## Actual verification
- check 368 file ok, unit 513/513 (satu test baru).
- Chrome dengan server tiruan: rekap, impor, undangan. Chrome di emulator Firebase: akses, registrasi (A2.2), perangkat (A2.4a), pemulihan (A2.4b), organisasi (Tahap 8), rekap, laporan, inventaris. API rekap di emulator Firebase. Semua lulus.
- Portal (bagian auth, owner, pic), fokus portal dan akun pilot: lulus.
- Setiap langkah test baru untuk perbaikan terbukti gagal dengan kode lama.
- Emulator Android 15, 376 px, keyboard Gboard: koreksi absensi sampai final, `identity-review.html`, tab divisi di Penugasan, dialog "Ajukan pinjaman", serta tab Kelompok, Barang dan Evaluasi di Susunan acara. Tidak ada kolom yang tertutup. Chip "Sumber dana" dilihat di layar itu dengan jawaban server tiruan, karena flag unit aset mati di Mode Uji.
- Working tree memuat paket teks besar dari Codex saat diuji.
- Not tested: HP fisik, TalkBack, form tinjauan `account-recovery.html` dengan keyboard Android (antrean Mode Uji kosong), langkah impor sesudah langkah pertama di Android, ganti organisasi di Laporan saat jawaban tertunda, saringan yang kembali ke "Semua" saat lokasi lain dibuka.

## Risks and open questions
- Emulator Firestore tidak memaksa index gabungan. Query jumlah tim memakai bentuk yang sama dengan Volunteer dan Pelayanan (`resource.organizationId ==` dan `resource.id in`); index produksinya belum diperiksa.
- Sengaja dibiarkan: "Muat ulang" di absensi Mentor sesudah gagal simpan, dan "Muat ulang izin kelompok" yang mengosongkan pilihan.

## Serah terima
- Task author and turn status: Claude, selesai.
- Local changes of other tasks that are kept: `.claude/launch.json`; paket teks besar dari Codex (`msa-finance.js`, `ui/msa-{admin,finance,roles,volunteers}.css`, empat file test, `tests/fixtures/msa-large-text.mjs`, `docs/status/2026-12-27-codex-ui-teks-besar.md`); `screenshots/` untracked.

## For the reviewer
- Requested focus: `countTeams()` di `backend/msa-recap.mjs`.
