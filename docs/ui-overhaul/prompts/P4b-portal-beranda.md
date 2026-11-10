# P4b · Portal Admin: kerangka navigasi dan Beranda (D5, D10)

Worker: Claude Sonnet 5.5 (effort medium) · Mode: write · Ukuran: sedang
Baca dulu: `docs/ui-overhaul/prompts/00-aturan-worker.md`, BRIEF 3.4–3.6 dan 3.8, mockup `.emulator-data/mockup-p4/D5-beranda-admin-ponsel.jpg` dan `D10-beranda-admin-desktop.jpg` (disalin orkestrator ke worktree), `index.html` + `ui/pil.css` view Beranda Admin (referensi hidup, datanya fixture).

## Tujuan
Admin yang masuk ke portal langsung melihat pelayanan terdekat dan satu aksi utama, dengan navigasi Pil yang sama di semua halaman `msa-*`.

## Selesai bila
- Ponsel: nav pil putih mengambang tinggi 72 dengan tab aktif kuning dan FAB hitam "Buat" (`#msa-create`) di tengah; konten tidak tertutup nav atau safe-area.
- Desktop ≥1101: sidebar putih 272, item kapsul 52, aktif kuning, kapsul hitam "Buat pelayanan" di dasar. 641–1100: menu sheet (Escape, focus trap, fokus kembali).
- Beranda mengikuti susunan D5/D10: sapaan "Hai, <nama>" + peran; tiga ubin `#portal-stats` (abu, kuning, hitam) lalu daftar kartu pelayanan `#portal-schedule` dengan tautan "Lihat semua". Bila tidak ada pelayanan: keadaan kosong (ikon di lingkaran kuning, judul, petunjuk, satu aksi).
- **Data yang tersedia (diperiksa orkestrator 10 November):** `/api/portal/dispatch/api/stage9b2/dashboard` mengembalikan `upcoming`, `assigned`, `drafts`, `horizonDays`, `organizations[].canCreate`. Ubin tetap menghitung tiga daftar itu dengan label yang ada ("Mendatang", "Tanggung jawab Anda", "Draf perlu ditinjau"). Label mockup "Pelayanan minggu ini" dan "Volunteer bertugas" TIDAK dipakai: angkanya tidak ada di API.
- **Kartu merah "Dasbor kehadiran" dan item nav "Dasbor kehadiran" di mockup TIDAK dibuat** (rutenya belum ada, menunggu P6). Jangan menggantinya dengan kartu merah karangan; Beranda sementara tanpa kartu merah, dan ini dicatat di laporan.
- Tanggal di kanan atas D10 dan rentang "pekan …" hanya ditampilkan bila dihitung dari jam perangkat/`horizonDays`, bukan teks tetap.
- Hanya modul yang ada di `profile.modules` yang tampil; tidak ada tujuan atau angka karangan.

## Lingkup boleh
`msa-shell.css`, `ui/msa-admin.css`, `msa-intake.css` (hanya aturan beranda/kerangka), markup pasca-masuk di `msa-portal.html`, kode render di `msa-portal.js` dan `msa-session.js` (kelas, elemen, teks; BUKAN fetch, penjaga sesi, atau pengalihan).
Dilarang: bagian welcome/masuk (sudah P3), `ui/msa-components.css` kecuali bug terbukti (catat), `backend/`, `*-server.mjs`, `msa-events.*`, `msa-core.*`.

## Pekerjaan
1. Samakan kerangka (`msa-session.js`: `navItem`, grup "Ruang kerja"/"Pengelolaan", `#msa-skip`, `#msa-create`) dengan BRIEF 3.6 memakai komponen `ui-nav*` yang ada. Id dan href tidak berubah.
2. Susun Beranda menurut D5 (ponsel) dan D10 (desktop: judul 32/36 kiri, kontrol kanan, grid 3 kolom jarak 16).
3. Uji data terburuk: nama 40 karakter, 0 modul, 9 modul, judul pelayanan 80 karakter.

## Verifikasi
`node tests/check.mjs`, `npm.cmd test`, `node tests/msa-portal-focus-browser.mjs`, `node tests/msa-portal-browser.mjs`, `node tests/stage3.mjs --a1`, `--a2-2`, `--a2-4b`, `--visual`. Tangkapan 360/390/768/1365: Beranda (terisi, kosong), menu sheet terbuka, fokus keyboard pada nav.
