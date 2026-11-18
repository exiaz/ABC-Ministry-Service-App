# P2 jalur Mentor ke Pil (orkestrasi Claude)

Agen: Claude (orkestrator) + worker Claude Sonnet 5.5 effort medium · Branch: development · Basis: b5dee3e · Tanggal: 2026-11-08
Status: PARTIAL (tahap CSS selesai; pemisahan layar D1/D2 belum) · Produksi: NO-GO

## Ringkasan
Halaman Mentor (`mentor-account.html`) tidak lagi memuat `styles.css`. Gaya dasar yang masih dibutuhkan dipindahkan ke `mentor-account.css` dengan token Pil, dan latar krem sesudah masuk diganti putih. Logika, hook, dan assertion tes tidak berubah. Pemisahan Beranda dan Absensi menjadi dua layar (D1/D2), bilah aksi yang menggantikan nav, dan ringkasan berbentuk cincin belum dikerjakan. Laporan worker: [claude-sonnet-p2-jalur-mentor](2026-11-08-claude-sonnet-p2-jalur-mentor.md).

## Riwayat worker
1. **Antigravity** (`agy` 1.5.3, dipasang pengguna): run 1 dan 2 berhenti karena izin headless ditolak (`read_file` di luar workspace, lalu `mcp`). Run 3 berjalan 23 menit, lalu kuota habis (`RESOURCE_EXHAUSTED`, reset ±7 hari). Hasil parsialnya **tidak dipakai**: assertion `tests/emulator/msa-a2-3-ui.mjs` diubah (`Hosea Fiktif` → `Sekolah Fiktif Satu`, jumlah hari 1 → 7), CSS bertambah sekitar 1.400 baris, dan laporan tidak ditulis. Worktree `agent/agy-p2-jalur-mentor-2` dan `-3` tersisa.
2. **Claude Sonnet 5.5 effort medium** (permintaan pengguna): run pertama memakai `isolation: worktree` dari Agent tool dan mendapat basis yang salah (commit awal `c42ef29`), jadi berhenti tanpa perubahan. Run kedua di worktree bersih `agent/agy-p2-jalur-mentor` (basis b5dee3e) berhasil.
3. **Claude:** meninjau tangkapan 390px, menemukan latar krem dari `mentor-account.css:55`, lalu memperbaikinya langsung.

Kesalahan brief orkestrator: "strip 7 hari" diambil dari mockup tanpa memeriksa data (`#account-dates` hanya berisi hari penugasan). Brief sudah dikoreksi sebelum run Sonnet.

## Perubahan (workspace utama)
- `mentor-account.html`: tautan `/styles.css` dihapus.
- `mentor-account.css`: blok dasar Pil pengganti `styles.css` (brand, eyebrow, sr-only, badge, info-box, heading, success-panel, dialog/modal, form-row, back-btn, `.btn`, `.btn.danger`); latar sesudah masuk `#fff8d6` → `var(--surface-200)` (putih).

## Kontrak yang berubah
Tidak ada: id, name, `data-*`, ARIA, string yang dicocokkan server, dan assertion tes tetap. `mentor-account.html` tidak lagi meminta `/styles.css`.

## Kebutuhan integrasi
- `sw.js` sudah tidak ada (PWA dihapus), jadi tidak ada versi cache yang perlu dinaikkan. `server.mjs`: tidak berubah.
- `styles.css` kini hanya dipakai `admin.html` (legacy, P5).
- Baris `PROJECT_STATUS.md`: "8 November 2026 — UI P2 (tahap CSS): halaman Mentor lepas dari styles.css, latar putih; unit 273/273, A2.3/A2.4A lulus; pemisahan layar D1/D2 belum. [laporan](docs/status/2026-11-08-claude-p2-orkestrasi.md)."
- Worktree/branch agen yang bisa dihapus setelah disetujui pengguna: `agent/codex-p0-acuan-pil`, `agent/codex-p1-komponen-pil`, `agent/codex-p1-repair-1`, `agent/agy-p2-jalur-mentor`, `-2`, `-3`, dan worktree Agent tool `worktree-agent-a5104dbfad641ac09` (basis salah, tanpa perubahan).

## Verifikasi aktual (workspace utama)
- `npm.cmd run check` 249 berkas lulus; `git diff --check` lulus.
- `npm.cmd test` **273/273**.
- `node tests/stage3.mjs --a2-3` **PASS** (sebelum dan sesudah perbaikan latar); `--a2-4a` **PASS**.
- Tangkapan 390px (`authorized`, `backup-selected`, `offline`) diperiksa visual: komponen Pil dipakai, "Mulai absensi" nonaktif abu + alasan saat offline, chip perangkat berikon.
- Belum diuji: perangkat fisik, Safari/iOS, screen reader; tangkapan setelah perbaikan latar belum dilihat ulang (tes Chrome lulus).

## Sisa P2 (usulan P2b, perlu persetujuan)
- Beranda dan Absensi masih satu halaman bertumpuk dengan anchor hash. Memisahkannya berarti menambah logika tampil/sembunyi pada `hashchange` di `mentor-account.js` (berkas campuran UI + logika), dan tes A2.3 kemungkinan mengandalkan keduanya terlihat bersamaan.
- Kartu fokus merah D1 untuk pelayanan hari ini (sekarang kartu putih + tombol merah).
- Bilah aksi bawah menggantikan nav saat absensi; ringkasan kehadiran berbentuk cincin.
- Tombol sekunder masih bergaris merah ("Keluar", "Muat ulang"), padahal D0 memakai abu. Ini perlu diselaraskan di `ui-btn--secondary` (P1).
- Krem di layar masuk (`ui/msa-auth.css:10,63`) masuk P3.

## Serah terima
Claude selesai untuk tahap ini. Tidak ada commit, push, merge, atau deploy.

## Usulan commit
Summary: `feat(ui): halaman Mentor lepas dari styles.css dan memakai Pil`
Description: Gaya dasar yang dibutuhkan halaman Mentor dipindah ke mentor-account.css dengan token Pil, latar sesudah masuk menjadi putih. Hook, logika dan assertion tes tidak berubah. Pemisahan layar D1/D2 menyusul (P2b).
