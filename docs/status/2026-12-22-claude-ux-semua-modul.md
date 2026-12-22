# Perbaikan alur dan UX semua modul

Agent: Claude · Branch: development · Base: development @ 0ad5a76 · Date: 2026-12-22
Status: IMPLEMENTED · Production: NO-GO

## Summary
Semua halaman portal dijalani di Mode Uji pada 360 px sebagai Superadmin, Supervisor, dan Staf, ditambah halaman utama Mentor dan enam tampilan desktop 1365 px. Perbaikan mencakup kedipan tombol saat load, navigasi yang tidak konsisten, load berantai, formulir dan detail yang terbuka di bawah filter, serta tanggal mentah.

## Changes
- `msa-session.js`, `msa-events.js`, `msa-core.js`, `account-recovery.js`, `msa-registration-ui.js`, `ui/msa-components.css`, `ui/msa-admin.css`, `msa-shell.css`: `lockControls()` mengunci kontrol halaman selama request tanpa mengubahnya menjadi abu-abu. Navigasi tetap bisa dipakai.
- `msa-session.js`, `msa-shell.css`: "Periksa ulang izin" dan "Keluar" di dalam halaman pindah ke menu Akun. Halaman lama mendapat tombol kembali. Tombol "+" memakai daftar aksi yang sama di semua halaman (per akun dan organisasi, di `sessionStorage`, hanya petunjuk tampilan). Label "+" yang terpotong tidak tampil lagi.
- `msa-core.js`, `msa-partners.js`, `msa-events.js`, `admin-client.js`: request yang tidak saling bergantung berjalan paralel atau dipakai bersama. `msa-inventory.js`: lokasi tampil bertahap.
- `msa-events.js`, `msa-intake.css`: detail pelayanan menggantikan filter dan daftar kalender. Di HP, formulir baru menggantikan daftar. Ada pesan "Menyiapkan formulir…".
- `msa-events.js`, `msa-recap.js`: tanggal Indonesia dan WIB/WITA/WIT. Potongan ID anggota pada PIC rekap diganti "Nama tidak tersedia".
- `msa-rundown.js`, `msa-invitations.js`: keadaan "belum memilih pelayanan" memiliki tombol "Kembali ke pelayanan".
- `ui/msa-partners.css`: kartu jenis mitra lebih ringkas. `mentor-account.css`: kolom kode aktivasi selebar layar dan jarak tombol atas.
- `admin-server.mjs`, `msa-accounts.js`: teks tombol saja.

Waktu load di Mode Uji (satu kali ukur, sebelum → sesudah): Pelayanan 4,2 → 1,9 detik; Mitra 3,0 → 1,5; Organisasi 4,4 → 2,6; Perangkat 4,4 → 4,0; Inventaris 5,1 → 5,0 sampai semua request selesai, tetapi lokasi tingkat atas tampil lebih awal.

## Kontrak yang berubah (mandatory, for other agents)
- `#core-refresh`, `#event-refresh`, `#event-logout`, dan tombol sejenis: di halaman → di menu Akun pada mode portal. ID tetap. Mode mandiri tidak berubah.
- `sessionStorage` `msa-can-create`: flag → JSON `{uid,org,list}`.
- `#calendar-detail` terbuka: filter dan daftar tetap tampil → tersembunyi sampai `#calendar-back`.
- Teks: "Lupa kata sandi? / Tinjau pemulihan" → "Tinjau pemulihan akun"; "Pengelolaan pengguna MSA · Uji A1" → "Pengelolaan pengguna MSA".
- Test: `tests/msa-portal-browser.mjs` membuka menu Akun sebelum `#core-refresh` dan memakai `#msa-default-logout`, bukan `#msa-logout`; `tests/emulator/msa-stage9b1-ui.mjs` menekan "Kembali ke agenda" sebelum memakai filter; `tests/emulator/msa-a2-3-ui.mjs` menunggu tombol Keluar terlihat sebelum `focus()` (race yang juga terjadi pada `HEAD` bersih). Assertion tidak diubah.

## Kebutuhan integrasi (for the integrator)
- `sw.js` cache version: no
- New modules in `server.mjs`: no
- Proposed `PROJECT_STATUS.md` index line: 22 Des 2026: alur dan UX semua modul portal diperbaiki (`2026-12-22-claude-ux-semua-modul.md`).

## Actual verification
- `npm.cmd run check` 362 file, `npm.cmd test` 470/470, `pil-browser` lulus.
- Browser tanpa emulator: portal-focus 2/2; roles, partners, invitations, recap, assignments, volunteers, stories masing-masing 1/1.
- Emulator UI: 24 file lulus (finance, office, reports, volunteers, import, workbook, stage8, 9a, 9b1, 9b2, content-type, groups, rundown, invitations, inventory, recap, worst-data, stories, a1, a2-2, a2-3, a2-4a, a2-4b, session1a). `9b1` dan `a2-3` lulus setelah penyesuaian test di atas.
- `msa-portal-browser` per bagian: `auth`, `owner`, `pic` masing-masing 1/1 (`owner` setelah penyesuaian test).
- HP BRP_NX1 (Chrome, sentuhan nyata, Superadmin): detail pelayanan, kembali ke agenda, menu "+", formulir baru dengan keyboard, menu Akun, Periksa ulang izin, tombol kembali, Inventaris, Jenis mitra, Rekap. Tidak ada overflow atau kontrol yang tertinggal terkunci.
- `msa-access-browser` 1/1 setelah disesuaikan (sebelumnya 0/1). Lama: seed wajib punya ≥2 organisasi. Baru: seed wajib tepat satu organisasi dengan kapsul statis; alur ganti dan cabut organisasi diuji dengan organisasi kedua fiktif yang hanya ada di browser, sehingga respons server untuk organisasi kedua tidak diuji di sini.
- Not tested: peran Supervisor, Staf dan Mentor di HP fisik, iOS, screen reader.

## Risks and open questions
- Inventaris dan Perangkat masih 4–5 detik sampai semua request selesai. Mempercepatnya lebih jauh memerlukan perubahan API.

## Serah terima
- Task author and turn status: Claude, selesai.
- Baseline commit: 0ad5a76; task scope/paths: file pada bagian Changes dan empat test di atas.
- Local changes of other tasks that are kept: `.claude/launch.json`, `screenshots/` untracked.
- Remaining work: lihat Risks.

## For the reviewer
- Requested focus: regresi UI pada 360 px, `lockControls()`, daftar aksi "+" saat akun atau organisasi berganti.
- Diff: `git diff 0ad5a76 -- <paths>`.
