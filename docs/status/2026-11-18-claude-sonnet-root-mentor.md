# Perbaikan probe/tes root Mentor setelah PWA lama dihapus

Agen: Claude (worker Sonnet) · Branch: development · Basis: development @ 64057fc · Tanggal: 2026-11-18
Status: IMPLEMENTED · Produksi: NO-GO

## Ringkasan
Sejak PWA Mentor lama dihapus, `server.mjs` mode Mentor mengembalikan 404 untuk `/`. Probe kesiapan launcher dan dua tes `local-demo.test.mjs` masih menunggu halaman root itu. Probe diarahkan ke `/msa-brand.js`; tes PWA usang `mentor-attendance-ui.mjs` dihapus karena sudah tercakup `msa-a2-3-ui.mjs`.

## Perubahan
- `local-demo.mjs` (`appsReady`) dan `local-service.mjs` (`probes.mentor`): `'/'` -> `'/msa-brand.js'`, status 200 dan header `x-abc-mode: paired-local-fictional-roster` tetap. Alasan: modul selalu disajikan mode Mentor (daftar `allowed`), tanpa syarat env `ABC_MSA_*` atau namespace `test-*` seperti `mentor-account.html`, jadi probe tetap berlaku pada launcher mode lama. Tidak ada halaman root baru.
- `tests/emulator/local-demo.test.mjs`: assertion lama `GET /` -> header mode + teks memuat origin API; baru: `GET /` = 404 (root memang tertutup), `GET /msa-brand.js` = 200 dengan header mode sama. Assertion keterkaitan origin API dilepas: `msa-brand.js` tidak memuat origin API, dan `mentor-account.html` hanya dilayani bila env mode akun aktif (tidak berlaku pada launcher demo lama). Keterkaitan origin API tetap diuji di `msa-a2-3-ui.mjs`/tes `server`.
- Dihapus `tests/emulator/mentor-attendance-ui.mjs` (menguji DOM PWA lama: `#pairing-root`, `.student-row`, modal). Cakupan pengganti: `tests/emulator/msa-a2-3-ui.mjs` (login akun Mentor, aktivasi perangkat, roster aman, simpan absensi, koreksi dengan riwayat `attendanceHistory`, offline, kedaluwarsa sesi) plus `tests/emulator/attendance.test.mjs` untuk API.
- `tests/stage3.mjs`: `mentor-attendance-ui.mjs` dikeluarkan dari daftar `browser` default.
- `tests/emulator/run.mjs`: mode `attendance-ui-test` dihapus. `package.json`: skrip `test:attendance-ui` dihapus. `README.md`: perintah `test:attendance-ui` diganti petunjuk ke `msa-a2-3-ui.mjs` dan `test:attendance`.

## Kontrak yang berubah (wajib, untuk agen lain)
- Probe kesiapan Mentor: `/` -> `/msa-brand.js` (header mode sama).
- Perintah `npm run test:attendance-ui` dan mode `run.mjs attendance-ui-test`: dihapus.
- Tidak ada perubahan `id`, `name`, `data-*`, endpoint, atau `server.mjs`.

## Kebutuhan integrasi (untuk integrator)
- Versi cache `sw.js`: tidak
- Modul baru di `server.mjs`: tidak
- Baris indeks `PROJECT_STATUS.md`: "Probe Mentor launcher memakai /msa-brand.js; tes attendance-ui PWA lama dihapus (dicakup msa-a2-3-ui)."

## Verifikasi aktual
- `npm.cmd run check`: 279 berkas lulus.
- `node --test tests/*.test.mjs`: 414/414 lulus.
- `node tests/stage3.mjs` penuh: EXIT 0, semua tahap PASS (integrasi, regresi Chrome 11/11, portal 2/2, cold recovery 2/2); launcher dan local-demo.test lulus.
- Catatan: `tests/emulator/mentor-pairing-ui.mjs` (skrip `test:pairing-ui`, `test:roster`) juga membuka `/` Mentor dan menunggu `#pairing-root`; sama usangnya, di luar lingkup dan tidak ada di stage3. Tidak diubah.

## Risiko dan pertanyaan terbuka
- `mentor-pairing-ui.mjs` perlu keputusan (hapus atau arahkan ulang).

## Serah terima
- Penulis tugas dan status giliran: selesai, diserahkan ke orkestrator.
- Baseline commit: 64057fc; path: `local-demo.mjs`, `local-service.mjs`, `tests/emulator/local-demo.test.mjs`, `tests/emulator/mentor-attendance-ui.mjs` (dihapus), `tests/emulator/run.mjs`, `tests/stage3.mjs`, `package.json`, `README.md`, laporan ini.
- Perubahan lokal milik tugas lain yang dipertahankan: semua berkas yang tercantum di larangan tugas.
- Pekerjaan tersisa: `mentor-pairing-ui.mjs`; bila stage3 gagal, lihat hasil.

## Usulan commit
Summary: fix(tests): arahkan probe Mentor ke msa-brand.js dan hapus tes absensi PWA lama
Description: Root Mentor 404 sejak PWA dihapus. Probe kesiapan launcher dan local-demo.test memakai /msa-brand.js; tes attendance-ui usang dihapus (dicakup msa-a2-3-ui).

## Verifikasi orkestrator (2026-11-18)
- Diff ditinjau: probe Mentor `/` -> `/msa-brand.js` di `local-demo.mjs` dan `local-service.mjs`; daftar browser `tests/stage3.mjs` kini 10 berkas `msa-*-ui.mjs`.
- `node tests/stage3.mjs --from-browser` dijalankan ulang orkestrator: regresi Chrome 11/11, portal 2/2, cold recovery 2/2, exit 0. ("2/2" di jawaban worker adalah hitungan tahap lain.)
- Belum ditangani: `tests/emulator/mentor-pairing-ui.mjs` (skrip `test:pairing-ui`, `test:roster`) masih menunggu `#pairing-root` PWA lama; tidak ikut stage3.

## Tindak lanjut: tes pairing PWA (worker Haiku, 2026-11-18)
- Dihapus `tests/emulator/mentor-pairing-ui.mjs` (menunggu `#pairing-root` PWA lama di Mentor `/`), mode `mentor-ui-test` di `tests/emulator/run.mjs`, skrip `test:pairing-ui`; `test:roster` kini hanya `roster-context.test.mjs`. README disesuaikan.
- Cakupan pengganti: aktivasi perangkat Mentor di `tests/emulator/msa-a2-3-ui.mjs`; API pairing di `tests/emulator/device-pairing.test.mjs`.
- Verifikasi orkestrator: `npm.cmd run check` 278 berkas; unit 414/414; `ABC_JAVA_TCP_FALLBACK=1 npm.cmd run test:roster` 2/2 (tanpa fallback emulator Firestore gagal start karena socket Java Windows, sesuai README).
