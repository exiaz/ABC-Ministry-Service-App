# M1 UI: pemilih organisasi (1E) dan halaman "Akses efektif" (1D) — brief worker UI

Dari: Claude (orkestrator) · Untuk: worker Sonnet 5.5 (write, worktree) · Baseline: `4bad49f` · Tanggal: 16 November 2026
Baca dulu: `AGENTS.md`, `docs/ui-overhaul/prompts/00-aturan-worker.md`, **`docs/ui-overhaul/SPEC-M1-organisasi-akses-efektif.md` (mengikat)**, kontrak API di `docs/status/2026-11-16-codex-1de-api-organisasi-akses.md` bagian "Kontrak yang berubah", dan `docs/status/2026-11-16-claude-1de-integrasi.md`.

## Prinsip utama
- **Flag mati = tampilan tidak berubah sama sekali.** Semua UI baru hanya muncul bila profil sesi memuat `organizations` (hanya terjadi dengan `ABC_MSA_AUTHZ=1` di namespace `test-*`). Tanpa `organizations`, `mountMsaShell`, Beranda dan seluruh halaman berperilaku seperti sekarang; tes browser portal lama harus tetap lulus tanpa diubah.
- Tampilan tidak menyiratkan izin atau data yang tidak dikirim server. Teks alasan/izin/penugasan dipakai apa adanya dari server.
- **Jangan** menampilkan "Superadmin absolut; pembatasan tidak berlaku": `superadmin:true` di inspektor belum berarti itu. Untuk akun Superadmin tampilkan saja keputusan per izin dari server dan pil "Superadmin".
- Teks Indonesia, token/komponen Pil yang ada (`ui/msa-tokens.css`, `ui/msa-components.css`), mobile-first 360 px, target ≥48 px, ikon + teks untuk status, `prefers-reduced-motion`.

## Berkas yang boleh ditulis
- `msa-session.js`: (a) `msaFetch` menambah header `X-MSA-Organization: <id>` pada permintaan portal bila ada organisasi aktif; (b) kapsul organisasi + lembar pilih organisasi di kerangka (`mountMsaShell`); (c) penanganan 403 dengan `code:'organization-revoked'` (buka lembar wajib-pilih, kosongkan isi). Simpan organisasi aktif di `sessionStorage` per uid (hanya id; bukan kontrol akses). **Gunakan kembali** pola lembar Modul yang ada (Escape, Tab terkurung, klik luar, `sheetLocked`, pembersihan di `shellCleanup`); jangan menulis perangkap fokus kedua yang berbeda perilaku. Akun menu: bila `organizations` ada dan `role` tidak ada, tampilkan hanya `@username` (jangan `msaRoleLabel(undefined)`).
- `msa-portal.js`: hanya bagian Beranda bila `organizations` ada: eyebrow tidak memakai `role` untuk non-Superadmin; kartu "Organisasi aktif", "Penugasan aktif" (label + "sampai <tanggal>"), "Modul aktif di organisasi ini" sesuai SPEC bagian 2. Jangan ubah alur login/logout.
- `msa-access.html` + `msa-access.js` (baru): halaman Superadmin sesuai SPEC bagian 3, memakai `GET /api/portal/access/accounts?q=&category=` dan `GET /api/portal/access/accounts/:uid/organizations/:orgId` lewat `msaFetch`. Daftar organisasi untuk langkah 2 diambil dari `profile.organizations`. Non-Superadmin (`profile.role!=='superadmin'` atau 403): keadaan ditolak tanpa permintaan data. Ikuti struktur halaman portal lain (mis. `msa-dashboard.html/js`: `resumeMsaSession`, `mountMsaShell`, `data-msa-portal`).
- `msa-shell.css`, `ui/msa-admin.css` (gaya kapsul, lembar, halaman akses; dicakup selektor halaman/kelas baru).
- `tests/msa-access-browser.mjs` (baru): tes browser memakai pilot portal dengan `ABC_MSA_AUTHZ=1` di namespace `test-*`, meniru penyiapan `tests/msa-portal-browser.mjs` (helper, emulator, data fiktif). Cakup: kapsul + lembar (Escape, Tab, klik luar, kunci gulir), ganti organisasi mengirim header, `organization-revoked` membuka lembar wajib-pilih, non-Superadmin tanpa `role` di UI, halaman akses: cari akun → pilih organisasi → daftar keputusan dengan ikon + teks, keadaan ditolak non-Superadmin, tangkapan 360/390/768/1365 tanpa overflow dan target ≥44 px.
- `docs/status/2026-11-16-claude-m1-ui-worker.md` (laporan).

Dilarang: `backend/`, `admin-server.mjs`, `server.mjs`, `sw.js`, `package.json`, `tests/msa-portal-browser.mjs`, `tests/stage3.mjs`, `.agents/`, `AGENTS.md`. Pendaftaran aset `msa-access.html/js` di `admin-server.mjs` dilakukan orkestrator; catat di laporan.

## Verifikasi
Anda tidak punya shell. Periksa ulang sintaks dengan membaca kode; orkestrator menjalankan `npm.cmd run check`, `npm.cmd test`, `tests/msa-portal-browser.mjs` (flag mati) dan tes browser baru (flag hidup). Laporan wajib memuat Kontrak yang berubah, Kebutuhan integrasi (pendaftaran aset), Serah terima, dan daftar keputusan desain yang menyimpang dari SPEC beserta alasannya. Tidak commit/push.
