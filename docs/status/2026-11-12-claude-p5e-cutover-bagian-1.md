# P5-E bagian 1: modul portal "Admin, aktivasi & perangkat" dihapus (Claude, dikerjakan sendiri)

Agen: Claude (orkestrator, tanpa worker) · Branch: chore/pre-commit-hook · Basis: 688de8c · Tanggal: 2026-11-12
Status: IMPLEMENTED sebagian, belum di-commit. Cutover penuh (hapus `admin.html`, `secure-admin.js`) DITUNDA, alasan di bawah. Produksi: NO-GO

## Matriks paritas
| Fungsi Admin lama | Padanan baru | Status |
|---|---|---|
| Kode pairing, aktivasi, perangkat, cadangan | `msa-devices.html` (B2) | Ada; tes browser portal |
| Jadwal pelayanan | `msa-devices.html` (C1) | Ada; menyimpan jadwal belum diuji di browser |
| Akun Admin/PIC | `msa-accounts.html` (C2) | Ada; hanya Superadmin |
| Lima tab placeholder | - | Dipensiunkan (keputusan Fase D) |
| Ekspor XLSX | - | Tidak pernah ada di UI Admin lama (`secure-admin.js`/`admin.html` tanpa ekspor); API-nya terpisah (docs/status/2026-11-04-codex-msa-xlsx-import-export.md) |
| Login username `/username.html` | Tetap hidup | Dipakai tes emulator A2.1/A2.2 dan `auth-pilot-browser`; tidak dihapus |

## Perubahan
- `backend/msa-portal-session.mjs:44`: modul `/username.html` ("Admin, aktivasi & perangkat") dihapus; `/msa-devices.html` tetap untuk `legacy.kind==='ok'`. Pemeriksaan otorisasi tidak berubah.
- `msa-session.js`: ikon dan entri grup "Ruang kerja" untuk `/username.html` dihapus.
- Tes (lama -> baru): `msa-portal.test.mjs` daftar modul PIC `[..., '/username.html','/msa-devices.html']` -> `[..., '/msa-devices.html']`; superadmin `['/username.html','/msa-devices.html','/msa-accounts.html']` -> `['/msa-devices.html','/msa-accounts.html']`; non-superadmin `['/username.html','/msa-devices.html']` -> `['/msa-devices.html']`. `msa-portal-browser.mjs`: jumlah nav 9 -> 8; cabang `/username.html` di `verifyDestination`, entri rute `/username.html` di loop SESSION NAV dan kondisi capture-nya dihapus.

## Mengapa cutover penuh ditunda
- `admin-server.mjs` mode non-portal (`local-demo.mjs:170`, `admin-server.mjs:118`, tujuh fixture tes) menyajikan `admin.html` sebagai satu-satunya layar masuk; portal hanya hidup untuk namespace `test-auth-pilot-*` (`admin-server.mjs:45`). Menghapusnya memutus demo dan tes tanpa pengganti.
- Empat tes emulator-browser (`admin-login-ui`, `device-management-ui`, `backup-ui`, `admin-accounts-ui`) mengemudikan DOM `admin.html`.
- `styles.css` masih dipakai `server.mjs:13` (jalur Mentor/roster); bukan kandidat hapus.
- `admin-client/devices/activation/accounts/calendar/backup.js` dipakai halaman `msa-*`; dipertahankan. `username-login.js` dipakai `msa-users.js`; dipertahankan.

## Verifikasi aktual
- `node tests/check.mjs` lulus; `npm.cmd test` 276/276.
- `node tests/msa-portal-browser.mjs`: run 1-2 FAIL (assertion jumlah nav 9, sebelum diperbaiki), run 3 FAIL (hang ~200 dtk pada akses langsung `/msa-core.html`, tidak menetap), run 4 PASS (505 dtk).
- Tidak dijalankan: `--a2-*`, `--stage8/9*`, `--visual`, `auth-pilot-browser`.

## Kebutuhan integrasi / Serah terima
Sisa cutover (Codex): portal untuk mode non-portal atau pensiun demo, lalu tulis ulang/pensiunkan empat tes emulator lama, baru hapus `admin.html` + `secure-admin.js` dengan izin eksplisit. `local-auth-pilot-ui.mjs:7` ("Admin / aktivasi" -> `/username.html`) masih berlaku. Tidak ada commit, push, merge, deploy.

## Usulan commit
Summary: `refactor(portal): hapus modul navigasi Admin lama yang duplikat`
Description: modul "Admin, aktivasi & perangkat" tidak lagi muncul di portal karena sudah digantikan Perangkat & kode. Rute /username.html tetap untuk tes login lama. Tes kontrak dan browser disesuaikan; perubahan assertion dicatat di laporan.
