# Rapikan 2D/2E: `canWrite` relawan, nama pelayanan di Undangan, uji penerimaan Fase 2

Agent: Claude · Branch: development · Base: development @ 569d09c · Date: 2026-12-07
Status: IMPLEMENTED · Production: NO-GO

## Summary
Halaman Relawan kini menyembunyikan kontrol tulis kecuali API menyatakan `canWrite:true`. Halaman Undangan menampilkan nama dan tanggal pelayanan. Setelah itu uji penerimaan Fase 2 dijalankan di 10 suite `stage3`.

## Changes
- `backend/msa-volunteers.mjs`: respons `list` dan `detail` menambah `canWrite`, yaitu hasil `evaluate()` untuk `volunteers:write` dengan input akses yang sama.
- `backend/msa-invitations.mjs`: respons `list` menambah `event:{id,name,startDate}` dari event milik `gate()`. Tidak ada field lain (venue, kontak) yang dikirim.
- `msa-volunteers.js`: `canWrite` diambil dari respons list/detail, tidak lagi dari `permissions` di katalog organisasi. "Tambah relawan", "Simpan profil" dan "Simpan kontak" disembunyikan untuk pembaca.
- `msa-invitations.js`: `showEvent()` menulis "Nama · tanggal panjang" di bawah judul halaman.
- `tests/msa-volunteers.test.mjs`: test baru untuk peran custom yang hanya punya `volunteers:read`: `canWrite:false` di list/detail, lalu simpan ditolak 403.
- `tests/msa-invitations.test.mjs`: assert `list.event`, dan JSON list tidak memuat email kontak atau venue.
- `tests/msa-volunteers-browser.mjs`, `tests/msa-invitations-browser.mjs`: kasus read-only, serta judul pelayanan.
- `tests/emulator/msa-invitations-ui.mjs`: helper `detail()` menunggu `networkidle` (perbaikan race teardown; lihat "Hasil akhir penerimaan").
- `tests/emulator/msa-program-pic.test.mjs:31`: ekspektasi modul portal PIC program diperbarui `['/msa-events.html']` → `['/msa-events.html','/msa-recap.html']`. Link Rekap untuk PIC program memang ditambahkan sejak 8f9adc3 (2H-c-2, `backend/msa-access.mjs:134`), tetapi test ini belum diperbarui saat itu. Perubahan ini tidak melemahkan test.

## Kontrak yang berubah
- `GET .../volunteers` dan `GET .../volunteers/:uid`: menambah `canWrite` (boolean).
- `GET .../events/:eventId/invitations`: menambah `event:{id,name,startDate}`.
- Assertion teks: `tests/emulator/msa-program-pic.test.mjs` (lihat di atas).

## Kebutuhan integrasi
- `sw.js`: tidak.
- Modul baru di `server.mjs`: tidak.
- Baris indeks `PROJECT_STATUS.md` yang diusulkan: "7 Desember 2026 — Rapikan 2D/2E (`canWrite`, nama pelayanan) dan uji penerimaan Fase 2."

## Actual verification
- `node --test tests/msa-volunteers.test.mjs tests/msa-invitations.test.mjs`: 11/11.
- `node tests/msa-volunteers-browser.mjs`: `UI 2D smoke: OK`. `node tests/msa-invitations-browser.mjs`: `UI 2E smoke: OK`.
- `npm.cmd run check`: 309 file OK.
- `npm.cmd test`: 439/440. Yang gagal adalah `tests/local-msa-setup.test.mjs` (dialog WPF native, flaky); saat diulang lulus 3/3.
- Uji penerimaan Fase 2, `node tests/stage3.mjs --<flag>`: partners, stories, assignments, rundown, imports, recap, workbook, volunteers lulus. Hasil program-pic dan invitations ada di bagian "Hasil akhir penerimaan".
- Not tested: perangkat fisik, browser selain Chrome, screen reader.

## Hasil akhir penerimaan
- 10/10 suite Fase 2 lulus. Delapan suite lulus di run pertama. `volunteers` lulus lagi setelah `npm ci` (118 detik). `invitations` lulus 2/2 setelah perbaikan race di bawah (145–147 detik). `program-pic` lulus setelah ekspektasinya diperbarui (106 detik).
- `node_modules` terhapus di tengah run pertama (pukul 07:39, isinya tinggal `re2`; penyebabnya di luar sesi ini). Saya memulihkannya dengan `npm.cmd ci` dari lockfile, tanpa dependency baru. npm melewati install scripts yang belum di-allow, tetapi `re2` tetap bisa dimuat.
- Race di `tests/emulator/msa-invitations-ui.mjs` (sudah ada sebelum paket ini; versi HEAD juga hang pada A/B):
  - Setelah detail pelayanan tampil, halaman milik viewer masih mengirim fallback `GET .../rundown/field`.
  - Test langsung menutup context, lalu teardown fixture a1 memanggil `db.terminate()` saat transaksi request itu masih terbuka. `terminate()` tidak pernah selesai, jadi file gagal karena timeout 240 detik.
  - Cara melacaknya: log hook `t.after`, log request portal, dan bisect bagian viewer. Semua instrumen sudah dihapus.
  - Perbaikan: helper `detail()` menunggu `waitForLoadState('networkidle')` sebelum lanjut. Tidak ada timeout atau assertion yang dilonggarkan.
  - Risiko yang sama ada di test lain yang menutup context saat request masih berjalan. Fixture belum menunggu request yang masih berjalan sebelum `terminate()`.

## Risks and open questions
- Worker: Antigravity gagal 2× (respons kosong, tool confirmation ditolak). Codex gagal 2× (transport code-mode putus / broken pipe). Keduanya tidak mengubah file, jadi orchestrator mengambil alih. Dugaan penyebab: dua worker bridge berjalan bersamaan di workspace yang sama.
- Varian M4 belum pernah dipilih.
- `tests/msa-portal-browser.mjs` masih pilot interaktif dan bukan regresi otomatis.

## Serah terima
- Task author: Claude, selesai di sesi ini.
- Baseline commit: 569d09c. Scope: file di bagian Changes.
- Local changes of other tasks: none.
- Remaining work: none untuk paket ini.

## Commit proposal
Summary: feat(volunteers): expose canWrite and event name; hide write controls for readers (2D/2E tidy)
Description: Volunteer list/detail return canWrite from the volunteers:write evaluation; the page hides add/save controls for read-only accounts. Invitation list returns event {id,name,startDate}; the page shows the service name and date. Update the stale program-PIC portal module expectation (recap link added in 2H-c-2). Fix a teardown race in the invitations Chrome e2e: wait for network idle after the event detail so no rundown/field transaction is open when db.terminate() runs. Phase 2 acceptance: 10/10 stage3 suites pass.
