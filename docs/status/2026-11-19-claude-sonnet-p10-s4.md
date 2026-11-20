# P10 S4 — Tombol aksi ke `ui-btn`

Agen: Claude (Sonnet 5.5) · Branch: development · Basis: development @ 3434487 · Tanggal: 2026-11-20
Status: IMPLEMENTED · Produksi: NO-GO

## Ringkasan
22 tombol aksi di 7 berkas (inventaris H1 bagian c-1) memakai `ui-btn ui-btn--primary` atau `ui-btn ui-btn--secondary`. Hanya atribut `class`/`className` yang berubah; satu-satunya CSS yang berubah adalah selektor dialog perangkat di `ui/msa-admin.css` (lihat Perubahan); tidak ada aturan yang dihapus kecuali satu aturan tombol batal yang digantikan.

## Perubahan
Tabel tombol lama → baru:

| Berkas | Tombol | Lama | Baru |
|---|---|---|---|
| msa-users.html | submit login | `btn primary` | `ui-btn ui-btn--primary` |
| msa-users.html | `msa-logout` | `btn` | `ui-btn ui-btn--secondary` |
| msa-users.html | "Cari / Muat ulang" | `btn` | `ui-btn ui-btn--secondary` |
| msa-users.html | `msa-audit` | `btn` | `ui-btn ui-btn--secondary` |
| msa-users.html | `msa-cancel` | `btn` | `ui-btn ui-btn--secondary` |
| msa-users.html | `msa-apply` (konfirmasi merusak) | `btn danger` | `ui-btn ui-btn--primary` |
| msa-users.js:22 | `data-user` "Kelola …" | `btn` | `ui-btn ui-btn--secondary` |
| msa-users.js:27 | `data-grant` | `btn` | `ui-btn ui-btn--secondary` |
| msa-users.js:27 | "Tinjau perubahan" | `btn primary` | `ui-btn ui-btn--primary` |
| msa-core.html:3 | submit login | (tanpa kelas) | `ui-btn ui-btn--primary` |
| msa-core.html:6 | "Periksa penambahan" | (tanpa kelas) | `ui-btn ui-btn--primary` |
| msa-core.html:8 | `core-cancel` | `secondary` | `ui-btn ui-btn--secondary` |
| msa-core.html:8 | `core-apply` | (tanpa kelas) | `ui-btn ui-btn--primary` |
| msa-devices.js:15 | `data-admin=verify` | `btn` | `ui-btn ui-btn--secondary` |
| msa-devices.js:20 | "Salin kode" | `className='btn'` | `className='ui-btn ui-btn--secondary'` |
| msa-devices.js:32 | `device-confirm-cancel` | `btn` | `ui-btn ui-btn--secondary` |
| msa-devices.js:32 | submit cabut | `btn danger` | `ui-btn ui-btn--primary` |
| msa-accounts.js:11 | `data-admin=verify` | `btn` | `ui-btn ui-btn--secondary` |
| msa-dashboard.js:27 | `dash-retry` | `secondary` | `ui-btn ui-btn--secondary` |
| msa-registration-ui.js:31 | `data-account` "Tinjau akun" | (tanpa kelas) | `ui-btn ui-btn--secondary` |

Keputusan:
- Tidak ada varian bahaya di `ui/msa-components.css`; konfirmasi merusak memakai `--primary` (merah Pil), batal `--secondary`. Satu `--primary` per layar/dialog.
- `msa-registration-ui.js:31` dianggap tombol aksi dalam kartu (bukan baris daftar), jadi ikut diubah.
- Aturan CSS `.btn`/`.secondary` TIDAK dihapus: masih dipakai `mentor-account`, `admin-*.js`, `secure-mentor.js`, `service-ui.js`, `ui-absen.html`, `migration-readiness.html`, dan disisipkan `admin-server.mjs`.
- `ui/msa-admin.css` (satu-satunya CSS yang berubah): dialog konfirmasi perangkat memakai `button.danger` / `button:not(.danger)` untuk gaya; setelah kelas berganti, kedua tombol jadi abu-abu dan "Ya, cabut akses" nyaris tak terbaca. Selektor diganti ke `button[type=submit]` (lebar 1.4) dan tombol batal diberi `background: var(--surface-100); border-color: var(--ink)` agar tetap tampak sebagai tombol di kartu abu. Cacat ini ditemukan lewat tangkapan ulang.
- Dua anchor `a.btn` (`msa-devices.js:15` "Beranda MSA / Masuk", `msa-accounts.js:11` dan `:16`) bukan `<button>` dan tidak diubah.

## Kontrak yang berubah
Nilai `class` 22 tombol di atas; selektor dialog perangkat di `ui/msa-admin.css` (`button.danger` → `button[type=submit]`, `button:not(.danger)` → `button:not([type=submit])` dengan gaya batal bingkai ink). `id`, `name`, `data-*`, teks, handler, ARIA tidak berubah. Tidak ada tes yang mencari kelas lama, jadi tidak ada assertion yang disesuaikan.

## Kebutuhan integrasi
- Versi cache `sw.js`: tidak
- Modul baru di `server.mjs`: tidak
- Baris `PROJECT_STATUS.md`: "P10 S4: 22 tombol aksi MSA (users, core, devices, accounts, dashboard, registrasi) memakai ui-btn; aturan .btn lama dipertahankan."
- Catatan: aturan `body[data-msa-portal] button.btn/.secondary` di `msa-shell.css` dan `ui/msa-admin.css` kini tidak dipakai lagi oleh halaman S4, tetapi tidak dihapus (halaman lain masih memakainya). Pembersihan bisa dilakukan setelah halaman sisanya dimigrasi.

## Verifikasi aktual
- `npm.cmd run check`: lulus (280 berkas).
- `node --test tests/emulator/msa-worst-data-ui.mjs`: 1/1 lulus.
- `node tests/stage3.mjs --from-browser`: lulus.
- `node --test tests/msa-portal-browser.mjs`: 1/1 lulus (675 dtk).
- `npm.cmd test`: 417/417 lulus (dijalankan sebelum perbaikan CSS dialog perangkat).
- Setelah perbaikan CSS: `msa-worst-data-ui` 1/1 lulus dan `msa-portal-browser` 1/1 lulus. `npm.cmd test` penuh tidak diulang.
- Tangkapan 360 dan 1365 px di `.emulator-data/p10/s4/` (skrip `.emulator-data/p10/s4-shot.mjs` dan `s4-shot2.mjs`, mock API di browser, tanpa overflow horizontal, semua tombol ≥48 px dan tidak meluber): `users-list`, `users-dialog`, `core-dialog`, `dashboard-retry`, `accounts-verify` ("Periksa kembali sesi"), `devices-verify`, `devices-dialog` (dialog cabut perangkat), `review-queue` ("Tinjau akun" ×2, 48 px). Semua tangkapan 360 px sudah dilihat; berkas 404 lama sudah dihapus dan diganti.
- Tombol yang tidak tertangkap: "Salin kode" di `msa-devices.js:20` (hanya muncul setelah kode aktivasi diterbitkan; tidak dipicu di harness). Kelasnya identik dengan "Muat ulang perangkat" yang terlihat (48 px).
- Efek visual: tombol sekunder lama (putih berbingkai) kini gelap (`ui-btn--secondary`), sesuai peta kelas.

## Risiko dan pertanyaan terbuka
- Tombol "Kelola" di kartu akun tetap diatur `body.a1-users .account-card button` (S3); tes worst-data lulus.
- Tombol sekunder kini lebih menonjol (gelap); jika terlalu berat, orkestrator dapat memilih `ui-btn--gray` — tidak dilakukan karena di luar peta kelas.

## Serah terima
- Penulis: Claude Sonnet, giliran selesai; menunggu tinjauan orkestrator lalu commit oleh H5.
- Baseline: 3434487; path: `msa-users.html`, `msa-core.html`, `msa-users.js`, `msa-devices.js`, `msa-accounts.js`, `msa-dashboard.js`, `msa-registration-ui.js`, `ui/msa-admin.css`, laporan ini.
- Perubahan lokal milik tugas lain yang dipertahankan: `.claude/settings.json`, `docs/ui-overhaul/prompts/00-aturan-worker.md`.
- Pekerjaan tersisa: tidak ada. Berkas tambahan di lingkup: `ui/msa-admin.css`.

## Untuk peninjau
- Fokus: konsistensi peta kelas, satu primary per layar, regresi 360 px.
- Diff: `git diff 3434487 -- msa-users.html msa-core.html msa-users.js msa-devices.js msa-accounts.js msa-dashboard.js msa-registration-ui.js`

## Usulan commit
Summary: fix(ui): P10 S4 tombol aksi MSA memakai ui-btn
Description: 22 tombol aksi di msa-users, msa-core, msa-devices, msa-accounts, msa-dashboard, dan msa-registration-ui diganti ke ui-btn primary/secondary. Konfirmasi merusak memakai primary, batal secondary. Aturan .btn lama dipertahankan karena masih dipakai halaman lain. Tes: check, worst-data, stage3, portal-browser, npm test 417/417.
