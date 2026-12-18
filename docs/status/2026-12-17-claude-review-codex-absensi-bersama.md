# Review hasil Codex dan absensi kantor bersama

Claude · 17 Desember 2026 · branch `development`

## Keputusan

Pengguna mengonfirmasi bahwa ABC Movement dan Yayasan berbagi satu penyimpanan absensi kantor. Ini keputusan pengguna, bukan inisiatif agent. Penyimpanan bersama mencakup catatan harian, izin, titik kantor, tinjauan, pengecualian dan koordinat mentah. Izin tetap diperiksa pada organisasi yang diminta.

## Perubahan

- **Konfigurasi, bukan kode:** `backend/msa-office-attendance.mjs` tidak lagi menulis ID organisasi fiktif secara langsung. Pasangan organisasi sekarang dibaca dari `ABC_MSA_SHARED_OFFICES` dengan format `anggota:induk,...`.
  - Jika env kosong, setiap organisasi terpisah.
  - Jika format tidak valid, server menolak dengan HTTP 503 (fail closed).
- **Ringkasan bulanan:** nilai `sharedOffice` sekarang benar untuk kedua organisasi dalam pasangan.
- **Pilot:** `local-auth-pilot.mjs` mengisi `ABC_MSA_SHARED_OFFICES=fictional-yayasan-abc:fictional-abc-movement`, hanya pada mode unified.
- **Tes isolasi dikembalikan:** `tests/emulator/msa-office-attendance.test.mjs` sekarang menguji tiga hal:
  - pembagian data saat env aktif;
  - HTTP 503 untuk konfigurasi tidak valid;
  - isolasi organisasi saat env kosong: daftar kosong dan slot harian terpisah.
- **Tes lain:**
  - `tests/emulator/msa-reports-ui.mjs` sekarang mengisi env yang sama.
  - `tests/auth-pilot.test.mjs` memeriksa bahwa env tersebut hanya terisi di pilot unified.

## Validasi

- `npm.cmd run check`: 355 file lulus.
- `npm.cmd test`: 469/469 lulus.
- Tes emulator `msa-office-attendance.test.mjs`, `msa-reports-ui.mjs` dan `msa-office-ui.mjs` lulus 3/3 (`--test-timeout=280000`). Tes berjalan pada emulator pilot yang sedang aktif, dengan namespace `test-*` terpisah.
- Hasil review commit Codex `20537de`…`1362066`: check dan unit lulus di HEAD sebelum perubahan ini.

## Kontrak yang berubah

- Env baru `ABC_MSA_SHARED_OFFICES`. Deployment di luar pilot tidak berbagi data selama env ini tidak diisi.

## Kebutuhan integrasi

- Pilot yang sedang berjalan masih memakai kode lama, tetapi perilakunya sama. Kode baru aktif setelah restart.
- `tests/msa-portal-browser.mjs` belum dijalankan karena port pilot sedang dipakai.

## Serah terima

- **Catatan review Codex:**
  - CSP `msa-office.html` sekarang mengizinkan `tile.openstreetmap.org`. Ini bertentangan dengan catatan Codex "Tidak ada perubahan kebijakan CSP".
  - Di dialog check-in, fokus jatuh ke judul, bukan ke tombol.
- **Sebelum produksi:** tinjau kewenangan lintas organisasi, retensi koordinat dan migrasi data.

## Lanjutan: tes portal dan kecepatan sesi

- **Penyebab `tests/msa-portal-browser.mjs` gagal:** commit `e3024bf` menyalakan otorisasi M3 di pilot, sehingga empat ekspektasi tes menjadi usang.
  - Menu Superadmin sekarang 14 link (sebelumnya 10). Tes kini memeriksa daftar link yang persis, bukan jumlahnya.
  - Rute admin lama untuk sesi pribadi sekarang menolak dengan `403 organization-revoked` (sebelumnya 401).
  - Sheet Kelola ditutup dengan mengetuk scrim (sebelumnya klik `#portal-eyebrow`).
  - Eyebrow PIC disembunyikan (sebelumnya "Admin").
- **Kecepatan:** `/api/portal/session` butuh sekitar 2 s per halaman, dan rute admin 1–7 s.
  - Sumbernya `backend/msa-access.mjs` `profile()`, yang membaca organisasi satu per satu.
  - Perbaikan: snapshot dasar dan event dibaca paralel, dan semua organisasi diproses dengan `Promise.all`. Urutan dan logika izin tidak berubah.
  - Review Codex (hanya baca): aman untuk transaksi yang hanya membaca. Catatan: jika beberapa organisasi gagal bersamaan, pesan error mengikuti kegagalan pertama, tetapi panggilan tetap gagal.
- **Validasi:**
  - `npm.cmd run check` lulus untuk 355 file.
  - `npm.cmd test` lulus 469/469.
  - Lima tes emulator (`msa-authz-acceptance`, `msa-assignments`, `msa-program-pic`, `msa-roles`, `msa-inventory-locations`) lulus 18/18.
- **Belum selesai:** tes portal-browser masih lebih dari 5 menit.
  - Perbaikan ini menghemat sekitar 14% waktu.
  - Tes dihentikan saat mencapai `/msa-devices.html` di audit navigasi Superadmin.
  - Tes ini perlu dipecah atau sesi perlu dipercepat lebih lanjut. Belum di-push.

## Lanjutan: verifikasi sesi dobel

- **Ukuran:** satu `/api/portal/session` memanggil 55× `a1.authorize` dan 28× legacy `authorize`, karena setiap modul memanggil `actor.check()` di setiap transaksi. Totalnya 1,85 s.
- **Perubahan di `backend/msa-portal-session.mjs` `describe()`:**
  - Probe menu yang hanya membaca berbagi satu `check()` per request.
  - `a.check()` akhir dan `profile()` tetap memverifikasi ulang tanpa cache.
  - Probe, legacy `authorize` dan `profile()` dijalankan bersamaan.
  - Error dari `profile()` baru dilaporkan setelah pemeriksaan akhir, jadi sesi yang dicabut tetap mendapat 401.
- **Hasil:** 20 panggilan autentikasi, 0,67 s per request. Diukur dengan harness sementara di emulator memakai data fiktif.
- **Review Codex (hanya baca):** dua temuan, keduanya sudah diperbaiki.
  - Error `profile()` bisa melewati pemeriksaan akhir.
  - `enabled()` dievaluasi dua kali.
- **Validasi:**
  - Check lulus untuk 355 file, dan unit 469/469 lulus.
  - Lima tes emulator akses lulus 18/18 saat dijalankan per file. Run gabungan paralel sempat menggantung lebih dari 5 menit lalu dihentikan; penyebabnya belum diketahui.
- **Tes portal-browser:** dalam 285 s, tes kini mencapai akhir loop SESSION NAV Superadmin. Sebelumnya hanya sampai `/msa-devices.html` di audit navigasi. Tes ini masih belum selesai dalam 5 menit karena isinya terlalu panjang dan perlu dipecah. Belum di-push.

## Lanjutan: tes portal dipecah

- `tests/msa-portal-browser.mjs` kini bisa dijalankan per bagian lewat `ABC_PORTAL_PART`. Tanpa env, semua bagian berjalan seperti sebelumnya.
  - `auth`: welcome, login, Perangkat, Akun Admin, dasbor dan sheet Kelola.
  - `owner`: halaman dan navigasi Superadmin.
  - `pic`: rotasi kata sandi, PIC dan Mentor.
- Setiap bagian memulai pilot baru. Bagian `pic` memakai ID perangkat fiktif untuk memastikan revoke oleh PIC tetap ditolak 403.
- Rute admin lama untuk sesi pribadi kini dinilai ditolak bila statusnya 401, atau 403 `organization-revoked`. Kodenya berbeda tergantung pemeriksaan mana yang menjawab lebih dulu.
- **Hasil:** `auth` lulus dalam 98 s, `owner` 203 s, `pic` 149 s. Masing-masing 1/1, dan semuanya di bawah 5 menit.
- **Cara menjalankan (PowerShell):** `$env:ABC_PORTAL_PART='auth'; node --test tests/msa-portal-browser.mjs`. Ulangi dengan `owner` dan `pic`.

## Lanjutan: admin session paralel (18 Des 2026)

- Halaman Perangkat dan Akun Admin sebelumnya baru meminta `/api/admin/session` setelah `/api/portal/session` selesai.
- Sekarang `admin-client.js` `prefetchPortal()` memulai request itu saat halaman dimuat. `resumePortal(pending)` memakai respons tersebut, jadi status admin tetap baru dipublikasikan setelah portal mengizinkan halaman.
- **Validasi:** check lulus untuk 355 file, unit 469/469 lulus, dan bagian `auth` tes portal lulus 1/1 dalam 99 s.
- **Temuan audit lain yang diperiksa:**
  - 404 `/visual/published/welcome` disengaja: belum ada gambar yang dipublikasikan, jadi halaman memakai gambar bawaan.
  - Beranda yang tetap tersorot saat Kelola terbuka sesuai pola M3.
