# P5-C langkah C1: Jadwal pelayanan di halaman Perangkat dan halaman Akun Admin (orkestrasi Claude)

Agen: Claude (orkestrator) + worker Claude Sonnet 5.5 lewat `delegate.mjs --to claude` (headless, 265 detik; worktree `abc-msa-wt/claude-p5c-c1`, branch `agent/claude-p5c-c1`; effort medium lewat variabel lingkungan, tidak diverifikasi) · Branch: development · Basis: cd32c41 (workspace saat integrasi: 48cdb90) · Tanggal: 2026-11-11
Status: PARTIAL, belum di-commit. Jadwal pelayanan berfungsi di halaman Perangkat. **Halaman Akun Admin belum dapat dibuka** (belum disajikan server; langkah C2). Produksi: NO-GO

## Pemetaan (orkestrator, read-only)
- `admin-calendar.js` mengelola jadwal pelayanan untuk pairing (`/api/admin/service-sessions` + `pairing-context`), model yang berbeda dari `msa-events` (Stage 9). Tidak digabung ke `msa-events`; dipasang di halaman Perangkat yang sudah disajikan untuk peran yang sama, sehingga tidak perlu perubahan server.
- `admin-accounts.js` mengelola akun Admin/PIC lama (`/api/admin/accounts`), khusus `superadmin` (`secure-admin.js:36-37`), berbeda dari `msa-users` (`/api/a1/accounts`). Dipindah ke halaman baru `msa-accounts`.

## Perubahan (workspace utama)
- `msa-devices.js`: impor `createAdminCalendar`; panel jadwal dirender di antara daftar perangkat dan cadangan; reset/muat mengikuti fase sesi; perutean `data-calendar` (reload, retry, edit, cancel), `data-calendar-field` dan submit `#admin-service-form`. Tambahan orkestrator: judul `<h2>Jadwal pelayanan</h2>` (panel lama tidak punya judul). Pengaman tombol Salin kode (48cdb90) dipasang ulang karena worker bekerja dari cd32c41.
- `msa-accounts.html` (baru, 4 baris), `msa-accounts.js` (baru, 34 baris): `createAdminClient` + `createAccountPanel`, `resumeMsaSession(()=>client.resumePortal())`; peran selain `superadmin` melihat "Izin Anda tidak mencakup pengelolaan akun Admin." dan panel tidak dimuat (penyembunyian tampilan; server tetap penegak); tautan "Pengelolaan pengguna MSA · Uji A1" bila `state.msaA1===true`.
- `ui/msa-admin.css`: selektor `body.msa-devices` yang dipakai bersama menjadi `:is(body.msa-devices,body.msa-accounts)`; tanpa aturan baru.

## Tinjauan orkestrator
- Metode panel yang dipanggil sama dengan `secure-admin.js` (dicocokkan lewat pencarian: `calendarPanel.cancel/choose/edit/load/phase/retry/save/view`, `accountPanel.click/input/load/phase/submit/view`). Urutan pernyataan tidak dibandingkan baris per baris.
- `msa-accounts.html` memakai `<main id="msa-devices">` (salinan halaman Perangkat) agar CSS bersama berlaku; id itu menyesatkan.
- `msa-accounts.html` tidak memuat `account-devices.css`; tata letak panel akun belum terbukti.

## Kontrak yang berubah
Baru: URL `/msa-accounts.html`, `/msa-accounts.js` (belum disajikan), `#accounts-root`. Hook panel lama (`#admin-calendar`, `#admin-service-form`, `data-calendar*`, `#admin-accounts`, `#account-form`, `data-account`, dst.) dipertahankan. Tidak ada perubahan pada berkas server, backend, atau tes.

## Kebutuhan integrasi (C2)
`admin-server.mjs`: sajikan `/msa-accounts.html` dan `/msa-accounts.js`. `backend/msa-portal-session.mjs`: modul `/msa-accounts.html` hanya untuk legacy `superadmin`. `msa-session.js`: entri nav. Tes kontrak dan browser. Brief disiapkan; worker atas pilihan pengguna: Antigravity dengan model `claude-sonnet-4-6`.

## Verifikasi aktual (workspace utama)
- `node tests/check.mjs` lulus (251 berkas); `npm.cmd test` **275/275**; `git diff --check` lulus.
- `node tests/msa-portal-browser.mjs` PASS (dua kali; yang kedua sesudah judul Jadwal pelayanan); `node tests/stage3.mjs --a1` PASS, `--a2-4a` PASS, `--stage9b2` PASS (run pertama terputus saat sesi berakhir, diulang).
- Tangkapan dilihat orkestrator: `msa-devices-390` (sebelum judul) dan `msa-devices-768` (sesudah): bagian Jadwal pelayanan berjudul, formulir Tambah jadwal, kartu "SDN Pacarkeling V · 2026-11-11" dengan "Ubah jadwal". Pemeriksaan `capture` (tanpa overflow, isian ≥16 px, tombol ≥44 px) lulus di 360/390/768/1365.
- Worker: `check` lulus; `npm.cmd test` 270/275 di worktree (kegagalan hook/Java/port); tanpa tes browser.
- Belum diuji: menyimpan atau mengubah jadwal dari halaman baru (tes browser tidak mengekliknya); halaman Akun di browser; `--stage8`, `--stage9a`, `--visual`, `auth-pilot-browser`; tes lama `admin-accounts-ui`.

## Serah terima
Claude selesai untuk C1. Path: empat berkas di atas dan laporan ini. Tidak ada commit, push, merge, atau deploy.

## Usulan commit
Summary: `feat(portal): jadwal pelayanan di halaman Perangkat dan halaman Akun Admin`
Description: Panel jadwal pelayanan lama dipasang di msa-devices dengan judul sendiri; msa-accounts baru memasang panel akun Admin lama untuk Superadmin di kerangka portal. Aturan bisnis, endpoint dan hook panel tidak berubah. msa-accounts belum disajikan server (langkah C2).
