# Kartu pelayanan saat sinyal putus dan fokus sesudah halaman digambar ulang

Agent: Claude · Branch: development · Base: development @ 85aaf07 · Date: 2026-12-28
Status: IMPLEMENTED · Production: NO-GO

## Summary
Di detail pelayanan, bagian "Susunan acara" dan "Undangan Volunteer" hilang tanpa pesan bila server tidak menjawab. Kini tertulis "Belum dapat dimuat" dengan tombol "Coba lagi". Fokus yang hilang sesudah halaman digambar ulang dibetulkan di empat tempat.

## Changes
- `msa-events.js`: kedua kartu membedakan "tidak ada jawaban, 429, atau 5xx" (pesan dan Coba lagi) dari "tidak punya akses" (tetap tersembunyi). Sesudah Coba lagi, fokus pindah ke tautan pertama di kartu.
- `msa-assignments.js`: sesudah menyimpan divisi, tag, atau penugasan, fokus pindah ke panel tab yang terbuka.
- `msa-accounts.js`: sesudah Muat ulang akun atau menyimpan, fokus pindah ke pesan hasil atau ke tombol Muat ulang.
- `msa-inventory.js`: fokus tetap di tab yang ditekan selama isinya dimuat.
- `msa-rundown.js`: sesudah butir terakhir dihapus, fokus pindah ke Tambah butir. "Belum ada versi terbit." kini dibacakan pembaca layar.
- `admin-accounts.js`: `aria-label` tombol memuat teks yang terlihat, supaya bisa dipanggil dengan perintah suara.
- Test: `tests/emulator/msa-rundown-ui.mjs`, `tests/msa-assignments-browser.mjs`, `tests/msa-portal-browser.mjs`.

## Kontrak yang berubah (mandatory, for other agents)
- `aria-label` tombol di Akun Admin: "Ubah izin atau status …" → "Ubah izin / status …". Tidak ada test yang membacanya.
- `#event-rundown`, `#event-invitations`, `#calendar-rundown`, `#calendar-invitations`: dulu kosong saat server gagal, kini berisi pesan dan tombol. ID dan `data-id` tetap.

## Kebutuhan integrasi (for the integrator)
- New modules in `server.mjs`: no
- Proposed `PROJECT_STATUS.md` index line: Kartu detail pelayanan memberi tahu saat gagal dimuat; fokus dijaga di Penugasan, Akun Admin, Inventaris, dan Susunan acara.

## Actual verification
- axe-core 4 (dari cache npm lokal, bukan dependency baru) di 30 alamat menu Superadmin, 376 px: tidak ada pelanggaran `critical`. Yang tersisa: `aria-label` hari di Kalender tidak memuat singkatan yang terlihat ("Sen" untuk "Senin, …"), tombol foto di Visual Studio, dan spanduk pilot di luar landmark.
- 30 alamat menu yang sama pada 320 px: tidak ada overflow.
- Dialog dibuka otomatis satu per satu di 20 halaman: 20 dialog punya nama, menerima fokus, tertutup dengan Escape, dan tidak melebar. Kalender dan Beranda pelayanan tidak selesai dalam batas waktu.
- Setiap perbaikan dicoba di Mode Uji (data fiktif, Chrome komputer ukuran HP).
- check 368 file ok, unit 511/511. Browser: penugasan, undangan, portal (auth, owner, pic). Chrome di emulator: Susunan acara, undangan, Inventaris, 9A, 9B1, 9B2. Semua lulus. Working tree memuat paket teks besar dari Codex saat diuji.
- Not tested: HP fisik (tidak tersambung), TalkBack, browser selain Chrome.

## Risks and open questions
- Kartu undangan yang gagal dimuat juga terlihat oleh orang yang mungkin tidak punya izin undangan; kartu itu hilang lagi begitu server menjawab 403.
- `msa-finance.js`: saat pindah tab di koneksi lambat, fokus hilang sampai isinya selesai dimuat. Belum dibetulkan karena file itu memuat perubahan Codex yang belum di-commit.

## Serah terima
- Task author and turn status: Claude, selesai.
- Local changes of other tasks that are kept: `.claude/launch.json`; paket teks besar dari Codex (`msa-finance.js`, `ui/msa-{admin,finance,roles,volunteers}.css`, empat file test, `docs/status/2026-12-27-codex-ui-teks-besar.md`); `screenshots/` untracked.

## For the reviewer
- Requested focus: pemisahan "gagal" dan "tanpa akses" di `noAnswer()`, `msa-events.js`.
