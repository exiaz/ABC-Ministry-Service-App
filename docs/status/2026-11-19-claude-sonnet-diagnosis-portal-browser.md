# Diagnosis timeout `tests/msa-portal-browser.mjs` di `#admin-devices` (S5, baca-saja)

Agen: Claude (worker Sonnet 5.5) · Branch: development · Basis: 1f8e0cb · Tanggal: 2026-11-19
Status: DIAGNOSIS SAJA. Kegagalan TIDAK tereproduksi di basis ini; tidak ada kode diubah.

## Ringkasan
- Satu run penuh salinan diagnostik tes (isi sama, hanya ditambah log dan batas tunggu 15 s untuk `#admin-devices[data-state=ready]` pada baris 186) LULUS: `ℹ pass 1`, 672,8 s. Langkah audit navigasi Superadmin `/msa-devices.html` menjadi `ready` dalam batas 15 s, lalu seluruh audit PIC dan sisa tes lulus.
- Karena itu akar masalah "timeout di baris 186" tidak dapat dibuktikan. Yang dapat dibuktikan: dugaan di `backend/msa-portal-session.mjs:44-45` dan dugaan "keadaan data dari langkah sebelumnya" tidak terjadi pada run ini, dan batas laju admin-read bukan penyebab.
- Run asli `node --test tests/msa-portal-browser.mjs` (run 1) gagal dalam 30 s dengan "MSA belum siap" karena emulator tidak bisa naik: port pilot sedang dipakai run tes worker lain (S1/H1, `tests/msa-access-browser.mjs`, java emulator di 8280). Itu kegagalan lingkungan, bukan bug tes.

## Bukti
1. Run 1 (tes asli, `.emulator-data/s5-portal-run1.log`): "Proses emulator berhenti sebelum siap", gagal 30,6 s di `tests/msa-portal-browser.mjs:19`. Saat itu `netstat` menunjukkan java emulator pada 127.0.0.1:8280/9250 dan node `local-emulator.mjs` pada 9299/4480/4580 milik worker lain.
2. Run 2: `runPilot` menolak karena kontroler pilot tunggal sedang "menyiapkan atau menghentikan layanan" (`local-auth-pilot.mjs:131`). Pilot adalah singleton per mesin; dua run tes pilot tidak bisa paralel.
3. Run 3 (salinan diagnostik di scratchpad, dijalankan setelah port bebas): LULUS 674 s (`.emulator-data/s5-portal-run3-full.log`). Log menampilkan `NAVIGATION superadmin /msa-devices.html` lalu `NAVIGATION superadmin /msa-accounts.html`, dan `NAVIGATION pic /msa-devices.html`. Tidak ada respons 429. Semua 4xx/5xx yang tercatat (34 baris) adalah negatif yang disengaja tes (401 setelah logout, 403 untuk PIC, 400 revoke dengan alasan, 503/500 hasil `route.fulfill` tiruan).
4. Batas laju: `backend/device-pairing.mjs:54-60` memakai bucket `admin-read` 60/menit per uid, namun hanya dipakai rute pairing/perangkat (`backend/pairing-http.mjs:36-39`). Satu muatan `/msa-devices.html` = 5 pembacaan (pairing-context, devices, activation-codes, service-sessions, backup-assignments). Audit hanya memuat halaman itu beberapa kali, jauh di bawah 60. Bukan penyebab.
5. `backend/msa-portal-session.mjs:44-45`: modul `/msa-devices.html` muncul bila `authentication.authorize(token).kind==='ok'` (sesi legacy). Sesi portal berumur tetap 30 menit (`lifetime`, baris 6); run berlangsung ±11 menit, jadi tidak kedaluwarsa. Pada run lulus, modul tampil dan halaman `ready`.
6. Riwayat Git: sejak basis kegagalan awal (15f4afd) hanya `msa-shell.css` (brand-copy 12 px) dan `msa-users.js` (ID select) berubah dari berkas terkait. Tidak ada perubahan pada `msa-devices.js`, `admin-devices.js`, `admin-client.js`, backend pairing atau tes itu sendiri.

## Dugaan yang tersisa (belum terbukti; urut kemungkinan)
- Flake lingkungan/waktu: laporan 2026-11-18 dibuat saat banyak run emulator/browser berjalan di mesin yang sama. `GET /api/portal/session` memanggil `describe()` yang menjalankan hingga ±10 probe Firestore, dan `msa-devices.js` memanggil `client.verify()` pada `focus`/`online` serta tiap 45 s. Verifikasi mengubah fase klien ke `checking`, memanggil `devicePanel.reset()` lalu memuat ulang; di bawah beban, urutan ini bisa melewati 30 s tunggu Playwright. Belum ada bukti ukuran waktu.
- Jika verifikasi sesi sempat gagal sesaat (503 dari `describe`), `admin-client.js:78-83` menetapkan fase `error` dan tidak mencoba lagi otomatis; panel tetap `data-state=error` dan tes timeout. Ini sesuai gejala, tetapi tidak teramati.

## Usulan perbaikan minimal
1. Tambahkan diagnostik saat gagal pada tes (di bawah baris 186): cetak `#devices-root` innerText, `data-state`, dan status `/api/admin/devices` dan `/api/admin/pairing-context` sebelum melempar. Satu blok `try/catch`; salinan kerjanya ada di scratchpad `portal-diag.mjs`. Pemilik: Claude UI (berkas tes tampilan).
2. Bila flake terulang dan `DIAG STATE` = `error` setelah `checking`: pada `msa-devices.js` (Claude UI) izinkan satu pemuatan ulang otomatis saat klien kembali `active`, atau sediakan tombol yang sudah ada ("Periksa kembali sesi") dipanggil oleh tes. Bila penyebabnya 503 dari `describe()`: itu urusan backend (Codex), di `backend/msa-portal-session.mjs`.
3. Jangan menaikkan timeout atau melemahkan assertion tanpa data pengukuran.

## Pemilik
Claude UI untuk diagnostik tes dan `msa-devices.js`; Codex hanya bila bukti menunjuk `describe()`/sesi portal di backend. Saat ini tidak ada akar masalah backend yang terbukti.

## Pengaruh pekerjaan worker lain
- Edit S1/H1 yang belum dikomit (`msa-access.js`, `msa-assignments.js`, `msa-session.js`, tes terkait) ada di pohon kerja saat run 3; run tetap lulus.
- Tes pilot memakai port tetap dan kontroler singleton; run saya tertunda dan berkali-kali gagal cepat selama emulator worker lain aktif. Saya tidak menghentikan atau mengambil alih proses mana pun. Run keempat (log waktu ukur) tidak sempat berjalan karena port 8280 dipegang proses lain (java PID 30096) lebih dari 15 menit; loop percobaan saya hentikan.

## Tes yang dijalankan
- `node --test tests/msa-portal-browser.mjs` (asli): GAGAL, lingkungan (port dipakai worker lain), 30,6 s.
- Salinan diagnostik `portal-diag.mjs` (scratchpad, di luar repo): LULUS 672,8 s.
- `npm.cmd run check` dan `npm.cmd test`: tidak dijalankan (tugas diagnosis; pohon kerja memuat edit belum selesai worker lain).

## Kontrak yang berubah
Tidak ada.

## Kebutuhan integrasi
Tidak ada. Bila usulan 1 disetujui, ubah `tests/msa-portal-browser.mjs` dalam tugas terpisah.

## Serah terima
- Penulis: Claude (Sonnet). Baseline: 1f8e0cb. Lingkup tulis: hanya berkas ini. Berkas lokal di luar repo: scratchpad `portal-diag.mjs`, `make-diag.cjs`, `run-diag*.sh`; log di `.emulator-data/s5-portal-run*.log` (diabaikan Git).
- Perubahan lokal milik tugas lain yang dipertahankan: `msa-access.js`, `msa-assignments.js`, `msa-session.js`, `tests/msa-access-browser.mjs`, `tests/msa-assignments-browser.mjs`, `ui/msa-assignments.css`.
- Pekerjaan tersisa: ulangi run asli saat port pilot bebas; bila gagal lagi, jalankan salinan diagnostik untuk mendapatkan `DIAG STATE/ROOT`.

## Usulan commit
Summary: docs(status): diagnosis timeout msa-portal-browser (tidak tereproduksi)
Description: Run penuh dengan log tambahan lulus; kegagalan awal berkaitan dengan lingkungan/port. Dugaan batas laju dan otorisasi legacy dibantah dengan bukti; sisa dugaan flake verifikasi sesi dicatat.
