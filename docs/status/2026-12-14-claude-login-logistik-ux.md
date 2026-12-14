# Perbaikan UI/UX alur masuk logistik (Inventaris)

Agent: Claude · Branch: claude/login-logistik-ux · Base: development @ b6079bf · Date: 2026-12-14
Status: PARTIAL (kode selesai; verifikasi browser belum) · Production: NO-GO

## Summary
"Login logistik" ditafsirkan sebagai jalur yang ditempuh Penjaga Gudang (kustodian), Pengelola dan Penyetuju untuk sampai ke Inventaris: form masuk portal, Beranda sesudah masuk, layar pertama Inventaris, dan halaman mulai Demo Inventaris. Tidak ada halaman login terpisah untuk logistik di repo. Perubahan bersifat kecil dan terfokus; auth/session, backend, rules dan index tidak disentuh.

## Changes
- `msa-portal.html`: placeholder yang mengulang label dihapus (label tetap terlihat); `enterkeyhint` next/go; intro "Masuk untuk membuka jadwal pelayanan dan modul kerja Anda." supaya tidak hanya bicara jadwal.
- `msa-portal.js`: saat masuk ditolak server, kolom kata sandi diberi `aria-invalid="true"` + `aria-describedby="portal-feedback"` dan fokus pindah ke kolom itu (bukan ke teks status); tanda hilang saat mengetik. Gagal koneksi tetap memfokus `#portal-feedback`. Modul organisasi di Beranda tampil sebagai ubin (ikon, label dari server, keterangan singkat untuk Inventaris, Absensi kantor, Beranda pelayanan, Akses efektif, Cerita).
- `msa-session.js`: ekspor kecil `msaModuleIcon(href)` agar ubin memakai ikon yang sama dengan navigasi. Tidak ada perubahan pada sesi/izin.
- `msa-shell.css`: gaya `.portal-module` (tinggi min 64 px, ikon 44 px, hover hanya untuk pointer halus, reduced-motion).
- `msa-inventory.js` + `ui/msa-inventory.css`: (1) bila hanya lokasi dipilih, tab Stok menampilkan "Barang di <lokasi>" berisi barang bersaldo di lokasi itu, saldo, tanda kedaluwarsa, dan tombol Buka; (2) header kustodian menyebut lokasi yang dijaga; (3) bila hanya ada satu lokasi aktif, lokasi itu langsung terpilih; (4) tombol "Semua barang di lokasi ini" dari tampilan barang kembali ke ringkasan. Ringkasan memakai satu permintaan stok per barang (maks 30, ditandai `shortcut:`).
- `tests/emulator/msa-inventory-demo.mjs`: lencana "Fokus K49 · Kustodian" diganti "Penjaga satu gudang".
- `msa-office.js`: `window.confirm` saat lokasi gagal diambil diganti pilihan centang di dalam lembar check-in ("Catat tanpa lokasi…"); label centang memakai `ui-check-label` (target 48 px). Perilaku sama: tanpa lokasi tetap harus dipilih eksplisit dan tetap ditinjau supervisor.
- `msa-rundown.js`: `window.confirm` sebelum membuang perubahan saat muat ulang diganti lembar in-app.

## Kontrak yang berubah (mandatory, for other agents)
- `#portal-intro` teks: "Masuk untuk melihat jadwal dan ruang pelayanan Anda." -> "Masuk untuk membuka jadwal pelayanan dan modul kerja Anda." (tidak di-assert test).
- `#portal-username`/`#portal-password`: atribut `placeholder` dihapus. id/name/autocomplete tetap.
- Daftar modul Beranda: `ul.portal-org-list--links li a` tetap; kelas `a` berubah `ui-btn ui-btn--tertiary` -> `portal-module`.
- Inventaris tab Stok: empty state "Pilih lokasi dan barang" -> "Pilih lokasi"; id baru `#inv-h-overview`, `data-act` baru `ov-item`, `ov-back`. `#pick-loc`, `#pick-item`, `#inv-h-batch`, `#inv-h-riwayat`, `data-act` stock-* tetap.
- Absensi kantor: field baru `withoutLocation` (hanya di form klien, tidak dikirim ke API).
- Export baru `msaModuleIcon` dari `msa-session.js`.

## Kebutuhan integrasi (for the integrator)
- `sw.js` cache version: tidak ada service worker di repo.
- New modules in `server.mjs`: no.
- Proposed `PROJECT_STATUS.md` index line: 14 Des · Claude · alur masuk logistik: form masuk, ubin modul Beranda, ringkasan stok per lokasi, dialog in-app absensi/rundown · branch claude/login-logistik-ux · PARTIAL (belum diuji browser).
- Untuk katalog besar: endpoint ringkasan stok per lokasi di server (data `presence` per barang+lokasi sudah ada di `backend/msa-inventory-stock.mjs`) agar fan-out klien bisa dihapus.

## Actual verification
- `npm run check`: lulus (338 file JS/MJS).
- `npm test`: 444 test, 440 lulus, 1 gagal, 3 skipped. Gagal sama dengan baseline sebelum perubahan: `tests/local-demo.test.mjs` "An unknown occupied application port…" karena cache Firestore Emulator tidak ada di container cloud.
- Smoke test sekali pakai (tidak di-commit) menjalankan `msa-inventory.js` dalam VM dengan DOM/API tiruan: tampilan kustodian satu lokasi -> lokasi terpilih otomatis, header menyebut lokasi, ringkasan memuat 2 barang fiktif dengan tanda kedaluwarsa, Buka -> saldo, kembali -> ringkasan.
- Tidak diuji: semua test Chrome/Playwright dan emulator (`node tests/stage3.mjs --inventory-ui`, `tests/msa-portal-browser.mjs`, `tests/msa-portal-focus-browser.mjs`, `tests/msa-access-browser.mjs`, `tests/emulator/msa-office-ui.mjs`, rundown UI), screenshot 360/390/768/1365, perangkat fisik, Safari, screen reader. Container tidak punya Chrome dan unduhan browser diblokir.
- `npm ci` dijalankan di container dari lockfile yang ada (tanpa dependensi baru).

## Risks and open questions
- Ringkasan lokasi hanya menghitung stok yang tercatat langsung di lokasi terpilih; memilih Gedung tidak menjumlah stok di ruang/rak di bawahnya. Teks menyebut "tercatat langsung".
- Fan-out 1 permintaan per barang (maks 30) ke endpoint stok yang memakai transaksi Firestore; cukup untuk pilot, tidak untuk katalog besar.
- Preselect satu lokasi: test K49 memilih ulang lokasi yang sama lalu barang; urutan ini seharusnya tetap lulus karena change event memuat ulang, tetapi belum dijalankan.
- Return-to setelah masuk (`?next=`) sengaja tidak dikerjakan: menyentuh redirect sesi di `msa-session.js` dan assertion `msa-portal-browser.mjs:271`. Perlu keputusan Ofler.
- Teks "Username" belum diterjemahkan ("Nama pengguna") karena dipakai konsisten di halaman daftar.

## Serah terima
- Task author and turn status: Claude (cloud), menunggu Ofler.
- Baseline commit: b6079bf; task scope/paths: lihat Changes.
- Local changes of other tasks that are kept: none.
- Remaining work: jalankan suite browser/emulator di HYPEAMD dan ambil screenshot; endpoint ringkasan per lokasi (backend, butuh persetujuan); keputusan return-to.
- The receiving agent reads the status, the diff and the latest file content again, as `AGENTS.md` requires, before it starts to write.

## For the reviewer
- Requested focus: regresi UI 360 px pada Beranda (ubin) dan Inventaris (ringkasan), fokus keyboard setelah gagal masuk, alur K49 kustodian.
- Diff: `git diff b6079bf -- msa-portal.html msa-portal.js msa-session.js msa-shell.css msa-inventory.js ui/msa-inventory.css msa-office.js msa-rundown.js tests/emulator/msa-inventory-demo.mjs`.

## Answers to the review
- Belum ada review.

## Commit proposal
Summary: Logistics sign-in path: clearer login, Beranda module tiles, inventory location overview
Description: Six local commits on claude/login-logistik-ux (portal, inventory, demo badge, office dialog, rundown dialog, this status file).
