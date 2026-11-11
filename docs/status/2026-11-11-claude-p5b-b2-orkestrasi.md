# P5-B langkah B2: penyajian, modul portal dan tes halaman Perangkat (orkestrasi Claude)

Agen: Claude (orkestrator) + worker Codex (`delegate.mjs --to codex --mode write`, sandbox workspace-write, 472 detik; model/effort mengikuti konfigurasi CLI pengguna, tidak diverifikasi; worktree `abc-msa-wt/codex-p5b-b2`, branch `agent/codex-p5b-b2`) · Branch: development · Basis: 6f4df11 · Tanggal: 2026-11-11
Status: IMPLEMENTED, belum di-commit. Halaman `/msa-devices.html` kini dapat dibuka dari portal oleh akun berwenang. Jalur lama (`/username.html`, `admin.html`) tetap hidup. Produksi: NO-GO

## Ringkasan
Codex menambah penyajian dua berkas, entri modul portal dengan syarat otorisasi yang sama dengan modul lama, entri navigasi, satu tes kontrak, dan perluasan tes browser portal. Orkestrator memperbaiki satu cacat pada tes baru, menambah tangkapan halaman Perangkat ke tes yang sama, dan memperbaiki tampilan tombol nonaktif di kartu abu. Diff akhir: 6 berkas, 81 baris tambah, 6 hapus.

## Perubahan (workspace utama)
- `admin-server.mjs` (Codex): `assets.set('/msa-devices.html',…)` dan `assets.set('/msa-devices.js',…)`. Penanda `data-msa-portal="true"` dan header keamanan sudah diberikan server ke semua HTML pada mode portal (`admin-server.mjs:92`), tanpa kode baru.
- `backend/msa-portal-session.mjs:44` (Codex): modul `{href:'/msa-devices.html',label:'Perangkat & kode'}` ditambahkan pada cabang yang sama dengan `/username.html` (`legacy.kind==='ok'`). Tidak ada pelonggaran.
- `msa-session.js` (Codex): ikon `list-checks` untuk `/msa-devices.html` dan penempatan di grup "Pengelolaan".
- `tests/msa-portal.test.mjs` (Codex): tes baru "Devices portal serves the protected shell assets and grants its module only to legacy-authorized accounts".
- `tests/msa-portal-browser.mjs` (Codex + orkestrator): lihat "Kontrak yang berubah".
- `ui/msa-admin.css` (orkestrator): tombol nonaktif di dalam `form`/`article`/`fieldset`/`section.panel` memakai `var(--line)`, karena `--disabled-bg` sama dengan latar kartu abu sehingga tombol tampak seperti teks biasa. Berlaku untuk semua halaman `body.ui-admin`.

## Kontrak yang berubah
- Baru: modul portal `/msa-devices.html` ("Perangkat & kode") untuk akun dengan admission legacy; URL `/msa-devices.html` dan `/msa-devices.js` disajikan `admin-server.mjs`.
- Assertion lama → baru (`tests/msa-portal-browser.mjs`): jumlah `#msa-navigation .msa-nav-group a` **7 → 8** (akibat modul baru; diubah Codex).
- Tambahan Codex di tes browser: membuka `/msa-devices.html`, menerbitkan kode aktivasi (201), menebusnya menjadi perangkat lewat fixture, membatalkan lalu mengonfirmasi pencabutan (200, body `{}`, status Firestore `revoked`), memastikan body beralasan ditolak 400, akun pribadi tanpa admission mendapat 401 pada tiga endpoint dan dialihkan ke `/` tanpa modul, dan pencabutan kedua 403.
- Perubahan orkestrator di tes yang sama: (1) `await page.reload()` setelah `POST /api/portal/logout` sebelum masuk ulang, karena `page.goto(origin+'/#masuk')` dari `/` hanya mengganti hash dan halaman tetap mengira sesi aktif (penyebab kegagalan run pertama, baris 129); (2) `await capture('msa-devices')` setelah halaman Perangkat siap, yang memotret 360/390/768/1365 dan memeriksa overflow, isian ≥16 px, serta tombol/tautan ≥44 px.

## Penilaian tombol "Salin kode"
Codex: boleh dipertahankan; papan klip dapat menyimpan rahasia, dan perlu pengaman bila API clipboard tidak tersedia. Status sekarang: `msa-devices.js` sudah menangani penolakan `writeText` (pesan "Kode belum dapat disalin…"), tetapi tidak memeriksa keberadaan `navigator.clipboard` sebelum memanggilnya. **Belum diperbaiki**; keputusan pertahankan/hapus ada pada pengguna.

## Verifikasi aktual (workspace utama, sesudah semua perubahan)
- `node tests/check.mjs` lulus (250 berkas); `npm.cmd test` **275/275**; `git diff --check` lulus.
- `node tests/msa-portal-browser.mjs`: run pertama **FAIL** (cacat tes, di atas); sesudah perbaikan PASS tiga kali, termasuk dengan `capture('msa-devices')`.
- `node tests/stage3.mjs --a1` PASS, `--a2-4a` PASS (dua kali), `--stage9b1` PASS, `--stage9b2` PASS (dua kali).
- Tangkapan dilihat orkestrator: `msa-devices-390` (sebelum dan sesudah perbaikan tombol nonaktif) dan `msa-devices-1365`.
- Worker: `check` lulus; tes terarah 21/21; `npm.cmd test` 270/275 di sandbox (kegagalan lingkungan); emulator/Chrome berhenti pada prasyarat worktree.
- Tidak dijalankan: `--stage8`, `--stage9a`, `--a2-*` lainnya, `--visual`, `auth-pilot-browser`, tes device-management lama (`tests/emulator/device-management-ui.mjs`) yang menguji halaman lama. Belum diuji: dialog pencabutan di layar, Escape/fokus kembali, tombol salin, keadaan 401/403 di layar, data terburuk; Safari/iOS, screen reader, perangkat fisik.

## Sisa yang diketahui
- Dua bagian penerbitan berurutan ("Terbitkan kode aktivasi" lalu "Kode aktivasi 48 jam") berasal dari struktur modul lama; terasa berulang.
- Ikon modul sama dengan "Kesiapan migrasi" (`list-checks`); sprite tidak punya ikon perangkat.
- Pencabutan cadangan masih memakai `prompt()`/`confirm()` bawaan di `admin-backup.js`.
- Tangkapan `msa-portal-browser` diambil saat transisi 180 ms (sidebar oval di 1365 px).

## Kebutuhan integrasi
- P5-C (akun & kalender) lalu P5-E (cutover). Cutover perlu memutuskan nasib `/username.html` dan modul "Admin, aktivasi & perangkat" yang kini berdampingan dengan "Perangkat & kode".
- Worktree `codex-p5b-b2`, `claude-p5b-b1`, `claude-p5b-perangkat-kode` dan worktree stage sebelumnya menunggu izin penghapusan.

## Serah terima
Claude selesai untuk P5-B. Baseline 6f4df11. Path: enam berkas di atas dan laporan ini. Tidak ada commit, push, merge, atau deploy.

## Usulan commit
Summary: `feat(portal): sajikan halaman Perangkat & kode untuk akun berwenang`
Description: admin-server menyajikan msa-devices, modul portal Perangkat & kode hanya untuk akun dengan admission legacy yang sama dengan modul lama, entri navigasi, tes kontrak baru dan tes browser penerbitan kode, pencabutan, serta penolakan akun tanpa izin. Tombol nonaktif di kartu abu kini terlihat. Jalur lama tetap hidup sampai cutover.

## Lanjutan 2026-11-11: pengaman tombol Salin kode
Keputusan pengguna: pertahankan dengan pengaman. `msa-devices.js` kini hanya menambahkan tombol "Salin kode" bila `navigator.clipboard?.writeText` tersedia (konteks aman, browser mendukung); penolakan `writeText` tetap ditangani dengan pesan "Kode belum dapat disalin…". Verifikasi: `node tests/check.mjs` lulus; `node tests/msa-portal-browser.mjs` PASS (tes tidak mengeklik tombol salin; perilaku tombol belum dicoba di browser).
