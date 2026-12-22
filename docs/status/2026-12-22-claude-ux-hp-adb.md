# Perbaikan UI dari pengujian di HP

Agent: Claude · Branch: development · Base: development @ 7bc6569 · Date: 2026-12-22
Status: IMPLEMENTED · Production: NO-GO

## Summary
Modul, form, tombol Back, keyboard dan absensi Mentor dijalani dengan sentuhan nyata di HP BRP_NX1 (Chrome, Mode Uji, data fiktif). Temuan diperbaiki lalu diperiksa ulang di HP yang sama.

## Changes
- `msa-session.js`: form dalam lembar bertanya "Buang isian?" sebelum Back, Batal atau ketuk luar membuang isian. Pesan validasi browser berbahasa Indonesia. Halaman menyusut saat keyboard terbuka sehingga tombol simpan tetap terlihat. Pencarian menu mengenal kata sehari-hari, misalnya "kas" → Keuangan.
- `msa-shell.css`: bilah bawah disembunyikan saat mengetik dengan keyboard terbuka, kecuali di halaman Peran.
- `msa-volunteers.js`, `msa-inventory.js`: Back dari "Tambah Volunteer" kembali ke daftar; Back di Inventaris naik satu lokasi, bukan keluar halaman.
- `msa-assignments.js`, `ui/msa-assignments.css`: tombol simpan lembar penugasan selalu terlihat; Batal memakai gaya abu-abu seperti lembar lain.
- `msa-events.js`: form Pelayanan (baru dan sunting) memperingatkan sebelum Back, tautan atau muat ulang membuang isian; Batal dan "Periksa ulang izin" bertanya "Buang isian?". Logout dan sesi habis tidak tertahan.
- `msa-events.js`: Keluar dari Pelayanan di portal kembali ke layar masuk `/` (lama: menu tetap tampil dengan "Anda sudah keluar."). Bila gagal, halaman dan isian tetap ada dengan pesan "Keluar belum berhasil. Coba lagi." Halaman mandiri di luar portal tidak berubah. Modul lain sudah memuat ulang atau pindah ke `/` (dibaca dari kode).
- `msa-stories.js`: bahasa cerita dipilih dari daftar, bukan mengetik kode.
- `mentor-account.js`, `mentor-account.css`: absensi terbuka di judulnya; daftar siswa lebih dekat ke atas; panel kelompok turun ke bawah bila hanya ada satu kelompok; langkah aktivasi langsung di bawah kartu; tombol konfirmasi tidak lagi pecah tiga baris. Kolom kode aktivasi memakai `autocomplete="one-time-code"` karena Chrome menawarkan menyimpannya sebagai kata sandi.

## Kontrak yang berubah (mandatory, for other agents)
- Lembar dengan `[data-close]` dan isian yang berubah: tutup langsung → `.msa-confirm` dulu.
- `msa-volunteers.html`: hash baru `#tambah`. `msa-inventory.html`: `history.state.pick`.
- `#st-lang`: `input` → `select` (nilai kode bahasa tetap). `#account-code` `autocomplete`: `off` → `one-time-code`.
- Test: `msa-assignments-browser` mengonfirmasi "Buang isian" pada tiga langkah Batal; `msa-stories-browser`, `msa-volunteers-browser` dan `emulator/msa-inventory-ui` mendapat pemeriksaan baru. `auth-pilot-browser`: jumlah organisasi 2 → 1 di dua tempat (pilot satu organisasi sejak 18 Des 2026, tidak terkait perubahan UI ini).

## Kebutuhan integrasi (for the integrator)
- `sw.js` cache version: no
- New modules in `server.mjs`: no
- Proposed `PROJECT_STATUS.md` index line: 22 Des 2026: perilaku Back, keyboard dan absensi Mentor diperbaiki dari uji HP (`2026-12-22-claude-ux-hp-adb.md`).

## Actual verification
- HP: menu "kas", keyboard pada form, "Buang isian?", Back di Volunteer dan Inventaris, aktivasi Mentor, tandai Hadir, Tinjau, Back. Audit tata letak tidak menemukan overflow atau target ketuk kecil. Absensi tidak diselesaikan sampai akhir di HP.
- Urutan tombol dialog Tinjau (Batal di atas) diubah setelah pemeriksaan HP terakhir; belum dilihat ulang di HP.
- `npm run check`: 362 file lulus. `npm test`: 470/470.
- Browser: stories, volunteers, partners, assignments, roles, invitations, recap, portal-focus, access, auth-pilot, `pil-browser`, dan `msa-portal-browser` bagian auth, pic, owner lulus.
- Tambahan form Pelayanan: `check`, unit 470/470, stories (pemeriksaan baru), auth-pilot, portal owner dan pic, stage9a, stage9b1, stage9b2 lulus.
- Logout Pelayanan: Mode Uji di Chrome desktop 360 px (form kosong, form terisi, logout gagal), test baru di `msa-stories-browser`, `check`, unit 470/470, stage9a, stage9b1, stage9b2, portal pic lulus. Belum diuji di HP.
- Emulator: 17 berkas lulus (inventory, finance, office, volunteers, stories, worst-data, invitations, rundown, a2-3, a2-4a, a2-4b, session1a, mentor-attendance-72, stage8, stage9a, stage9b1, stage9b2).

## Risks and open questions
- Peringatan Back di form Pelayanan adalah dialog bawaan browser, jadi bahasanya mengikuti bahasa browser (di HP uji: "Leave site?").
- Peringatan form Pelayanan diuji di HP untuk Batal dan Back; tautan, muat ulang izin dan logout diuji di Chrome desktop 360 px.
- Mengganti organisasi (`#event-org`) saat form terisi masih mengosongkan form tanpa bertanya; pilot hanya punya satu organisasi.
- Konfirmasi "Buang isian?" bergantung pada event `cancel` Chrome. Menekan Back berkali-kali tanpa menyentuh layar tetap dapat menutup lembar.

## Serah terima
- Task author and turn status: Claude, selesai.
- Baseline commit: 7bc6569; task scope/paths: file di atas.
- Local changes of other tasks that are kept: `.claude/launch.json`, `screenshots/` untracked.
- Remaining work: lihat Risks.

## For the reviewer
- Requested focus: penjaga isian di `msa-session.js` dan riwayat Back di Inventaris.
- Diff: `git diff 7bc6569 -- <paths>`.
