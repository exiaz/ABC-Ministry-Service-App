# Pensiun halaman admin lama

Agen: Claude (worker Sonnet) · Branch: development · Basis: development @ 401b7e3 · Tanggal: 2026-11-18
Status: PARTIAL · Produksi: NO-GO

## Ringkasan
`admin.html`, `secure-admin.js` dan `styles.css` dihapus. Mode non-portal `admin-server.mjs` tidak lagi menyajikan `/`, `/index.html`, `/username.html`, `/secure-admin.js`, `/styles.css` (semuanya 404 "Tidak ditemukan."). Mode portal tidak berubah. Fungsi admin lama sudah ada di halaman `msa-*`.

## Perubahan
- Dihapus: `admin.html`, `secure-admin.js`, `styles.css`.
- `admin-server.mjs`: hapus entri aset `/`, `/index.html`, `/secure-admin.js`, `/styles.css`; hapus jalur pilot `/username.html` (`usernamePilot`, penyuntikan `data-username-pilot`, gerbang `legacyPilot` untuk rute itu); `admin.html` dikeluarkan dari daftar halaman penerima tautan pemulihan. `admin-client.js`, `admin-devices.js`, `admin-activation.js`, `admin-accounts.js`, `admin-calendar.js`, `admin-backup.js` TETAP (masih diimpor halaman `msa-*`).
- `server.mjs`: hapus `styles.css` dari daftar `allowed` (mentor-server.mjs tidak menyajikannya).
- `account-recovery.js`: tombol kembali peninjau `/username.html` -> `/msa-users.html` (tautan lama akan 404).
- `local-demo.mjs`, `local-service.mjs`: probe kesiapan admin `/` -> `/admin-client.js` (status 200, header `x-abc-mode` sama); tanpa ini mode non-portal dianggap tidak siap.
- `local-auth-pilot-ui.mjs`: hapus tautan "Admin / aktivasi" dan kondisi `target=_blank`-nya; langkah panduan kini menyebut halaman Perangkat di portal MSA.
- `package.json`: tidak diubah; skrip `test:admin-login` dan `test:admin-devices` tetap ada karena mode runner masih punya tes (API saja).
- `tests/emulator/run.mjs`: mode `admin-login-test` kini hanya `admin-login.test.mjs`; `device-management-test` hanya `device-management.test.mjs`.
- `tests/stage3.mjs`: daftar `browser` tanpa `admin-accounts-ui`, `admin-login-ui`, `device-management-ui`, `backup-ui`, `msa-a2-1-ui`; mode `--a2-1` hanya `msa-a1-ui.mjs`.
- `tests/admin-login.test.mjs`: assertion halaman admin 200 diganti 404 untuk `/`, `/index.html`, `/username.html`, `/admin.html`, `/secure-admin.js`, `/styles.css`; `/admin-client.js` tetap 200 no-store.
- `tests/msa-branding.test.mjs`: daftar berkas `admin.html` dihapus.
- `tests/msa-portal.test.mjs`: `/username.html` dan `/index.html` di mode portal 200 -> 404.
- `tests/auth-pilot-browser.mjs`: pilot ini non-portal, jadi `msa-devices.html` tidak punya form login di sana. Penerbitan kode aktivasi dan backup Stage 6 oleh admin kini lewat API (`/api/a1/login`, `/api/admin/activation-codes`, `/api/admin/backup-assignments`, assert 201) menggantikan klik UI `/username.html`.
- `README.md`: tabel halaman, langkah pilot, catatan mode lama, rujukan `test:admin-devices`/`test:admin-login`/UI admin lama diperbarui seminimal mungkin.

## Tes dihapus dan pemetaan cakupan
| Tes dihapus | Cakupan kini |
|---|---|
| `tests/emulator/admin-login-ui.mjs` | API login/sesi: `tests/emulator/admin-login.test.mjs`, `tests/admin-login.test.mjs`. UI login/kedaluwarsa portal: `tests/msa-portal-browser.mjs`, `tests/msa-portal-focus-browser.mjs`. |
| `tests/emulator/admin-accounts-ui.mjs` | API akun: `tests/emulator/admin-accounts.test.mjs`. UI akun (`#admin-accounts`): `tests/msa-portal-browser.mjs` (msa-accounts). |
| `tests/emulator/device-management-ui.mjs` | API perangkat: `device-management.test.mjs`. UI terbit/hapus kode/cabut dengan konfirmasi (Batal tidak mengubah): `tests/msa-portal-browser.mjs` (msa-devices). Alur pilot: `tests/auth-pilot-browser.mjs`. |
| `tests/emulator/backup-ui.mjs` | Backup sisi API dan Mentor: `msa-a2-3-ui.mjs`; sisi admin pada pilot: `auth-pilot-browser.mjs` (panel `#admin-backup`). |
| `tests/emulator/msa-a2-1-ui.mjs` | API pilot username: `msa-a2-1.test.mjs` (404 `/username.html` tetap dicek). Branding: `msa-branding.test.mjs`. |

### Celah cakupan (dicatat, tidak ditutup)
- Kalender admin "hanya sesi non-Jumat yang dikonfigurasi, bedakan dua sesi pada tanggal/kelompok sama" (`device-management-ui` tes 1): tidak ada padanan UI di tes `msa-*`; logika server tercakup tes API.
- Kode 48 jam tampil sekali di mobile, tetap tersembunyi setelah muat ulang metadata, kode kedua tidak dibuat saat respons terbit hilang (retry kunci sama + pembatalan eksplisit), pembersihan kode saat logout/kedaluwarsa sesi: hanya sebagian dicek `msa-portal-browser.mjs` (terbit/sembunyikan/cabut/batal); retry dan kedaluwarsa tidak punya padanan UI.
- Ukuran target sentuh/layout akun (`.account-option`), edit backup (ganti/ubah/cabut) berlapis grup dan layout mobile di `backup-ui`: tanpa padanan UI di tes `msa-*`.
- Login username pilot melalui UI (`msa-a2-1-ui`): PIC berscope tanpa tab Akun, pencabutan sesi saat akun dinonaktifkan: hanya tercakup di sisi API/portal.
- `auth-pilot-browser.mjs`: UI penerbitan kode/backup admin pada pilot kini API, bukan klik.

## Kontrak yang berubah
| Rute | Lama | Baru |
|---|---|---|
| `/`, `/index.html` (non-portal) | admin.html (200) | 404 |
| `/username.html` (pilot) | admin.html bergaya username | 404 (juga di portal) |
| `/index.html` (portal) | 200 | 404 |
| `/secure-admin.js`, `/styles.css` | 200 | 404 |
| Probe kesiapan admin launcher lama | `/` | `/admin-client.js` |
| Tombol kembali `account-recovery.html` (peninjau) | `/username.html` | `/msa-users.html` |
| `/` portal, semua `msa-*`, API, `admin-*.js` | tidak berubah | tidak berubah |

Teks assertion: `tests/msa-portal.test.mjs` 200 -> 404 (`/username.html`, `/index.html`); `tests/admin-login.test.mjs` assertion `data-admin-mode="authenticated-local"` pada `/` diganti 404.

## Kebutuhan integrasi
- Versi cache `sw.js`: tidak (PWA lama sudah dihapus; tidak disentuh).
- Modul baru di `server.mjs`: tidak; hanya menghapus `styles.css` dari `allowed`.
- Baris indeks `PROJECT_STATUS.md`: "Admin lama (`admin.html`, `secure-admin.js`, `styles.css`, `/username.html`) dipensiunkan; mode non-portal 404; fungsi ada di halaman `msa-*`."
- `docs/` tidak diubah; sejumlah dokumen (`MSA_ACCOUNT_ARCHITECTURE.md`, `MSA_PRODUCT_VISION.md`, `QA.md`, AGENTS.md baris legacy `admin.html`/`styles.css`) masih menyebut berkas lama dan perlu pembaruan integrator.

## Tindak lanjut backend (tidak dikerjakan; `backend/` tidak disentuh)
- `a1.legacyPilot` tetap dipakai fixture, `local-auth-pilot.mjs` dan `local-msa-setup.mjs` untuk claim/resolve akun; hanya penyajian `/username.html` yang tidak terpakai. Flag `ABC_MSA_USERNAME_PILOT` tidak lagi mengaktifkan halaman apa pun; backend dapat memangkas bagian "halaman" pilot bila diinginkan.
- Pesan/konten sisi server yang merujuk "halaman Admin" (mis. di `backend/`) belum diperiksa.

## Verifikasi aktual
- Baseline (sebelum perubahan): `npm.cmd run check` lulus 286 berkas; `node --test tests/*.test.mjs` 414/414.
- Sesudah: `npm.cmd run check` lulus 280 berkas; `node --test tests/*.test.mjs` 414/414 (tiga tes yang gagal sementara disesuaikan: admin-login shell, branding, portal devices).
- `node tests/stage3.mjs` (penuh): TIDAK selesai. Sintaks dan unit lulus; tahap integrasi emulator memunculkan 2 gagal di `tests/emulator/local-demo.test.mjs` (Launcher provisions... dan Real manual API/Admin/Mentor...) lalu proses diam >12 menit; saya hentikan. Penyebab diisolasi: `appsReady` gagal pada probe MENTOR `/` (404; `server.mjs` tidak punya alias `/` pada mode Mentor, dan perubahan saya di server.mjs hanya menghapus `styles.css`). Probe admin baru `/admin-client.js` terverifikasi 200 + header benar. Dugaan kuat gagal sebelum perubahan saya (probe mentor `/` identik di HEAD); belum dibuktikan pada baseline: PERLU DICEK ORKESTRATOR. `local-service.mjs` punya probe mentor `/` yang sama.
- Dijalankan terpisah: `node tests/stage3.mjs --a2-1` PASS (unit, integrasi A1/A2.1, Chrome A1); `node tests/stage3.mjs --a2-3` PASS (termasuk Chrome portal focus); `node --test tests/auth-pilot-browser.mjs` PASS 1/1 setelah perubahan.
- `node --test tests/msa-portal-browser.mjs`: GAGAL 1/1 di `capture` (assertion tanpa overflow horizontal, `phase3b2-detail` di halaman `msa-users`, baris 39/95). Tidak menyentuh berkas yang saya ubah; ada perubahan lokal `msa-shell.css` milik tugas lain. Belum dibandingkan dengan baseline: PERLU DICEK ORKESTRATOR.
- Mode `--a1`/`--a2-2`/`--stage*` dan sisa daftar browser penuh (mentor-attendance-ui, msa-a2-2..4c-ui, stage8/9) tidak dijalankan.
- Belum diuji: Chrome manual terhadap Start MSA dengan klik; daftar browser penuh stage3.

## Risiko dan pertanyaan terbuka
- Operator yang masih memakai `node local-demo.mjs start`/`npm run start:admin` kini tidak punya UI admin di 4177 (404); harus memakai Start MSA.
- Bagian README mode lama (port 4177) tetap memuat langkah historis; hanya diberi catatan.

## Serah terima
- Penulis tugas: worker Sonnet, selesai; giliran diserahkan kepada orkestrator.
- Baseline commit: 401b7e3; lingkup: berkas di bagian Perubahan.
- Perubahan lokal milik tugas lain yang dipertahankan: `.agents/hooks/*`, `AGENTS.md`, `backend/msa-sheet-templates.mjs`, `docs/msa-plan/*`, `msa-shell.css`, `tests/collab-hooks.test.mjs`, `tests/msa-sheet-templates.test.mjs`, `xlsx.js`, `mockup ui_ux/`, `docs/status/*` agen lain.
- Pekerjaan tersisa: pembaruan dokumen (lihat integrasi), keputusan soal celah cakupan UI.

## Untuk peninjau
- Fokus: tidak ada rute lama yang tertinggal, mode portal tidak berubah, tidak ada cakupan hilang tanpa catatan.
- Diff: `git diff 401b7e3 -- admin-server.mjs server.mjs account-recovery.js local-demo.mjs local-service.mjs local-auth-pilot-ui.mjs tests README.md` ditambah berkas yang dihapus.

## Usulan commit
Summary: chore(legacy): pensiunkan halaman admin lama (admin.html, secure-admin.js, styles.css)
Description: Hapus tiga berkas admin lama dan rute `/`, `/index.html`, `/username.html` di admin-server (kini 404); probe kesiapan launcher lama memakai `/admin-client.js`; hapus empat tes UI admin lama dan `msa-a2-1-ui`; sesuaikan tes, runner, README. Mode portal tidak berubah.

## Verifikasi orkestrator (2026-11-18)
- Diff ditinjau: rute portal `/` -> `msa-portal.html` tetap; non-portal `/`, `/index.html`, `/username.html`, `/admin.html`, `/secure-admin.js`, `/styles.css` -> 404 (diuji di `tests/admin-login.test.mjs`).
- `node tests/stage3.mjs` penuh: check PASS, unit 414/414 PASS; integrasi FAIL 2 tes di `tests/emulator/local-demo.test.mjs` (probe Mentor `/`), proses lalu menggantung sampai batas 45 menit.
- `node tests/stage3.mjs --from-browser`: 11/12 PASS; gagal `tests/emulator/mentor-attendance-ui.mjs:59` (menunggu `#pairing-root` di Mentor `/`).
- Ketiga kegagalan berakar sama dan sudah ada sebelum tugas ini: `server.mjs` mode Mentor menyajikan 404 di `/` sejak penghapusan PWA (`1658bf7`); worker hanya mencabut `styles.css` dari daftar `allowed`. Tindak lanjut Codex: perbarui probe/tes Mentor ke halaman `mentor-account.html` atau beri root Mentor yang disengaja.
- `tests/msa-portal-browser.mjs` (overflow `msa-users`) tidak diubah tugas ini; kemungkinan dari `msa-shell.css` tugas lain yang belum di-commit. Belum dibuktikan.
