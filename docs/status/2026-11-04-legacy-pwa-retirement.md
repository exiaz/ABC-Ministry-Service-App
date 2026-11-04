# Penghentian PWA lama: worker penghentian dan batas penghapusan

Agen Claude · Branch `claude/codex-legacy-optimization-15a997` · Basis `399c5ff` · 2026-11-04

Status **PARTIAL** · Produksi **NO-GO**

## Selesai dan terverifikasi

- `sw.js` kini worker penghentian: hapus hanya cache `abc-school-*`, lepas registrasi, muat ulang klien. `app.js` tidak lagi mendaftarkan worker.
- Chrome 148 nyata (Playwright, profil persisten), `server.mjs` pada kode `399c5ff` lalu kode ini pada port sama:
  - **Profil dengan worker lama:** sebelum `abc-school-v15` + `other-app-v1` + registrasi; sesudah navigasi hanya `other-app-v1` tersisa, registrasi nol, `localStorage` utuh.
  - **Profil bersih:** tanpa registrasi dan cache, halaman termuat tanpa galat, `/sw.js` tetap 200.
- `npm run check` lulus (241 berkas). `npm test` 224/226; dua gagal di `local-demo.test.mjs` karena `node_modules` dan Java tidak ada di worktree ini.

## Mengapa 13 berkas belum dihapus

`app.js` adalah shell ganda: mode demo (localStorage, admin, impor/ekspor XLSX, penugasan, ulang tahun) dan mode Mentor berpasangan (`mentor.html`, port 4276, `document.body.dataset.mentorMode`). Semua modul kandidat diimpor statis oleh `app.js`, jadi tidak ada yang bisa dihapus tanpa memisahkan mode demo dari mode Mentor. Hanya `index.html` yang khusus demo.

Pemisahan itu butuh:
1. Keputusan produk: ekspor XLSX, impor siswa, kalender offline dan formulir siswa lama dipertahankan di MSA atau dihentikan.
2. Suite emulator/Java (`test:stage6`, `mentor-pairing-ui`, `mentor-attendance-ui`) untuk membuktikan mode Mentor tidak berubah. Tidak tersedia di lingkungan ini.
3. Pemindahan skenario `tests/browser.mjs`, `admin-browser.mjs`, `student-forms-browser.mjs` yang memakai shell demo.

Setelah tiga hal itu: buat entry Mentor tersendiri tanpa mode demo, hapus `index.html` dan modul yang tak lagi diimpor, perbarui allowlist `server.mjs`, README dan skrip tes. Pertahankan `/sw.js` selama masa transisi.
