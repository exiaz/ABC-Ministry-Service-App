# Brief worker P3: layar masuk, daftar, dan pemulihan ke Pil

Kamu worker UI untuk aplikasi ABC Attendance (vanilla HTML/CSS/ES modules, tanpa framework/CDN/build, tanpa dependensi npm baru). Kerja HANYA di worktree yang diberikan, bukan di workspace utama. Jangan mendelegasikan lagi. Jangan commit, merge, push, atau deploy. Semua teks tampilan berbahasa Indonesia; data tes fiktif.

## Baca dulu (wajib)
1. `AGENTS.md` (aturan), `docs/ui-overhaul/BRIEF.md` (sistem Pil, bagian 2 batas lingkup, 3 sistem visual, 7 verifikasi).
2. `docs/status/2026-11-09-claude-p3-rencana.md` (temuan F1–F7 dan kriteria selesai).
3. `ui/msa-tokens.css`, `ui/msa-components.css`, `ui/msa-auth.css`.
Skill yang boleh dipakai bila tersedia: `impeccable` (polish, clarify), `design-skills:accessibility-audit`, `break-ui`. Bila tidak tersedia, lanjut tanpa itu dan catat.

## Lingkup
Boleh diubah: `ui/msa-auth.css`; markup `register.html`, `account-recovery.html`, bagian welcome/masuk `msa-portal.html`, bagian `#account-login` di `mentor-account.html`; kelas dan teks UI yang dibuat `account-recovery.js` dan `msa-registration-ui.js` (render saja). Selektor `#account-login` di `mentor-account.css` hanya bila perlu.
DILARANG: `backend/`, `*-server.mjs`, `firestore.rules`, logika kirim/masuk/sesi/otorisasi, kontrak request/response, `id`, `name`, `data-*`, atribut ARIA yang dibaca JS/tes, rute hash, URL halaman. Teks yang dicek assertion tes hanya diubah bersama tesnya dan dicatat lama → baru. Jangan menyentuh berkas lain.

## Pekerjaan (urut prioritas)
- F1: hapus krem `#fff8d6` (`ui/msa-auth.css:10,63`): latar `var(--surface-200)`, bilah info `var(--blue-pale)`.
- F2: bilah galat/info tanpa garis kiri 6px. Galat (D7b) = tepi merah 2px penuh `--primary`, ikon dari `/assets/icons/ui-sprite.svg` (pakai ikon yang ada; bila tidak ada, ikon inline `aria-hidden`) + teks. Info/status pemulihan = latar `--blue-pale`, tepi tipis, ikon + teks. Status tidak hanya dengan warna.
- F3: ganti warna hard-coded dengan token (`#fff`→`--surface-200`, `#c81e1e`→`--primary`, `#231f20`→`--ink`, `#64a4d9`→`--accent-3`).
- F4: tombol primary nonaktif harus abu (token nonaktif yang ada) dengan alasan tertulis di dekat tombol, di semua layar masuk/daftar/pemulihan. Reproduksi dulu di browser; jangan mengubah `ui/msa-components.css` kecuali terbukti rusak dan catat.
- F5: inset 12–16 px pada pembungkus `auth-password` di `msa-portal.html`.
- F6: ruang peninjau pemulihan: kartu antrean abu `--surface-soft` radius 40 (`--radius-xl`), badge status berikon + teks, keadaan kosong/memuat/galat yang jelas, dialog konfirmasi sebagai bottom sheet (radius atas 40, tombol Batal abu : Simpan merah = 1 : 1,4), Escape menutup dan fokus kembali.
- F7: label "AKUN FIKTIF · PILOT TERISOLASI" menjadi banner biru berikon info seperti BRIEF 3.6.
Satu aksi utama per layar. Angka 16 px minimum pada isian. Target sentuh ≥48 px. Cincin fokus biru dengan celah putih. Hormati `prefers-reduced-motion`.

## Verifikasi (jalankan di worktree, jangan melemahkan tes)
`node tests/check.mjs` (atau `npm.cmd run check`), `npm.cmd test`, `node --test tests/ui-tokens.test.mjs tests/msa-visual-contract.test.mjs`, `node tests/msa-portal-focus-browser.mjs`, `node tests/msa-portal-browser.mjs`. Emulator/browser: namespace `test-*`, port terisolasi; jangan menghentikan proses pihak lain. Tangkapan Chrome 360/390/768/1365 untuk Welcome, Masuk, Masuk dengan galat, Daftar, Pemulihan (permintaan, menunggu, ruang peninjau dengan antrean kosong dan terisi, dialog). Periksa: tanpa overflow horizontal, tanpa sisa krem atau garis kiri tebal, kontras ≥4,5:1, nonaktif jelas. Uji data terburuk (username 32 karakter, catatan 300 karakter, antrean kosong).

## Keluaran
1. Perubahan hanya di worktree. Tulis `docs/status/2026-11-09-claude-sonnet-p3-masuk-pemulihan.md` mengikuti `docs/status/_TEMPLATE.md`: perubahan, kontrak yang berubah (hook/teks lama → baru), kebutuhan integrasi, serah terima, tes yang benar-benar dijalankan beserta hasil, yang belum diuji.
2. Jawab tiap temuan F1–F7: diperbaiki, ditolak beserta alasan, atau ditunda.
3. Bila butuh perubahan backend/auth/handler, jangan dikerjakan; catat di "Kebutuhan integrasi".
4. Jangan mengarang hasil tes atau jumlah tes.
