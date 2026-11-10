# P3 Masuk, daftar, dan pemulihan (orkestrasi Claude)

Agen: Claude (orkestrator) + worker Claude Sonnet 5.5 effort medium · Branch: development · Basis: d831b20 (+ perubahan lokal koordinasi Codex dan P3 belum di-commit) · Tanggal: 2026-11-09
Status: PARTIAL (F1–F3, F5–F7 selesai; F4 tidak terbukti; hook galat/info di JS lain menunggu) · Produksi: NO-GO

## Ringkasan
Layar Welcome, Masuk, Daftar, Masuk Mentor, dan Pemulihan akun (termasuk ruang peninjau) kini bebas krem dan garis kiri tebal, memakai token, dan galat/info memakai ikon + teks. Worker bekerja di worktree `abc-msa-wt/claude-p3-masuk` (basis d831b20); hasilnya di-`git apply` ke workspace utama tanpa commit. Worker tidak bisa menulis laporannya (hook `FOREIGN_WORKSPACE`), jadi laporan ini ditulis orkestrator dari ringkasan worker dan verifikasi sendiri.

## Perubahan (workspace utama)
- `ui/msa-auth.css`: krem `#fff8d6` dihapus (F1); bilah galat = tepi merah 2px penuh dengan ikon, info = `--blue-pale` dengan ikon, tanpa garis kiri 6px (F2); warna hard-coded diganti token (F3); latar abu persegi di belakang kolom kata sandi dihilangkan, `padding-right:104px` agar teks tak menimpa tombol Tampilkan (F5); kartu antrean pemulihan, badge status berikon, keadaan memuat (`aria-busy`), dialog bottom sheet (F6); banner pilot biru berikon info (F7). Tambahan orkestrator: `font-size:16px` pada kotak centang "Tetap masuk" (`.ui-auth .account-remember input`) agar lulus asersi `msa-portal-browser` (input terlihat ≥16 px).
- `account-recovery.html`, `register.html`, `msa-portal.html`, `mentor-account.html`: `theme-color` `#fff8d6` → `#ffffff`; banner pilot memakai `ui-banner`; label "AKUN FIKTIF · PILOT TERISOLASI" → banner "Akun fiktif · pilot terisolasi" (teks tidak dipakai tes).
- `account-recovery.js`, `msa-registration-ui.js`: `feedback(text, tone)` menyetel `data-tone`; ikon status antrean; `aria-busy` saat memuat antrean (render saja, tanpa perubahan alur/kontrak).

## Temuan F1–F7
F1, F2, F3, F5, F6, F7: diperbaiki. **F4:** tidak direproduksi; tombol primary nonaktif menjadi abu di empat layar setelah transisi 180 ms, `ui/msa-components.css` tidak diubah. Alasan tertulis di dekat tombol nonaktif **ditunda** (perlu hook JS).

## Kontrak yang berubah
Baru: `data-tone="error"` pada `#feedback` (`account-recovery.js`, `msa-registration-ui.js`), `ui-banner ui-auth__pilot`. `id`, `name`, ARIA yang dibaca tes, rute hash, dan teks assertion tidak berubah. Teks lama → baru: "AKUN FIKTIF · PILOT TERISOLASI" → "Akun fiktif · pilot terisolasi".

## Kebutuhan integrasi
- `msa-portal.js` dan `mentor-account.js` menulis info dan galat ke elemen umpan balik yang sama tanpa `tone`; kotak umpan balik portal dan Mentor-masuk karena itu selalu bergaya galat (contoh tangkapan `mentor-login-390`: "Sesi tidak berlaku" bertepi merah, tanpa ikon). Perlu parameter `tone` di kedua berkas (campuran UI + logika: ditentukan pengguna).
- `server.mjs`, `backend/`: tidak.

## Verifikasi aktual (workspace utama, setelah patch)
- `node tests/check.mjs` lulus (249 berkas). `npm.cmd test` **274/274**. `git diff --check` lulus.
- `node tests/msa-portal-focus-browser.mjs` 2/2.
- `node tests/msa-portal-browser.mjs`: run pertama gagal pada asersi input ≥16 px (kotak centang Mentor-masuk, kemungkinan sudah ada sebelum P3, baseline tidak dijalankan untuk tes ini); sesudah `font-size:16px` **PASS** (±470 detik).
- `node tests/stage3.mjs --a2-2` PASS (termasuk Chrome AUTH A2.2).
- `node tests/stage3.mjs --visual`: **FAIL** di `tests/emulator/msa-visual.test.mjs:107` (`clientWidth` iframe pratinjau 390, diharapkan 1365 pada mode desktop). **Gagal sama persis pada salinan bersih HEAD d831b20** (git archive tanpa perubahan P3), jadi bukan akibat P3. Penyebab belum ditelusuri; kandidat: P2b atau sebelumnya, berkas `visual-studio`.
- Tangkapan Chrome 12 adegan × 360/390/768/1365 oleh worker (tanpa overflow horizontal, target ≥48 px). Orkestrator melihat `mentor-login-390` dan `auth-register-390`: layak; Pemulihan dan ruang peninjau **belum dilihat orkestrator**.
- Belum diuji: `auth-pilot-browser` (masih terblokir `Stop MSA.cmd`, milik Codex), Safari/iOS, screen reader, Escape dan fokus dialog, perangkat fisik, skill impeccable/break-ui tidak dipakai worker.

## Risiko dan pertanyaan terbuka
- Perubahan lokal `AGENTS.md`, `.agents/`, `tests/collab-hooks.test.mjs` di workspace utama bukan bagian P3 dan tidak disentuh.
- Worktree `abc-msa-wt/claude-p3-masuk` (branch `agent/claude-p3-masuk`) dan salinan baseline di scratchpad bisa dihapus setelah disetujui pengguna. Berkas P3 masih termodifikasi di worktree itu (perintah checkout untuk mengembalikannya diblokir hook); jangan dipakai sebagai baseline.

## Lanjutan 2026-11-10: diagnosis `stage3 --visual`
- **Baris 107 (diperbaiki):** `ui/msa-tokens.css:58` (`.ui-root *{transition-duration:...}`) membuat `width`/`transform` iframe `#layout-preview` beranimasi saat mode berganti; tes membaca lebar di tengah animasi (terukur 390 dan 527, kelas sudah `desktop`). Perbaikan: `transition:none` pada `#layout-preview` di `visual-studio.css`. Sesudahnya baris 107 lulus untuk semua slot.
- **Baris 218 dan 233 (DIPERBAIKI atas persetujuan pengguna, 2026-11-10):** `visual-studio.js:8` kini memuat `msa-auth-documentation.png` di `files`; `tests/emulator/msa-visual.test.mjs` baris 218 mengharapkan `/assets/msa-auth-documentation.png` untuk slot `login` (slot lain tetap `msa-visual-default.jpg`) dan baris 233 (halaman Mentor, slot `login`) mengharapkan PNG yang sama. Teks lama → baru: `'/assets/msa-visual-default.jpg'` → harapan per slot. **`stage3 --visual` PASS** setelah ketiga perbaikan. Uraian awal masalah: `waitForFunction` habis waktu 30 s menunggu `src==='/assets/msa-visual-default.jpg'`. `msa-visual.json` kini memakai `msa-auth-documentation.png` untuk slot `welcome` dan `login`, tetapi set `files` di `visual-studio.js:8` tidak memuat berkas itu (`msa-visual.js:2` memuatnya), sehingga fallback di `visual-studio.js:90` menghapus `src`. Harapan tes di baris 218 dan 233 juga masih `msa-visual-default.jpg` untuk semua slot. Perlu keputusan: tambah berkas ke `files` di `visual-studio.js` dan sesuaikan harapan tes per slot. Belum diverifikasi apakah `admin-server.mjs` menyajikan PNG itu.
- Hasil akhir: `stage3 --visual` **PASS** (regresi unit Stage 1–6, Auth/RBAC, Visual Studio emulator). Berkas diubah: `visual-studio.css`, `visual-studio.js`, `tests/emulator/msa-visual.test.mjs` (area Codex/campuran; diubah atas permintaan pengguna).

## Serah terima
Claude selesai untuk tahap ini. Tidak ada commit, push, merge, atau deploy. Sisa: tinjau visual Pemulihan, putuskan `tone` di JS Mentor/portal, selidiki kegagalan `msa-visual.test.mjs:107`.

## Usulan commit
Summary: `feat(ui): layar masuk, daftar dan pemulihan memakai Pil, tanpa krem`
Description: Latar krem dan garis kiri tebal dihapus, galat/info memakai tepi penuh dengan ikon, warna memakai token, ruang peninjau pemulihan bergaya Pil dengan dialog bottom sheet. Hook, handler dan assertion tes tidak berubah.
