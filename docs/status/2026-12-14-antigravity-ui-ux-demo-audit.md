# Audit UI/UX, mobile-native PWA, logic/code flaw, dan peluncur demo inventaris

Agent: Antigravity (Gemini 4 Neon) · Branch: development · Base: development @ 933398e · Date: 2026-12-14
Status: IMPLEMENTED (belum commit/push; belum uji perangkat fisik) · Production: NO-GO

## Summary
Audit menyeluruh pada lapisan UI/UX, perilaku mobile-native/PWA, logic/code flaw frontend aktif (portal, sesi, Inventaris, Keuangan, Absensi kantor), serta alur membuka demo (`Demo Inventaris.cmd`). Seluruh temuan P1–P2 diperbaiki tanpa mengubah `backend/`, kontrak otorisasi, aturan Firestore, atau flag fitur.

## Changes
- `local-inventory-demo.mjs`: tambah `CI=true`, pasang handler `SIGINT`/`SIGTERM` agar penutupan lewat Ctrl+C tetap menghentikan emulator terkelola dengan bersih tanpa meninggalkan orphan process, dan keluar dengan kode `0` saat dihentikan pengguna.
- `tests/emulator/msa-inventory-demo.mjs`: tangani `SIGINT`/`SIGTERM` dan `AbortError` pada prompt Enter; perbaiki UI halaman mulai demo ke gaya Pil (satu tombol utama merah, kartu peran dengan badge, `viewport-fit=cover`, `theme-color`, `color-scheme: light`, kontras batas tombol putih di atas kartu abu); tambah header `X-Content-Type-Options: nosniff`, `Referrer-Policy: same-origin`, dan `Content-Security-Policy` dengan `form-action 'self' <portalBase>`; dukung `HEAD /` dan penerusan seluruh header `Set-Cookie`.
- `msa-portal.js`: perbaiki logic flaw Beranda yang menampilkan pesan "Belum ada modul pengelolaan yang diizinkan" padahal pengguna (seperti Kustodian) punya modul pada organisasi aktif; cegah tautan rusak `href="undefined/"` ketika `data-mentor-origin` tidak dipasang (misalnya pada demo terisolasi); amankan parsing JSON non-JSON pada `request()`.
- `msa-session.js`: amankan akses elemen `main`/`#admin-root` dan timer `expiresAt` (`Number.isFinite`); lengkapi `navIcons` dan pengelompokan menu Modul untuk `/msa-volunteers.html`, `/msa-recap.html`, `/msa-import.html` serta bedakan ikon `/msa-inventory.html` (`list-checks`) dari `/msa-office.html` (`map-pin`); deteksi modul Pelayanan dari `navModules` (global + organisasi aktif).
- `local-account-setup.js`: amankan parsing JSON non-JSON pada respons galat.
- `msa-office.js`: perbaiki bug rendering yang mencetak teks mentah `<span class="ui-sr-only">…</span>` di dalam tombol `Ubah` dan `Cabut` karena `act()` memanggil `uiEsc(label)`; pisahkan kunci persetujuan privasi `localStorage` per `uid` dengan `try/catch` dan simpan hanya setelah check-in sukses; izinkan akun yang hanya memiliki izin peninjau/titik kantor/pengecualian membuka halaman tanpa ditolak oleh 403 pada tab `saya`; tambah listener `hashchange`, guard null, pemulihan fokus saat dialog ditutup, dan proteksi submit/Escape saat menyimpan.
- `msa-inventory.js`: perbaiki potensi crash `TypeError` di `sortLocations()` bila `parentId` tidak ada di daftar lokasi serta guard siklus di `sortLocations()` dan `pathOf()`; paralelkan pemuatan anak lokasi per tingkat di `loadLocations()`; tambah guard `seq` anti race condition pada ganti lokasi/barang, pindah tab, `item-stock`, `hashchange`, dan `stock-more` (beserta pencegahan klik ganda); tampilkan spinner memuat pada tab Stok saat buku stok sedang dimuat; guard null `item()` dan aksi flow; tambah pemulihan fokus dialog dan proteksi submit/Escape.
- `msa-finance.js`: perbaiki potensi `TypeError` `fund?.fund.id` → `fund?.fund?.id`; perbaiki `receiptForm`/`receiptBody` agar edit nota dengan >5 baris tidak memotong baris ke-6 dst.; pakai `error.status===403` alih-alih regex `/izin/`; tambah state memuat + guard `seq` saat membuka buku kas (`fund-open`); pulihkan fokus pada chip filter status setelah render; tambah guard null, pemulihan fokus dialog, dan proteksi submit/Escape.
- `ui/msa-tokens.css`: tambah baseline mobile-native (`-webkit-tap-highlight-color: transparent`, `-webkit-text-size-adjust: 100%`, `color-scheme: light`, `touch-action: manipulation`, `user-select: none` hanya pada kontrol) dan sentuhan permukaan browser Pil (`::selection` kuning/tinta, `caret-color` merah).
- `ui/msa-components.css`, `msa-shell.css`, `ui/msa-admin.css`, `ui/msa-partners.css`, `ui/msa-auth.css`: bungkus seluruh `:hover` dalam `@media (hover: hover) and (pointer: fine)` agar hover tidak menempel setelah tap sentuh; tambah fallback `dvh` (`100dvh`, `90dvh`, `80dvh`, `70dvh`, `60dvh`) dan `overscroll-behavior: contain` pada dialog/sheet/panel gulir serta `overscroll-behavior-x: contain` pada strip tab/chip; tambah jarak `.ui-tabs` di `ui/msa-partners.css` agar tab `msa-office.html` konsisten.
- `account-recovery.html`, `local-account-setup.html`, `msa-core.html`, `visual-studio.html`: lengkapi `viewport-fit=cover` dan `<meta name="theme-color" content="#ffffff">` (serta `<link rel="icon">` di `local-account-setup.html`).

## Kontrak yang berubah (mandatory, for other agents)
- Tidak ada perubahan `id`, `name`, `data-*`, rute URL, hash route, atau kontrak API/backend.
- Kunci `localStorage` pemberitahuan privasi di `msa-office.js`: `msa-office-notice` → `msa-office-notice:<uid>` (mengisolasi persetujuan privasi antar akun pada browser yang sama).
- Tombol `site-edit` dan `exc-revoke` di `msa-office.js` kini merender `<span class="ui-sr-only">` sebagai elemen HTML aksesibel, bukan string mentah.

## Kebutuhan integrasi (for the integrator)
- `sw.js` cache version: no (`sw.js` tidak ada di repo).
- New modules in `server.mjs`: no.
- Proposed `PROJECT_STATUS.md` index line: `14 Desember 2026 — Audit & perbaikan UI/UX, mobile-native PWA, logic/code flaw frontend, dan demo inventaris (Antigravity).`

## Actual verification
- `npm.cmd run check`: PASS (338 JS/MJS files).
- `npm.cmd test`: PASS (444/444 unit tests, 0 fail).
- `node tests/pil-browser.mjs`: PASS (424 assertions pada 360/390/768/1100/1365/1440 px).
- `node tests/stage3.mjs --inventory-ui`: PASS (API Fase 3 16/16 + Chrome 3I-a, 3I-b, K49 custodian 3/3).
- `node tests/stage3.mjs --finance-ui`: PASS (API Fase 4 5/5 + Chrome 4C keuangan & 4D-2 absensi kantor 2/2).
- Uji live `local-inventory-demo.mjs` di Chrome (`360/768/1365 px`): PASS — halaman mulai 0 overflow, target sentuh ≥48 px, 1 tombol utama, header keamanan aktif, POST `Origin` asing → 404, login 1-klik Penjaga Gudang (3 tab, lokasi terbatas), Beranda `/` tanpa galat palsu dan tanpa tautan `undefined/`, ganti peran Pengelola (6 tab), 0 `pageerror`, keluar bersih kode `0`.
- `impeccable detect --json` pada berkas UI yang diubah: 0 temuan pada 14 berkas; 2 warning false positive pada `visual-studio.html` (`<img id="image-thumb">` dan `<img id="crop-image">` diisi dinamis via JS setelah sesi terautentikasi).
- `git diff --check`: bersih.
- Not tested: perangkat ponsel fisik (iOS Safari / Android Chrome untuk sticky hover, tap highlight, safe area notch, overscroll, keyboard virtual), Safari/Firefox, screen reader, full regression `node tests/stage3.mjs` tanpa filter, serta `tests/msa-portal-browser.mjs`.

## Risks and open questions
- Perilaku mobile-native (`-webkit-tap-highlight-color`, `@media (hover: hover) and (pointer: fine)`, `100dvh`, `viewport-fit=cover`, `overscroll-behavior`, `touch-action: manipulation`) sudah diverifikasi dari kode dan Chrome desktop/headless, tetapi tetap memerlukan konfirmasi di perangkat fisik.
- `local-demo.mjs` lama masih merujuk root `/` non-portal (sudah dicatat sebagai legacy/pensiun di `PROJECT_STATUS.md`); alur aktif adalah `Start MSA.cmd` (`local-msa.mjs`) dan `Demo Inventaris.cmd` (`local-inventory-demo.mjs`).
- Halaman `msa-office.js` masih menggunakan `window.confirm(...)` saat geolokasi gagal; dibiarkan agar tidak mengubah ekspektasi interaksi/tes tanpa persetujuan, dapat diganti ke dialog in-app pada iterasi berikutnya.

## Serah terima
- Task author and turn status: Antigravity, selesai untuk sesi ini (menunggu tinjauan dan izin commit pengguna).
- Baseline commit: `933398e`; task scope/paths: `local-inventory-demo.mjs`, `tests/emulator/msa-inventory-demo.mjs`, `msa-portal.js`, `msa-session.js`, `local-account-setup.js`, `msa-office.js`, `msa-inventory.js`, `msa-finance.js`, `ui/msa-tokens.css`, `ui/msa-components.css`, `msa-shell.css`, `ui/msa-admin.css`, `ui/msa-partners.css`, `ui/msa-auth.css`, `account-recovery.html`, `local-account-setup.html`, `msa-core.html`, `visual-studio.html`, `docs/status/2026-12-14-antigravity-ui-ux-demo-audit.md`.
- Local changes of other tasks that are kept: none (working tree bersih sebelum pekerjaan dimulai).
- Remaining work, cross-area needs, or unresolved conflicts: uji perangkat fisik iOS/Android; opsional jalankan `/impeccable init` bila pengguna ingin mendokumentasikan `PRODUCT.md`/`DESIGN.md`.

## For the reviewer
- Requested focus: rendering HTML `msa-office.js`, isolasi consent per `uid`, race-condition guard `seq` di `msa-inventory.js`/`msa-finance.js`, keamanan header & shutdown `local-inventory-demo.mjs`/`msa-inventory-demo.mjs`, serta `@media (hover: hover) and (pointer: fine)` di CSS.
- Diff: `git diff 933398e -- local-inventory-demo.mjs tests/emulator/msa-inventory-demo.mjs msa-portal.js msa-session.js local-account-setup.js msa-office.js msa-inventory.js msa-finance.js ui/msa-tokens.css ui/msa-components.css msa-shell.css ui/msa-admin.css ui/msa-partners.css ui/msa-auth.css account-recovery.html local-account-setup.html msa-core.html visual-studio.html` plus berkas baru `docs/status/2026-12-14-antigravity-ui-ux-demo-audit.md`.

## Commit proposal
Summary: `fix(ui,demo): resolve frontend logic bugs, demo launcher shutdown, and mobile PWA polish`
Description:
- Fix escaped sr-only HTML rendering, per-user privacy notice persistence, hash navigation, and denied-tab handling in msa-office.js.
- Fix sortLocations missing-parent crash, request race conditions, missing loading states, receipt line truncation (>5 lines), and modal focus restoration in msa-inventory.js and msa-finance.js.
- Fix false no-module warning and broken undefined/ mentor links in msa-portal.js, plus null guards and missing nav icons/groups in msa-session.js.
- Harden Demo Inventaris launcher signal cleanup (preventing orphaned emulators on Ctrl+C) and upgrade its start page to Pil styling with CSP/headers.
- Apply mobile-native PWA CSS hygiene (capability-gated hover, tap-highlight, dvh, overscroll-behavior, touch-action, viewport-fit=cover, theme-color) across active stylesheets and HTML pages.
