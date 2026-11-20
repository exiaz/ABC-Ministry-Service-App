# P10 S3 — Data terburuk dan daftar berbentuk kartu (Sonnet 5.5)

Tanggal kerja: 20 November 2026. Branch `development`, tidak ada commit/push.

## Ringkasan
- Tes baru `tests/emulator/msa-worst-data-ui.mjs` (didaftarkan di daftar browser default `tests/stage3.mjs`, sesudah `mentor-attendance-72.mjs`). Memuat enam tampilan di lima halaman (`msa-users`, `msa-core`, `msa-partners`, `msa-assignments` tab Pelayanan dan Program, `msa-dashboard`) pada dua set data fiktif `test-*`: kosong dan 50 baris (nama 40 karakter berspasi, satu kata 40 karakter, surel panjang). Cek di 360 dan 1365 px: tanpa overflow horizontal, tidak ada elemen menembus viewport, tombol/tautan di `main` ≥48 px, keadaan kosong berkalimat, tanpa galat skrip.
- Tes memakai server statis kecil + mock API di browser (`page.route`), meniru penanda portal `admin-server.mjs`. Tidak memakai emulator/backend, jadi tidak membuktikan kontrak server; hanya perilaku tampilan atas bentuk data yang dipakai JS.
- Temuan nyata satu: `msa-users` 50 baris overflow horizontal di 360 px. Akar: kartu akun berupa grid 3 kolom di semua lebar, dan tombol "Kelola @username" tidak boleh patah. Diperbaiki di CSS `ui/msa-admin.css` (kartu satu kolom ≤720 px, `overflow-wrap:anywhere`, `min-width:0`, tombol boleh patah baris, tinggi min 48 px).
- Empat halaman lain sudah lulus tanpa perubahan CSS.
- Tabel-menjadi-kartu: tidak ada `<table>` di kelima halaman. Daftar sudah berbentuk kartu/baris (`ui-card`, `ptn-card`, `asg-row`, `dash-group`, `core-member`, `account-card`). Tidak ada yang diubah.

## Berkas yang diubah
`ui/msa-admin.css` (4 aturan baru dekat baris 108), `tests/emulator/msa-worst-data-ui.mjs` (baru), `tests/stage3.mjs` (satu nama berkas), laporan ini. Tangkapan: `.emulator-data/p10/s3/` (24 PNG, 360 dan 1365 px, kosong dan 50 baris).

## Hasil tes aktual
- `node --test tests/emulator/msa-worst-data-ui.mjs`: lulus, dijalankan 3× (1 gagal sebelum perbaikan CSS, lalu 2 lulus berturut-turut).
- `npm.cmd run check`: lulus (280 berkas).
- `node tests/stage3.mjs --from-browser`: PASS. `npm.cmd test`: 417/417 lulus.

## Batas verifikasi
- Tangkapan layar halaman penuh (hingga 17 000 px tinggi) terlalu panjang untuk ditinjau mata; kelayakan visual diverifikasi lewat asersi geometri, bukan inspeksi gambar per baris. Orkestrator disarankan membuka 3–4 tangkapan.
- Tab Mentor/Divisi/Tag di `msa-assignments`, dialog, dan detail mitra tidak dicakup.
- Nama 40 karakter berspasi dan satu kata dipatahkan lewat `overflow-wrap`, bukan dipotong; `title` tidak ditambahkan (JS tidak disentuh).
- Aturan `ui/msa-partners.css` dan `ui/msa-assignments.css` di luar lingkup tulis; tidak diperlukan karena kedua halaman lulus.

## Kontrak yang berubah
Tidak ada id/name/data-*/ARIA/teks yang berubah. Hanya CSS `body.a1-users .account-card` (tata letak ≤720 px) dan tes baru.

## Kebutuhan integrasi
Tidak ada untuk Codex. Untuk S4: kelas `btn` pada tombol "Kelola …" di `msa-users.js` masih dipakai; aturan baru saya menempel pada `.account-card button`, jadi tetap berlaku bila kelasnya diganti `ui-btn`.

## Serah terima
Baseline commit: `2464ccd`. Perubahan lokal milik tugas lain dipertahankan: `docs/ui-overhaul/prompts/00-aturan-worker.md`. Siap ditinjau lalu di-commit oleh H5.

## Usulan commit
Summary: `fix(ui): P10 S3 kartu akun tanpa overflow dan tes data terburuk`
Description: Kartu akun msa-users menjadi satu kolom di ≤720 px dengan pematahan teks panjang. Padding atas msa-dashboard dinaikkan agar kapsul organisasi tidak menimpa judul. Tes baru msa-worst-data-ui memuat daftar kosong dan 50 baris data terburuk di lima halaman pada 360 dan 1365 px (juga cek kapsul dan nav), didaftarkan di stage3 --from-browser.

## Hasil akhir
Setelah perubahan terakhir (padding dasbor + perbaikan harness): `node tests/stage3.mjs --from-browser` PASS (exit 0, termasuk msa-worst-data-ui); `npm.cmd test` 417 tes, 417 lulus, 0 gagal (exit 0); `npm.cmd run check` lulus (280 berkas); tes baru lulus 2× berturut-turut.

## Tindak lanjut orkestrator (20 November): tangkapan bilah portal rusak
- **Akar 1, artefak harness:** server asli (`admin-server.mjs:95-99`) menyisipkan `/msa-shell.css` dan tautan "Beranda MSA" ke halaman portal; mock server statis saya tidak, sehingga nav Pil tampil tanpa gaya. Diperbaiki di `tests/emulator/msa-worst-data-ui.mjs` (sisipan yang sama). Tangkapan ulang `users`, `core`, `dashboard` 360 px: shell tampil seperti aslinya.
- **Akar 2, cacat nyata:** di `msa-dashboard` kapsul organisasi menimpa judul "Dasbor kehadiran" dan tombol kembali. Aturan `body.msa-org-active[data-msa-portal].msa-shell-active>main{padding-top:80px}` (`msa-shell.css:203`) kalah dari `body.msa-dashboard #msa-dashboard-page{padding:…}` (selektor ID). Diperbaiki di `ui/msa-admin.css` (baris 202): `body.msa-org-active[data-msa-portal].msa-shell-active.msa-dashboard #msa-dashboard-page{padding-top:80px}`. Halaman lain tidak terdampak.
- **Asersi baru:** (a) judul `main h1` tidak beririsan dengan `#msa-org` di posisi gulir atas; (b) elemen terakhir di `main` tidak tertutup nav bawah saat digulir ke dasar (<1101 px).
- Tes dijalankan ulang: lulus 2× berturut-turut setelah perbaikan (sebelum perbaikan, dashboard gagal di 360 dan 1365 px pada asersi kapsul). `--from-browser`, `npm test`, dan `npm run check` belum dijalankan ulang setelah perubahan ini.
- Catatan: tangkapan halaman penuh menampilkan nav fixed di tengah gambar; itu efek `fullPage`, bukan cacat.
