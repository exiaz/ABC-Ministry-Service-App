# Arsip prototipe UI (D2, 2 Desember 2026)

Keputusan pengguna D2 ([register](../../docs/msa-plan/KEPUTUSAN.md)): `ui-absen.html` dan `ui-review.html` diarsipkan, tidak dihapus. Isi folder ini memakai jalur relatif yang sama seperti sebelumnya, misalnya `ui/absen.js` dulu berada di `ui/absen.js` di root repositori.

Server (`server.mjs`) tidak menyajikan folder ini. Tes di `tests/` folder ini tidak dijalankan `npm test` dan `npm run check`. Lisensi kit tasteskill tetap di `ui/LICENSE-tasteskill.txt` (masih dipakai `ui/pil-kit.css`); lisensi font Geist ada di `assets/fonts/OFL-Geist.txt` folder ini.

Isi: `ui-absen.html`, `ui-review.html`, `ui/absen*` (5 berkas), `ui/review*` (5 berkas), `assets/fonts/geist-variable.ttf`, `assets/fonts/geist-mono-variable.ttf`, `assets/fonts/OFL-Geist.txt`, `tests/review.test.mjs`, `tests/review-browser.mjs`.

## Cara memulihkan

1. Cara utama (satu langkah): cari commit arsip dengan `git log --oneline -- archive/ui-prototypes`, lalu `git revert <hash>`. Ini mengembalikan berkas, daftar izin di `server.mjs`, `tests/absen-preview.test.mjs` dan `tests/pil.test.mjs`.
2. Cara manual: untuk tiap berkas di atas jalankan `git mv archive/ui-prototypes/<jalur> <jalur>`, lalu kembalikan `server.mjs`, `tests/absen-preview.test.mjs` dan `tests/pil.test.mjs` dari commit sebelum arsip dengan `git checkout <hash>^ -- <berkas>`.
3. Jalankan `npm.cmd run check` dan `npm.cmd test`, lalu catat perubahan keputusan D2 sebagai baris baru di register.

Catatan: `.impeccable/config.json` masih menyebut `ui-absen.html` di `ignoreValues`; entri itu tidak diubah dan tidak berpengaruh selama halaman diarsipkan.
