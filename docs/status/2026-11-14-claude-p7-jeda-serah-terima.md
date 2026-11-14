# P7 (audit akhir): tinjauan independen, audit layar, dan isolasi regresi `--visual` (Claude)

Agen: Claude (orkestrator) + tinjauan Codex Sol read-only (`codex-p7a`, 243 detik) · Branch: development · Baseline: e939077 · Tanggal: 2026-11-14
Status: IMPLEMENTED, di-commit. Pekerjaan sempat dijeda atas permintaan pengguna lalu dilanjutkan; berkas ini menggantikan catatan jeda. Produksi: NO-GO

## Temuan tinjauan independen P7a (Codex, read-only)
1. Sedang, kunci gulir `body` tidak lepas bila lembar Modul terbuka di ponsel lalu jendela dilebarkan ≥1101 px (`msa-session.js`, `toggle` tidak terpicu karena `menu.open` tak berubah): **diterima, diperbaiki**, dengan tes regresi di `tests/msa-portal-browser.mjs`.
2. Sedang, tren dasbor dipotong 26 tanggal tanpa keterangan padahal ringkasan mencakup seluruh periode (`msa-dashboard.js`): **diterima, diperbaiki** (catatan "Grafik menampilkan 26 tanggal terbaru dari N tanggal…"), dengan tes regresi.
Diperiksa Codex dan bersih: hook hilang, JS campuran, assertion/timeout dilemahkan, UI yang menyiratkan izin, sisa krem/garis kiri/hex terlarang. Cakupan tes kurang (ditunda): Escape/Tab lembar Modul, penyimpanan jadwal, mutasi akun, reset filter.

## Audit layar P7b (dilihat langsung di 390 px)
- Visual Studio: avatar menutupi pil "Pilot lokal". Diperbaiki: `msa-shell.css` `.studio-header{padding-right:56px}` di bawah 1101 px.
- `identity-review`: "Muat ulang antrean" dan "Keluar" sama-sama merah. Diperbaiki: `#refresh` `ui-btn ui-btn--primary`, `#logout` `ui-btn ui-btn--secondary` (id tidak berubah; konsisten dengan `account-recovery`).
- `account-recovery`, `migration-readiness`: tanpa overflow dan terbaca.
- Pemeriksaan otomatis (tes browser): semua rute sesi (events, core, users, identity-review, account-recovery, migration-readiness, Visual Studio, accounts) lolos di 360/390/768/1365 px: tanpa overflow, font isian ≥16 px, target ≥44 px. Tangkapan kini menunggu 400 ms agar tidak diambil saat transisi.

## Regresi `--visual` yang ditemukan dan diisolasi
`node tests/stage3.mjs --visual` gagal dua kali di `tests/emulator/msa-visual.test.mjs:111` (`img.screenshot()`, "element is not stable") setelah perbaikan kunci gulir versi pertama. Isolasi: `HEAD` bersih lulus; semua perubahan P7 kecuali `msa-session.js` lulus; sehingga penyebabnya baris `document.body.style.overflow=…` yang berjalan pada setiap perubahan lebar media. Versi pertama dibuang. **Perbaikan final** memakai flag `sheetLocked`: kunci dipasang di `toggle` dan dilepas di `navigationMediaChange` hanya bila lembar Modul sendiri yang mengunci. Dengan itu `--visual` lulus. Mengapa versi pertama membuat gambar pratinjau "tidak stabil" belum ditelusuri sampai akar (hanya dibuktikan sebagai pemicu).

## Verifikasi aktual (workspace utama, versi yang di-commit)
`node tests/check.mjs` 254 berkas lulus; `git diff --check` lulus; `npm.cmd test` **323/323**; `node tests/msa-portal-browser.mjs` PASS (691 dtk, termasuk dua tes regresi baru); `node tests/stage3.mjs --a2-2` PASS; `node tests/stage3.mjs --visual` PASS. Tidak dijalankan: stage3 lainnya (`--a1`, `--a2-1/3/4*`, `--stage8`, `--stage9*`), `tests/auth-pilot-browser.mjs`, `tests/windows-msa-launcher.mjs`.

## Sisa yang diketahui
- Judul "Cutover produksi: NO-GO" di `migration-readiness` patah di tanda hubung (kosmetik; mengubah teks berisiko pada assertion yang membaca awalan "Cutover produksi:").
- Hook desain `impeccable` menandai `identity-review.html` (`border-accent-on-rounded`, `cramped-padding`), keduanya "attribution unknown"; tidak ditelusuri dan tidak ditekan. Pertanyaan ke pengguna masih terbuka.
- Di tangkapan `fullPage` 390 px nilai persen batang dasbor tertutup bilah nav melayang (artefak tangkapan).
- `git diff --check` pada laporan investigasi P5-0 baris 95 menemukan spasi akhir (belum diperbaiki).
- Belum diuji siapa pun: pembaca layar, Safari/iOS, perangkat fisik (bagian pengguna).

## Keputusan pengguna yang masih terbuka
Persetujuan eksplisit atas perubahan kontrak P6a (`schools` dan `notice` pada sekolah ganda menggantikan 400); sisa P5-E (mode non-portal/demo dan empat tes emulator-browser lama); pembatasan laju endpoint rangkuman; penghapusan worktree agen di `../abc-msa-wt/`; push (`development` di depan `origin`).

## Serah terima
Path di-commit: `msa-session.js`, `msa-dashboard.js`, `msa-shell.css`, `identity-review.html`, `tests/msa-portal-browser.mjs`, dan berkas ini. Perubahan lokal sesi lain (perencanaan: `MSA_ACCOUNT_ARCHITECTURE.md`, `PROJECT_STATUS.md`, `README.md`, `docs/status/2026-11-14-claude-audit-brief-msa.md`, `docs/status/2026-11-14-claude-grand-plan-msa.md`) tidak disentuh dan tidak ikut commit. Tidak ada push/merge/deploy.
