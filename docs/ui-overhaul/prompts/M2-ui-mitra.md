# UI 2A: halaman Mitra dan Jenis mitra — brief worker UI

Dari: Claude (orkestrator) · Untuk: worker Sonnet 5.5 (write, worktree, **tanpa shell**) · Baseline: HEAD saat delegasi · Tanggal: 17 November 2026
Baca dulu: `AGENTS.md`, `docs/ui-overhaul/prompts/00-aturan-worker.md`, **`docs/ui-overhaul/SPEC-M2-M3.md` (mengikat; layar M2A, M2A-tambah, M2B, M2E, koreksi K1–K6)**, kontrak API di `docs/status/2026-11-17-codex-2a-api-mitra.md` bagian "Kontrak yang berubah" (rute di bawah `/api/stage9a/`, bentuk respons), dan contoh halaman portal yang sudah jadi: `msa-access.html` + `msa-access.js` (pola `resumeMsaSession`, `mountMsaShell`, `msaFetch`, keadaan ditolak/galat/memuat).
Mockup pengguna (acuan visual, artboard M2A varian 1 kartu, M2B, M2E, "M2 · Keadaan wajib"): `mockup ui_ux/MSA UI UX overhaul · Mockup M2 dan M3.html` — berkas besar; baca bagian yang perlu saja.

## Lingkup
- `msa-partners.html` + `msa-partners.js` (baru): direktori mitra (kartu varian 1, cari, filter Jenis/Area/Status sebagai chip, kartu jumlah mitra aktif hanya bila API mengirimnya), lembar "Tambah mitra" dengan peringatan duplikat lunak + tautan "Lihat <mitra>", detail mitra (kepala, kontak dengan tautan `https://wa.me/<nomor>` dan `mailto:` atau kartu gembok bila API tidak mengirim kontak, riwayat pelayanan, "Arsipkan mitra" + lembar konfirmasi + aktifkan kembali), ubah mitra, tambah/ubah/arsip kontak, tandai kontak utama. Detail dapat berupa tampilan dalam halaman yang sama (hash rute) agar tidak perlu halaman ketiga.
- `msa-partner-kinds.html` + `.js` (baru): Jenis mitra (Superadmin): daftar, tambah, ganti label, urutan naik/turun, arsip; jenis terpakai tidak dapat dihapus. Non-Superadmin/403: keadaan ditolak tanpa data.
- `ui/msa-partners.css` (baru): gaya kedua halaman, dicakup kelas body halaman; gunakan token/komponen Pil yang ada (`ui-btn`, `ui-card`, `ui-chip-row`, `ui-search`, `ui-state`, dst.).
- `tests/msa-partners-browser.mjs` (baru): tiru penyiapan `tests/msa-access-browser.mjs` (pilot portal, `ABC_MSA_AUTHZ=1` + `ABC_MSA_AUTHZ_M3=1`, data fiktif). Cakup: daftar + cari + filter, tambah dengan duplikat lunak, detail dengan kontak (pengguna berizin) dan kartu gembok (tanpa izin), arsip + konfirmasi, jenis mitra Superadmin, keadaan ditolak/kosong/galat (route mock), tangkapan 360/390/768/1365 tanpa overflow, target ≥48 px, teks ≥12 px, sembunyikan `#msa-navigation` saat tangkapan `fullPage`.
- Laporan `docs/status/2026-11-17-claude-m2-ui-worker.md`.

## Aturan
- Teks Indonesia; tidak menampilkan izin/data yang tidak dikirim API; kontak tidak pernah dirender dari sumber lain; satu aksi utama merah per layar; status ikon + teks.
- Jangan sentuh: `backend/`, `admin-server.mjs` (pendaftaran aset dilakukan orkestrator: catat di laporan), `msa-session.js`, `msa-shell.css`, `ui/msa-admin.css`, berkas halaman lain, tes lama.
- Anda tidak punya shell: periksa sintaks dengan membaca; orkestrator menjalankan semua tes. Tidak commit/push.
