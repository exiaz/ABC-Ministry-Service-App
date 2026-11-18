# P4b Kerangka navigasi dan Beranda Admin (orkestrasi Claude)

Agen: Claude (orkestrator) + worker Claude Sonnet 5.5 effort medium (Agent tool, worktree `abc-msa-wt/claude-p4b-portal-beranda`, branch `agent/claude-p4b-portal-beranda`) · Branch: development · Basis: b9f6b1c · Tanggal: 2026-11-10
Status: IMPLEMENTED, belum di-commit · Produksi: NO-GO

## Ringkasan
Beranda portal mengikuti susunan D5/D10: sapaan, tiga ubin (abu, kuning, hitam), daftar kartu pelayanan dengan "Lihat semua", dan keadaan kosong berikon. Kerangka navigasi: pil mengambang sampai 1100 px, sidebar 272 mulai 1101 px dengan kapsul hitam "Buat pelayanan" di dasar, dan menu Modul sebagai lembar menu (Escape, Tab terkurung, fokus kembali) di bawah 1101 px. Worker bekerja ±47 menit lalu satu putaran perbaikan ±5 menit; hasilnya di-`git apply` ke workspace utama tanpa commit. Diff: 4 berkas, 70 baris tambah, 35 hapus.

## Perubahan (workspace utama)
- `msa-portal.html`: urutan Beranda (ubin dulu, lalu judul bagian); `#portal-all` "Lihat semua" baru; penanda "JADWAL & TANGGUNG JAWAB" dihapus.
- `msa-portal.js` (render): sapaan, tanggal dari jam perangkat, nada ubin ketiga `dark`, keadaan kosong `.portal-empty` bila ketiga daftar kosong (tiga paragraf `.msa-empty` tetap di DOM tetapi disembunyikan karena tes menghitungnya).
- `msa-session.js`: titik henti menu `900px` → `1101px`; perilaku lembar menu (Escape, kurungan Tab, klik luar menutup, kunci gulir `body`); label FAB; urutan peran/username di menu akun.
- `msa-shell.css`: aturan Beranda, sidebar ≥1101, override pil 900–1100 px (karena `ui/msa-components.css` memasang sidebar mulai 900 px dan tidak disentuh), kartu pelayanan Beranda sebagai satu tautan dengan cincin fokus `:focus-within`.

## Putaran perbaikan (diminta orkestrator)
1. Tautan kartu transparan menghilangkan cincin fokus → `.portal-event:focus-within` beroutline `--focus-ring`: diperbaiki.
2. Di 390 px pemisah "·" menggantung di awal baris → pemisah dihapus, tanggal di baris sendiri: diperbaiki.
3. Ditemukan worker: di 900–1100 px tombol "Buat" menjadi bilah hitam besar (selektor salah) → diganti `#msa-create`: diperbaiki.

## Kontrak yang berubah
`id`, `name`, `data-*`, ARIA, href dan rute hash dipertahankan. Teks lama → baru (tidak dipakai assertion; semua suite lulus):
- `#portal-title` "Beranda" → "Hai, <username>"; `#portal-intro` "Selamat melayani. Mulai dari jadwal atau ruang pelayanan Anda." → tanggal perangkat.
- `#portal-new` "Buat Pelayanan Baru" → "Buat pelayanan baru", kelas `ui-btn--primary` → `ui-btn--secondary`, disembunyikan ≤1100 px (FAB menggantikannya).
- `#msa-create` (FAB) "Buat" → "Buat pelayanan".
- Elemen baru: `#portal-all`, `.portal-empty`, `.portal-heading-actions`, kelas `portal-schedule--empty`.
- Perilaku: `matchMedia('(min-width: 900px)')` → `1101px` di `msa-session.js` berlaku untuk **semua** halaman portal.

## Sengaja tidak dibuat (kejujuran data)
Kartu merah dan item nav "Dasbor kehadiran", label ubin "Pelayanan minggu ini" dan "Volunteer bertugas", rentang "pekan …", kapsul tanggal kanan atas D10, tab "Akun" di nav bawah (tetap "Modul"). Beranda sementara tanpa kartu merah sampai P6.

## Kebutuhan integrasi
- `server.mjs`, `backend/`: tidak.
- Sapaan memakai `profile.username`; nama tampilan tidak tersedia di profil sesi.

## Verifikasi aktual (workspace utama, sesudah patch akhir)
- `node tests/check.mjs` lulus; `npm.cmd test` **274/274**; `git diff --check` lulus.
- `node tests/msa-portal-focus-browser.mjs` PASS; `node tests/msa-portal-browser.mjs` PASS.
- `node tests/stage3.mjs --visual`, `--a1`, `--a2-2`, `--a2-4b`, `--stage8`, `--stage9a`, `--stage9b2`, `--a2-4c`: semuanya PASS.
- Tangkapan dilihat orkestrator: `superadmin-390` dan `superadmin-1365` (sebelum perbaikan), `superadmin-empty-390` (sesudah, workspace utama), harness worker `h-full-1365` dan `h-full-1000` (API palsu, bukti tata letak saja).
- Di worktree worker `stage3 --visual` gagal (`msa-visual.test.mjs:111`, elemen "not stable"), juga pada kode dasar di worktree itu; di workspace utama lulus. Penyebab di worktree tidak ditelusuri.
- Belum diuji / belum dilihat orkestrator: cincin fokus kartu dan lembar menu 768 px (hanya laporan worker lewat harness); lebar 360; `--a2-3`, `--a2-4a`, `--stage9b1`, `auth-pilot-browser`; Safari/iOS, screen reader, perangkat fisik.

## Risiko dan pertanyaan terbuka
- Tangkapan 1365 dari `msa-portal-browser` diambil saat transisi 180 ms belum selesai (sidebar tampak oval, kapsul pucat); ini sudah ada sebelum P4b dan membuat tangkapan tes itu tidak dapat dipakai menilai sidebar.
- Kunci gulir memakai `document.body.style.overflow`; dilepas di `shellCleanup` dan saat menu tertutup.
- Worker membuat junction `node_modules` di worktree (diabaikan Git). Worktree masih ada; penghapusan menunggu izin pengguna.

## Serah terima
Claude selesai untuk P4b. Baseline b9f6b1c. Path: empat berkas di atas dan laporan ini. Perubahan lokal lain yang belum di-commit: `docs/ui-overhaul/PLAN-migrasi-admin.md` dan laporan P5-0 (keputusan Fase D). Tidak ada commit, push, merge, atau deploy.

## Usulan commit
Summary: `feat(ui): Beranda Admin dan kerangka navigasi portal mengikuti Pil`
Description: Beranda portal memakai sapaan, tiga ubin dan daftar kartu pelayanan dengan keadaan kosong; sidebar 272 mulai 1101 px dengan kapsul Buat pelayanan, nav pil dan lembar menu di bawahnya. Id, rute dan kontrak API tidak berubah. Kartu dan nav Dasbor kehadiran belum dibuat (menunggu P6).
