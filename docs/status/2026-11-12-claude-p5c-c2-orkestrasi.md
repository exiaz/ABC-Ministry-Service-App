# P5-C langkah C2: penyajian halaman Akun Admin untuk Superadmin (orkestrasi Claude)

Agen: Claude (orkestrator) + worker Antigravity (`agy` 1.5.4, model `claude-sonnet-4-6`, headless, tanpa shell, 382 detik; worktree `abc-msa-wt/agy-p5c-c2`, branch `agent/agy-p5c-c2`) · Branch: development · Basis: 9ac2458 · Tanggal: 2026-11-12
Status: IMPLEMENTED, belum di-commit. Halaman `/msa-accounts.html` kini disajikan dan hanya muncul untuk legacy `superadmin`. Tampilan panel akun perlu dirapikan (lihat "Catatan visual"). Produksi: NO-GO

## Perubahan (workspace utama)
- `admin-server.mjs` (worker): `assets.set('/msa-accounts.html',…)` dan `assets.set('/msa-accounts.js',…)`, pola sama dengan `msa-devices`.
- `backend/msa-portal-session.mjs:45` (worker): `if(legacy.kind==='ok'&&legacy.role==='superadmin')modules.push({href:'/msa-accounts.html',label:'Akun Admin'})`. Nilai peran dicocokkan orkestrator: hanya `superadmin` dan `pic` yang sah (`backend/admin-accounts.mjs:18`); `legacy.role` sudah dipakai untuk peran sesi di baris 46. Cabang dan modul lain tidak berubah.
- `msa-session.js` (worker): ikon `users` dan penempatan di grup "Pengelolaan".
- `tests/msa-portal.test.mjs` (worker): tes baru "Accounts portal…" (200 untuk dua berkas; modul untuk superadmin; tidak untuk `pic`/`admin`/tanpa admission); tes Devices disesuaikan (superadmin tiga modul, non-superadmin dua).
- `tests/msa-portal-browser.mjs` (worker + orkestrator): lihat bawah.

## Kontrak yang berubah
Baru: modul portal `/msa-accounts.html` ("Akun Admin") khusus legacy `superadmin`; URL `/msa-accounts.html` dan `/msa-accounts.js` disajikan `admin-server.mjs`.
Assertion lama → baru (`tests/msa-portal-browser.mjs`):
1. Jumlah `#msa-navigation .msa-nav-group a` **8 → 9** (akibat modul baru; worker).
2. Pemeriksaan "tidak ada formulir masuk terlihat" di `verifyDestination`: `count(input[type=password]:visible,input[type=email]:visible) == 0` → `== count(#account-form input[type=password]:visible,#account-form input[type=email]:visible)`. Alasan: `#account-form` (pembuatan akun Admin) memang berisi email dan kata sandi; isian serupa di luar formulir itu tetap membuat tes gagal (orkestrator).
3. Penantian halaman Akun: `waitForSelector('#accounts-root')` → `waitForSelector('#admin-accounts[data-state=ready]')` di dua tempat, dan `['/msa-accounts.html','#accounts-root']` → `'#admin-accounts'` pada daftar rute sesi. Alasan: `#accounts-root` ada di HTML statis sejak detik pertama, sehingga tes lulus dan tangkapan hanya memuat "Memeriksa sesi MSA…" (orkestrator).
Langkah baru: membuka `/msa-accounts.html` dan memotret `msa-accounts` (360/390/768/1365, dengan pemeriksaan overflow, isian ≥16 px, tombol ≥44 px).

## Verifikasi aktual (workspace utama)
- `node tests/check.mjs` lulus (251 berkas); `npm.cmd test` **276/276**; `git diff --check` lulus.
- `node tests/stage3.mjs --a1`, `--a2-4a`, `--stage9b2` PASS (dijalankan dengan tes browser versi worker; `--a1`/`--a2-4a`/`--stage9b2` tidak mengikutkan `tests/msa-portal-browser.mjs`).
- `node tests/msa-portal-browser.mjs`: dengan penantian versi worker PASS tetapi tidak bermakna; dengan penantian benar run 1 **FAIL** (`:157`, 2 !== 0, formulir akun, diperbaiki), run 2 **FAIL** (`:143` timeout `#admin-devices[data-state=ready]` di halaman Perangkat, yang lulus pada run-run sebelumnya), run 3 **PASS** tanpa perubahan. Kegagalan run 2 diperlakukan tidak menetap; penyebabnya tidak ditelusuri. Kegagalan tidak menetap lain hari ini: `--a2-3` (P4a), `--a2-4b` (P4d).
- Tangkapan dilihat orkestrator: `msa-accounts-390` dan `msa-accounts-1365` sesudah panel benar-benar dimuat (superadmin: formulir "Buat akun Admin", daftar "Akun terdaftar", tautan Uji A1). Tangkapan lama (sebelum perbaikan penantian) hanya berisi "Memeriksa sesi MSA…".
- Tidak dijalankan: membuat atau mengubah akun dari halaman baru (tes tidak mengekliknya); akun non-superadmin membuka halaman langsung di browser (tercakup tes kontrak, bukan browser); `--stage8`, `--stage9a`, `--visual`; tes lama `admin-accounts-ui`. Belum diuji: Safari/iOS, screen reader, perangkat fisik.

## Catatan visual awal (sudah dirapikan, lihat Lanjutan)
- Judul "Akun Admin" tampil dua kali (judul halaman dan judul panel lama).
- Kotak centang dan radio dari panel lama tampil sebagai lingkaran besar dengan label bergeser ke bawah; judul `fieldset` ("Detail akun", "Tindakan yang diizinkan") kecil dan tanpa penekanan. `msa-accounts.html` tidak memuat `account-devices.css`, dan aturan khusus panel akun tidak ada.
- Daftar kelompok ("Hosea" + "Kak Mentor Fiktif") menempel tanpa jarak.
- Sidebar oval di 1365 px adalah artefak transisi tes (lihat P4b).

## Kebutuhan integrasi
- P5-E (cutover): `/username.html` dan modul "Admin, aktivasi & perangkat" kini berdampingan dengan "Perangkat & kode" dan "Akun Admin". Fungsi Admin lama yang belum punya padanan setelah C1/C2: dasbor data (lima tab placeholder dipensiunkan, keputusan Fase D); ekspor XLSX di tab Ringkasan perlu dipastikan.
- Worktree agen yang menunggu izin penghapusan bertambah: `agy-p5c-c2`, `claude-p5c-c1`, `codex-p5b-b2`, `claude-p5b-b1`, `claude-p5b-perangkat-kode`, dan yang lebih lama.

## Serah terima
Claude selesai untuk C2. Path: enam berkas di atas dan laporan ini. Tidak ada commit, push, merge, atau deploy.

## Usulan commit
Summary: `feat(portal): sajikan halaman Akun Admin hanya untuk Superadmin`
Description: admin-server menyajikan msa-accounts, modul portal Akun Admin hanya untuk legacy superadmin, entri navigasi, tes kontrak untuk peran lain dan tes browser yang kini menunggu panel akun benar-benar dimuat. Dua assertion tes diubah dan dicatat di laporan. Jalur lama tetap hidup sampai cutover.

## Lanjutan 2026-11-12: perapian tampilan panel Akun (Antigravity, `claude-sonnet-4-6`, 148 detik)
Pilihan pengguna: Antigravity dengan model Sonnet 4.6. Worktree `abc-msa-wt/agy-p5c-css`, headless tanpa tes.
- `ui/msa-admin.css`: +24 baris berprefiks `body.msa-accounts`, hanya token: kepala panel, `legend`/judul formulir 20 px tebal, jarak 24 px antar bagian, `.account-option` baris kapsul abu ≥48 px dengan kotak centang native 24 px `accent-color:var(--primary)`, nama kelompok dan mentor/pengganti disusun vertikal, `.account-row` kartu abu radius 40, umpan balik dan galat.
- `msa-accounts.html`: `<h1>Akun Admin</h1>` dihapus (judul panel dari `admin-accounts.js` menjadi satu-satunya judul). Tidak ada `id`, `name`, `data-*`, ARIA, atau teks tes yang berubah.
- Verifikasi orkestrator: `node tests/check.mjs` lulus; `node tests/msa-portal-browser.mjs` PASS; tangkapan `msa-accounts-390` dilihat: judul tunggal, centang merah 24 px dengan label sebaris, judul bagian jelas, "Hosea / Kak Mentor Fiktif" terpisah, daftar akun berupa kartu abu.
- **Sisa:** halaman kini tidak punya `<h1>`. Alasan worker (menyembunyikan judul panel merusak `aria-labelledby`) keliru karena `aria-labelledby` tetap membaca elemen tersembunyi; perbaikan yang lebih tepat adalah mempertahankan `<h1>` dan menyembunyikan judul panel dengan teknik hanya-pembaca-layar. Belum dikerjakan, menunggu pilihan pengguna atas pengerjanya. Belum dilihat: 360/768/1365 px sesudah perapian.

## Lanjutan 2026-11-12: `<h1>` dipulihkan (Antigravity `claude-sonnet-4-6`, 77 detik)
Pilihan pengguna. `msa-accounts.html`: `<h1>Akun Admin</h1>` kembali sebagai elemen pertama `<header>`. `ui/msa-admin.css`: satu aturan `body.msa-accounts #account-panel-title` dengan teknik hanya-pembaca-layar (bukan `display:none`), sehingga `aria-labelledby="account-panel-title"` tetap menghasilkan nama aksesibel. Tidak ada `id`, `name`, `data-*`, ARIA atau teks tes yang berubah.
Verifikasi orkestrator: `node tests/check.mjs` lulus; `node tests/msa-portal-browser.mjs` PASS; tangkapan `msa-accounts-390` dan `-768` dilihat: satu judul `h1`, deskripsi, tombol "Muat ulang akun" dan pesan info tampil tanpa tumpang tindih; di 768 px tombol "Muat ulang akun" sejajar dengan teks deskripsi. Belum dilihat: 360 dan 1365 px; belum diperiksa dengan pembaca layar bahwa nama panel terbaca.
Sisa tampilan kecil: di 390 px nama sesi "SDN Pacarkeling V · 2026-11-12" terbungkus di tengah tanggal, dan ada ruang kosong di bawah judul bagian formulir.
