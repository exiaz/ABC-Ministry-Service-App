# UI 2C: halaman Penugasan, Divisi dan Tag — brief worker UI

Dari: Claude (orkestrator) · Untuk: worker Sonnet 5.5 (write, worktree, **tanpa shell**) · Baseline: HEAD saat delegasi · Tanggal: 17 November 2026
Baca dulu: `AGENTS.md`, `docs/ui-overhaul/prompts/00-aturan-worker.md`, **`docs/ui-overhaul/SPEC-M2-M3.md` (mengikat; layar M3A–M3F, koreksi K1–K5)**, kontrak API `docs/status/2026-11-17-codex-2c-api-penugasan.md` bagian "Kontrak yang berubah", "Batas implementasi" dan "Kebutuhan integrasi (UI 2C)", dan contoh halaman `msa-access.html` + `msa-access.js`.
Mockup pengguna (artboard M3A–M3F, "M3 · Keadaan khusus"): `mockup ui_ux/MSA UI UX overhaul · Mockup M2 dan M3.html` — baca bagian yang perlu saja.

## Lingkup
- `msa-assignments.html` + `msa-assignments.js` (baru), tab berhash:
  - **Pelayanan** (M3A): pilih pelayanan; PIC pelayanan, Divisi (kartu dapat dilipat), Tim; "Tambah ke tim"; menu `⋯` per orang (Pindahkan ke divisi lain, Akhiri penugasan); status ikon + teks; jumlah tim dari API.
  - **Dialog tugaskan** (M3B): cari kandidat (API), mulai baca-saja, batas akhir + teks batas **dari pratinjau server**, alasan wajib, kartu **Dampak dari server**, tombol "Tugaskan <nama>"; kandidat tidak memenuhi syarat menampilkan alasan server dan tombol nonaktif.
  - **Program** (M3D): satu aksi utama di kepala; aksi per kartu sekunder (koreksi K2).
  - **Mentor** (M3C): **baca-saja** (Mentor tetap + tanggal efektif) karena mutasi Mentor belum tersedia di API; tampilkan keterangan "Penggantian Mentor menyusul" tanpa tombol yang menyiratkan bisa.
  - **Divisi** (M3E): kelola hanya bila API mengizinkan (staf bertag fulltimer); selain itu baca-saja dengan "Dikelola staf fulltimer".
  - **Tag** (M3F): Superadmin mengelola katalog (palet tetap, tingkat pemasangan); pengelola/supervisor memasang/melepas tag yang diizinkan dengan alasan; tidak dapat memilih diri sendiri.
  - Banner keadaan khusus "N penugasan perlu ditugaskan ulang" + satu aksi utama.
- `ui/msa-assignments.css` (baru), dicakup kelas body halaman, token/komponen Pil yang ada.
- `tests/msa-assignments-browser.mjs` (baru): tiru penyiapan `tests/msa-access-browser.mjs` dengan `ABC_MSA_AUTHZ=1` + `ABC_MSA_AUTHZ_M3=1`, data fiktif; cakup tugaskan PIC + tim dengan pratinjau, kandidat tidak memenuhi syarat, akhiri penugasan, divisi (diizinkan/ditolak), tag (pasang, tolak diri sendiri), keadaan ditolak/kosong/galat (route mock), tangkapan 360/390/768/1365 tanpa overflow, target ≥48 px, teks ≥12 px, sembunyikan `#msa-navigation` saat `fullPage`.
- Laporan `docs/status/2026-11-17-claude-m3-ui-worker.md`.

## Aturan
- Tanpa nama peran teknis atau daftar izin di layar; label tugas saja. Teks batas/dampak/alasan selalu dari server. Teks Indonesia, satu aksi utama merah per layar.
- Jangan sentuh: `backend/`, `admin-server.mjs` (pendaftaran aset oleh orkestrator; catat di laporan), `msa-session.js`, `msa-shell.css`, `ui/msa-admin.css`, `ui/msa-partners.css`, halaman lain, tes lama.
- Tanpa shell; orkestrator menjalankan tes. Tidak commit/push.
