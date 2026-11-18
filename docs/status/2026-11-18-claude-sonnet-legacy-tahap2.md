# Pembersihan legacy ABC Attendance, tahap 2

Agen: Claude (worker Sonnet) · Branch: development · Basis: development @ 7523adb · Tanggal: 2026-11-18
Status: PARTIAL · Produksi: NO-GO

## Ringkasan
Seluruh kandidat legacy diverifikasi satu per satu. Hampir semuanya TIDAK terbukti yatim: masih dilayani/diimpor jalur aktif (halaman Mentor `mentor-account.html` lewat `server.mjs`, serta `admin.html`/`/username.html` pada `admin-server.mjs`). Hanya satu berkas yang aman dihapus: `Test ABC Attendance.cmd` (duplikat `Test MSA.cmd`).

## Perubahan
- Dihapus `Test ABC Attendance.cmd`: isinya identik dengan `Test MSA.cmd` (menjalankan `tests/stage3.mjs`; hanya judul jendela "Uji ABC Attendance"). Tidak dirujuk berkas aktif, tes, README, maupun skrip npm (git grep di luar `docs/` kosong).
- Tidak ada perubahan lain (tanpa edit server, package.json, README, tes).

## Kandidat yang DIPERTAHANKAN dan pemakainya
Rantai Mentor aktif: `mentor-account.html` -> `mentor-account.js` -> `pairing-client.js` -> `device-storage.js`; `secure-mentor.js` -> `data.js`, `service-ui.js`, `scheduling.js`, `dates.js`, `mentor-attendance.js`; `data.js` -> `student-data.js`, `group-config.js`, `mentor-config.js`, `assignments.js`; `scheduling.js` -> `service-config.js`; `mentor-session-schedule.js` diimpor `mentor-account.js`. Semua dilayani lewat daftar `allowed`/`assets` di `server.mjs` dan diuji tes aktif (`prototype`, `scheduling`, `assignments`, `calendar`, `mentor-attendance`, dst.). `assignments.js` juga diimpor `backend/msa-assignments.mjs`, `backend/roster.mjs`, `msa-assignments.html`; `dates.js` oleh banyak `backend/*`.
- `admin.html`, `secure-admin.js`, `styles.css`: dilayani `admin-server.mjs` pada `/`, `/index.html`, `/username.html`, `/secure-admin.js`, `/styles.css`. Rute ini dipakai README (`/username.html`), `tests/msa-portal.test.mjs`, `tests/admin-login.test.mjs`, `tests/msa-branding.test.mjs`, `tests/msa-a2-1.test.mjs`, serta tes browser emulator (`admin-login-ui`, `admin-accounts-ui`, `device-management-ui`, `backup-ui`, `msa-a2-1-ui`, `auth-pilot-browser`). `secure-admin.js` mengimpor `admin-*.js` dan `username-login.js`. Menghapusnya memerlukan perubahan logika server dan suite emulator: di luar lingkup, dicatat sebagai temuan.
- `admin-client.js`, `admin-devices.js`, `admin-calendar.js`, `admin-backup.js`, `admin-accounts.js`, `admin-activation.js`: diimpor `secure-admin.js`/`msa-*`.
- `index.html`, `ui-absen.html`, `ui-review.html`, `ui-gallery.html`: mode tinjauan/pratinjau `server.mjs`/`admin-server.mjs` dan tes.
- `account-devices-ui.js`, `xlsx-reader.js`, `username-login.js`, `local-account-setup.*`: dipakai halaman/backend aktif.

## Kontrak yang berubah
Tidak ada (hanya berkas launcher duplikat yang dihapus).

## Kebutuhan integrasi
- Versi cache `sw.js`: tidak
- Modul baru di `server.mjs`: tidak
- Baris indeks `PROJECT_STATUS.md` yang disarankan: "Tahap 2 legacy: hanya `Test ABC Attendance.cmd` dihapus; sisa kandidat masih dipakai jalur Mentor dan admin-server."

## Verifikasi aktual
- Sebelum: `npm.cmd run check` 286 berkas lulus; `node --test tests/*.test.mjs` 414/414.
- Sesudah: `npm.cmd run check` 286 berkas lulus; `node --test tests/*.test.mjs` 414/414.
- Suite emulator/browser tidak dijalankan (tidak ada tes yang diubah).

## Risiko dan pertanyaan terbuka
- Temuan untuk keputusan pengguna: hanya jika jalur Mentor lama (`server.mjs` + `secure-mentor.js` rantai data/penjadwalan) dan admin non-portal (`admin.html`) hendak dipensiunkan, diperlukan paket kerja terpisah (perubahan server + tes emulator).
- `package.json` `name` masih `abc-goes-to-school-prototype`; tidak diubah (menyentuh `package-lock.json`, bukan UI).
- `.agents/skills/no-ai-slop/SKILL.md` berjudul "Penerapan di ABC Attendance"; milik integrator, tidak disentuh.
- `screenshots/*.png` tertaut tracked (bukti lama), tidak dihapus.

## Serah terima
- Penulis tugas: selesai, giliran diserahkan ke orkestrator.
- Baseline commit: 7523adb; lingkup: `Test ABC Attendance.cmd`, laporan ini.
- Perubahan lokal milik tugas lain yang dipertahankan: semua perubahan belum di-commit lain, tidak disentuh.
- Pekerjaan tersisa: tidak ada pada lingkup ini.

## Usulan commit
Summary: chore(legacy): hapus launcher duplikat Test ABC Attendance.cmd
Description: Launcher identik dengan Test MSA.cmd dan tidak dirujuk. Kandidat legacy lain diverifikasi masih dipakai jalur Mentor dan admin-server sehingga dipertahankan. check 286 lulus, tes 414/414.
