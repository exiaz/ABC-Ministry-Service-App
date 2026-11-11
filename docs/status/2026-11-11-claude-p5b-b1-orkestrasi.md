# P5-B langkah B1: halaman Perangkat & kode (orkestrasi Claude)

Agen: Claude (orkestrator) + worker Claude Sonnet 5.5 lewat `delegate.mjs --to claude` (headless, 320 detik; worktree `abc-msa-wt/claude-p5b-b1`, branch `agent/claude-p5b-b1`; effort medium disetel lewat variabel lingkungan dan tidak diverifikasi) · Branch: development · Basis: e81c940 + perbaikan P7 lokal belum di-commit · Tanggal: 2026-11-11
Status: PARTIAL, belum di-commit. **Halaman belum dapat dibuka**: belum disajikan server dan belum terdaftar sebagai modul portal (langkah B2). Tampilan belum pernah dilihat di browser. Produksi: NO-GO

## Ringkasan
`msa-devices.html` dan `msa-devices.js` baru memasang klien dan panel Admin lama (`createAdminClient`, `createAdminDevices` termasuk aktivasi, `createBackupPanel`) di dalam kerangka portal, dengan gaya Pil lewat `ui/msa-admin.css`. Aturan bisnis, endpoint, dan hook DOM panel lama tidak disalin atau diubah. Halaman lama `admin.html` tetap berfungsi seperti semula.

## Riwayat worker
1. Run pertama lewat Agent tool (Sonnet): **tidak menghasilkan berkas**. Hook `collab-guard` menolak penulisan berkas baru ke worktree dengan `FOREIGN_WORKSPACE` karena subagen mewarisi cwd sesi orkestrator (workspace utama). Worker tidak mengakali hook. Biaya ±204 ribu token tanpa keluaran; rancangan dan temuannya dipakai untuk brief run kedua.
2. Run kedua lewat `delegate.mjs --to claude` (cwd = worktree): berhasil. Mode headless hanya mengizinkan `check` dan tes unit, jadi tidak ada harness atau tangkapan.
Pelajaran: worker yang membuat berkas baru di worktree harus dijalankan lewat `delegate.mjs`, bukan Agent tool. (Di P4b Agent tool berhasil; perbedaannya belum dipastikan.)

## Perubahan (workspace utama)
- `msa-devices.html` (baru, 6 baris): `body.msa-devices ui-root ui-admin`, judul, `#devices-status`, `#devices-root`, `<dialog id="admin-device-dialog">`.
- `msa-devices.js` (baru, 69 baris): render per fase klien; perutean `submit`/`click`/`change` ke metode panel; lembar konfirmasi; verifikasi sesi berkala; `resumeMsaSession(()=>client.resumePortal())`.
- `ui/msa-admin.css`: +30 baris berprefiks `body.msa-devices` (panel, kotak info/peringatan, badge bertanda, kode besar `tabular-nums`, lembar bawah ≤640 px dengan Batal : aksi merah = 1 : 1,4).

## Tinjauan orkestrator
- Dicocokkan dengan `secure-admin.js` lewat pencarian teks: judul dan tombol tiga konfirmasi ("Cabut akses perangkat?", "Batalkan kode aktivasi?", "Cabut kode aktivasi?"), `revoke(id,true)`, `cancelCode(true)`, kondisi peran `['superadmin','pic']`, status kode yang boleh dicabut, `preserveIntent`, interval 45000 ms dan `expireCode` semuanya ada padanannya di berkas lama. Perbandingan baris per baris atas urutan pernyataan **tidak** dilakukan.
- Tidak ada kode login, penyimpanan token, atau pemeriksaan izin baru.
- **Tambahan terhadap alur lama:** tombol "Salin kode" (`navigator.clipboard.writeText`) untuk kode pairing/aktivasi sekali pakai. Diminta brief; menyalin rahasia ke papan klip perlu dinilai Codex di B2.

## Kontrak yang berubah
Tidak ada pada berkas yang sudah ada. Baru: URL `/msa-devices.html` (belum disajikan), `#msa-devices`, `#devices-status`, `#devices-root`, `[data-copy]`. Hook panel lama (`#admin-devices`, `#device-issue-form`, `data-device*`, `#admin-activation`, `data-activation*`, `#admin-backup`, `#backup-form`, `data-backup*`, `#admin-device-dialog`, `#device-confirm`, `#device-confirm-cancel`) dipertahankan apa adanya.

## Jawaban per kriteria
1. Halaman memakai kerangka `msa-session` dan endpoint yang sama: selesai lewat impor modul lama (belum terbukti di runtime).
2. Pencabutan perangkat sebagai lembar bawah, Escape menutup, fokus kembali: dibuat; **kolom alasan tidak dibuat** karena alur lama mengirim `{}` (kriteria di prompt keliru).
3. Kode besar `tabular-nums`, masa berlaku, tombol salin, status berikon: dibuat.
4. Keadaan kosong/memuat/galat/tanpa izin: memakai teks klien dan panel lama.
5. 360/390/768/1365 tanpa overflow: **belum diuji**.

## Kebutuhan integrasi (B2, Codex)
- `admin-server.mjs`: sajikan `/msa-devices.html` dan `/msa-devices.js` dengan header keamanan yang sama, dan suntikkan `data-msa-portal="true"` seperti halaman portal lain. Tanpa itu halaman berhenti di "Memeriksa sesi MSA…".
- `backend/msa-portal-session.mjs`: entri modul `/msa-devices.html` hanya untuk izin yang sudah mengatur endpoint perangkat (`resumeMsaSession` mengalihkan ke `/` bila path tidak ada di `profile.modules`).
- `msa-session.js`: ikon di `navIcons` dan penempatan grup nav.
- `server.mjs`: daftar modul bila diperlukan.
- Tes: buat kode, cabut perangkat, akun tanpa izin mendapat 403 dan tidak melihat modul; nilai tombol "Salin kode".
- Sisa di modul lama: pencabutan cadangan memakai `prompt()`/`confirm()` bawaan di `admin-backup.js`; panel menggambar ulang seluruh isi saat state berubah sehingga isian alasan cadangan hilang (sama dengan halaman lama).

## Verifikasi aktual (workspace utama)
- `node tests/check.mjs` lulus (250 berkas); `npm.cmd test` **274/274**; `git diff --check` lulus.
- Worker melaporkan 5 tes unit gagal di worktree (hook kolaborasi, port, Java); tidak terulang di workspace utama.
- Tidak dijalankan: seluruh suite emulator/browser (halaman baru tidak disajikan; berkas lain tidak berubah selain +30 baris CSS berprefiks `body.msa-devices`).
- Belum diuji: halaman di browser pada lebar apa pun, dialog, Escape/fokus, tombol salin, keadaan 401/403, data terburuk; Safari/iOS, screen reader, perangkat fisik.

## Serah terima
Claude selesai untuk B1. Baseline e81c940. Path: `msa-devices.html`, `msa-devices.js`, `ui/msa-admin.css`, laporan ini. Perubahan lokal lain yang belum di-commit: perbaikan audit P7 (`msa-intake.css`, `msa-shell.css`, `msa-users.js`, `msa-visual.css`, laporan P7). Tidak ada commit, push, merge, atau deploy.

## Usulan commit
Summary: `feat(ui): halaman Perangkat dan kode di portal (belum disajikan)`
Description: msa-devices.html dan msa-devices.js memasang panel perangkat, aktivasi dan cadangan lama di kerangka portal dengan gaya Pil. Aturan bisnis, endpoint dan hook panel tidak berubah. Halaman belum disajikan server dan belum terdaftar sebagai modul; itu langkah B2.
