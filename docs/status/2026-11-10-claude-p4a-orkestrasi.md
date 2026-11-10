# P4a Sapu token CSS lama (orkestrasi Claude)

Agen: Claude (orkestrator) + worker Antigravity (`agy` 1.5.3, headless, tanpa shell) · Branch: development · Basis: 17508f9 · Tanggal: 2026-11-10
Status: IMPLEMENTED, belum di-commit · Produksi: NO-GO

## Ringkasan
Warna hard-coded di enam berkas CSS lama diganti token Pil dan krem `#fff8d6` hilang dari CSS. Worker bekerja 843 detik di worktree `abc-msa-wt/agy-p4a-sapu-token` (branch `agent/agy-p4a-sapu-token`) tanpa masalah login atau kuota; hasilnya di-`git apply` ke workspace utama tanpa commit. Diff persis enam berkas di lingkup, 55 baris diganti 55 baris.

## Perubahan (workspace utama)
| Berkas | Hex sebelum → sesudah (hitungan worker) | Catatan |
|---|---|---|
| `msa-shell.css` | 23 → 0 | `--msa-*` kini menunjuk token; latar `#fff8d6` → `var(--surface-200)` |
| `msa-intake.css` | 20 → 0 | tepi `#8198ab` → `--control-border`; lapisan gelap `#142b4e99` → `rgba(35,31,32,.45)` |
| `msa-visual.css` | 31 → sisa belum dihitung ulang orkestrator | `--visual-*` dan `--msa-*` menunjuk token |
| `visual-studio.css` | 48 → 9 | sembilan warna pratinjau/slot gambar dibiarkan literal; `transition:none` pada `#layout-preview` utuh |
| `mentor-account.css` | 14 → 0 | `#fff`, `#231f20`, `#dae9f6` → token bernilai sama; bayangan krem `rgba(255,248,214,.95)` → putih |
| `account-devices.css` | 18 → 0 | cadangan `var(--token,#hex)` dihapus, termasuk cadangan krem `#e6ddd2` |

**Bukan penggantian nilai-sama saja.** Warna lama tanpa padanan dipetakan ke token terdekat, sehingga tampilan bergeser: merah `#a62e36` → `--primary`; biru `#1455bd`/`#174f91`/`#175c96`/`#173d71` → `--accent-3-text`; kuning/oranye `#f2ca63`/`#ffd05c`/`#ffbf31`/`#f6c352`/`#f4c64f` → `--accent-yellow`; tinta kebiruan/kehijauan → `--ink`/`--ink-muted`; kanvas `#f7f6f1`/`#f8f1df`/`#eeece9` → `--surface-soft`/`--surface-200`.

## Tinjauan orkestrator
- Variabel `--msa-*` dan `--visual-*` dideklarasikan pada `body[data-msa-portal]`, `body.mentor-account`, atau `:is(.msa-portal,.msa-registration,.mentor-account)`, yaitu elemen yang juga memuat token (`.ui-root`/`body.mentor-account`), jadi `var(--token)` terselesaikan. `local-account-setup.html` (tanpa `.ui-root`) tidak cocok dengan selektor yang diubah.
- `account-devices.css` tanpa cadangan hanya dimuat `identity-review.html` dan `mentor-account.html`, keduanya memuat token.
- Tangkapan 390 px sebelum vs sesudah: Beranda portal (`superadmin-390`) dan Kalender (`calendar-390`) berubah krem → putih, tata letak sama. Halaman Mentor sesudah patch (`msa-a2-3-authorized-390`) tampil wajar.
- Belum diperiksa di layar: tepi `#d29200`/`#a96c00` → `--ink` dan latar `#ffe4a0` → `--surface-soft` di `msa-visual.css`; Visual Studio; lebar 360/768/1365. Pada `superadmin-390` sesudah patch terlihat kotak abu samar di belakang FAB nav bawah yang tidak muncul di `calendar-390`; penyebab belum ditentukan.

## Kontrak yang berubah
Tidak ada: selektor, `id`, `name`, `data-*`, ARIA, ukuran, dan teks tidak berubah. Komentar kepala `account-devices.css` diganti ("C10 dengan cadangan nilai…" → "gaya Pil dari ui/msa-tokens.css.").

## Kebutuhan integrasi
- `theme-color` `#fff8d6` masih ada di markup `identity-review.html`, `migration-readiness.html`, `msa-events.html`, `msa-users.html` (di luar lingkup CSS P4a; masuk P4c/P4d).
- `server.mjs`, `backend/`: tidak.

## Verifikasi aktual (workspace utama, sesudah patch)
- `node tests/check.mjs` lulus; `npm.cmd test` **274/274**; `git diff --check` lulus.
- `node tests/stage3.mjs --visual` PASS, `--a2-2` PASS, `--a1` PASS, `--a2-4b` PASS; `node tests/msa-portal-browser.mjs` PASS.
- `node tests/stage3.mjs --a2-3`: run pertama **FAIL** di `tests/emulator/msa-a2-3-ui.mjs:66` (`#account-logout` bukan `document.activeElement` setelah `focus()`); run ulang tanpa perubahan **PASS**. Suite ini juga lulus dua kali pagi ini sebelum P4a. Diperlakukan sebagai kegagalan tidak menetap; penyebab belum ditelusuri, dan belum dapat dipastikan tidak terkait P4a.
- Worker tidak menjalankan tes (headless).
- Belum diuji: `--stage8`, `--stage9*`, `--a2-4a`, `--a2-4c`, `auth-pilot-browser`, Safari/iOS, screen reader, perangkat fisik. Kontras pasangan warna baru tidak dihitung ulang (token memakai pasangan yang sudah ada di BRIEF bagian 4, tetapi latar tempat token dipakai tidak diperiksa satu per satu).

## Risiko dan pertanyaan terbuka
- Pergeseran warna di atas disengaja menuju Pil tetapi belum ditinjau di semua halaman.
- `tests/ui-tokens.test.mjs` termasuk dalam `npm.cmd test` (lulus); tidak dijalankan terpisah.
- Worktree `abc-msa-wt/agy-p4a-sapu-token` masih ada; penghapusan menunggu izin pengguna.

## Serah terima
Claude selesai untuk P4a. Baseline 17508f9. Path: enam berkas CSS di atas dan laporan ini. Tidak ada commit, push, merge, atau deploy.

## Usulan commit
Summary: `refactor(ui): CSS halaman lama memakai token Pil, krem dihapus`
Description: Warna hard-coded di msa-shell, msa-intake, msa-visual, visual-studio, mentor-account dan account-devices diganti token ui/msa-tokens.css; latar krem portal menjadi putih. Selektor, ukuran dan hook tidak berubah. Sembilan warna pratinjau Visual Studio dibiarkan literal.
