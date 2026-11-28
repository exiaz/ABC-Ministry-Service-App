# 2F-3 Rundown Master UI — Claude Sonnet, 28 November 2026

Status: selesai ditulis, belum di-commit. Cakupan: layar A, B1, B2, B3, C, D, F dari `docs/msa-plan/SPEC-2F-rundown.md`. Tidak ada perubahan backend.

## Berkas
- Baru: `msa-rundown.html`, `msa-rundown.js`, `ui/msa-rundown.css` (membuka `/msa-rundown.html?org={org}&event={eventId}`).
- `msa-events.js`: kartu A di detail pelayanan (`rundownCard`): "Lanjutkan Master" / "Buat susunan acara" dan "Versi terbit N". Kartu hanya tampil bila GET rundown memberi 200 atau 404.
- `admin-server.mjs`: tiga berkas baru masuk daftar aset.

## Perilaku
- Waktu, total, cek dan peringatan hanya dari respons server; setelah perubahan lokal angka tetap dari simpan terakhir dan diberi catatan.
- Simpan = full replace dengan `expectedRevision`; batas persiapan dikirim sebagai `prepUntilIndex` (butir baru belum punya ID). 409 revisi: isian dipertahankan, simpan dikunci, tombol "Muat ulang versi terbaru" (dengan konfirmasi). Offline, 403, dibatalkan punya keadaan sendiri.
- Terbit: peringatan tidak memblokir; alasan 5–300, centang konfirmasi. 403 atau izin `rundown:publish` tidak ada di profil: "Penerbitan hanya untuk pengguna berwenang". Riwayat: Lihat dan Pulihkan versi ini.
- Seret butir tidak dibuat (opsional); tombol Naik/Turun ada.

## Kontrak yang berubah
- ID/hook baru: `#rundown-root`, `#rdn-h1`, `#rdn-panel`, `#rdn-tab-{rundown|groups|supplies|evaluation}`, `#rdn-prep`, `#rdn-savebar`, `#rdn-dirty`, `#rdn-copy`, `#rdn-src`, `#rdn-keep`, `#rdn-pub-reason`, `#event-rundown` (kartu A); `data-act`, `data-key`, `data-k`, `data-tab`, `data-list`, `data-field`.
- Tidak ada perubahan kontrak API, route atau id yang sudah ada.

## Kebutuhan integrasi
- `/msa-rundown.html` belum ada di daftar modul profil sesi (`backend/msa-access.mjs`, di luar lingkup). Halaman memakai `resumeMsaSession(start,{onDenied:start})` agar tetap memuat dan server memutuskan akses. Akibat: pemeriksaan ulang saat fokus dan timer kedaluwarsa dari `msa-session.js` tidak terpasang di halaman ini. Perbaikan: tambahkan entri modul tersembunyi untuk `rundown:edit`.
- Tes emulator dan Chrome resmi: 2F-5.

## Verifikasi
- `npm.cmd run check`: lulus (289 berkas).
- `npm.cmd test`: hanya 4 kegagalan yang sudah diketahui di `tests/collab-hooks.test.mjs`.
- Cek browser sementara (Playwright, API tiruan memakai `sanitizeDraft`/`computeRundown` asli, data fiktif; skrip di luar repo): buat kosong, B1 360 px, simpan, lewati, Naik/Turun, lembar butir, sisipkan, konflik 409 + muat ulang, tab kelompok, terbit, riwayat + lihat, template, B2 1365 px dalam wilayah gulir berlabel. Tanpa overflow horizontal dan tanpa target <48 px (kecuali kotak centang) pada 360 px. Hanya galat konsol: respons 409 yang disengaja.

## Serah terima
Orchestrator: tinjau diff, putuskan entri modul profil, commit. Belum diuji: izin sungguhan di emulator, kontras warna diukur, pembacaan layar.
