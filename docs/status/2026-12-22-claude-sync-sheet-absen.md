# Sync rundown dari Google Sheets, flow absensi Mentor, dan flow modul

Agent: Claude · Branch: development · Base: development @ a30f1cc · Date: 2026-12-22
Status: IMPLEMENTED · Production: NO-GO

## Summary
Susunan acara bisa ditarik dari tab MASTER/FIELD Google Sheets. Absensi Goes to School lebih sedikit ketukan. Beberapa jalan buntu di modul lain ditutup.

## Changes
- `rundown-sheet.js` (baru): parser tab MASTER/FIELD dan merge ke draf. ID butir tetap bila nama agenda sama.
- `backend/msa-sheet-source.mjs` (baru): membaca CSV publik. Hanya `docs.google.com` dan `*.googleusercontent.com`, https, redirect manual, batas 1 MB dan 10 detik. Tidak menulis apa pun.
- `backend/msa-rundown.mjs`, `backend/msa-route.mjs`, `backend/msa-auth.mjs`, `admin-server.mjs`: method `sheet`, rute, header `sheetUrl`, aset baru. Izin `rundown:edit` diperiksa sebelum dan sesudah membaca.
- `msa-rundown.js`, `ui/msa-rundown.css`: kartu "Ambil dari Google Sheets", pratinjau perubahan, "Tarik perubahan sheet", cara tempel sel, kartu butir lebih pendek.
- `secure-mentor.js`, `mentor-account.js`, `mentor-account.css`: seluruh baris siswa bisa diketuk; Tidak Hadir, Izin, Hadir langsung di bilah bawah; absensi terbuka sendiri setelah perangkat dikonfirmasi; tombol di Beranda menuju langkah yang kurang; ringkasan dan panel kelompok lebih ringkas; "Kembali ke Beranda" setelah selesai.
- `msa-events.js`, `msa-intake.css`: detail pelayanan dari agenda memuat kartu Susunan acara dan Undangan; form kalender dilipat.
- `msa-partners.js`, `msa-volunteers.js`: filter dilipat di layar kecil. `msa-finance.js`: angka tindak lanjut yang nol disembunyikan, yang lain menjadi filter. `msa-dashboard.js`: sekolah pertama langsung dibuka.

### Tambahan: cek ulang di HP (sesudah dc746a6)
- `secure-mentor.js`, `mentor-account.css`: form koreksi mewajibkan pilih siswa dan status (sebelumnya status awal "Belum Diabsen"); tombol dialog selalu terlihat di dasar dialog.
- `msa-volunteers.js`: sesudah "Pilih", form menggantikan pencarian (sebelumnya muncul di bawah layar); gagal simpan profil atau kontak tidak lagi menghapus isian; hasil kosong menjelaskan syarat akun.
- `msa-invitations.js`: tanpa calon, ada tautan ke direktori Volunteer. `msa-access.js`: hasil pencarian digulir ke layar. `msa-import.js`: nomor langkah tidak tampil saat hanya membuka riwayat. `msa-dashboard.js`: pesan kosong menyebut nama sekolah. `admin-devices.js`: tanggal terbaca; ID sesi hanya tampil bila tanggalnya sama.
- `msa-partners.js`, `msa-stories.js`, `msa-inventory.js`, `msa-volunteers.js`: alasan untuk data baru terisi otomatis dan bisa diubah. Perubahan data lama tetap wajib ditulis.

## Kontrak yang berubah (mandatory, for other agents)
- Baru: `POST /api/stage9a/organizations/{org}/events/{event}/rundown/sheet` dengan `{url}` → `{url, sheet}`. `header.sheetUrl` opsional; tidak ikut saat rundown disalin.
- Riwayat, template dan unduh workbook pindah ke bawah panel tab. Naik/Turun hanya ikon; nama aksesibelnya tetap.
- `data-action="roster-other"` dihapus. `roster-mark` memakai `data-id` yang sama.
- `#calendar-export-form` kini di dalam `<details id="calendar-export">`. ID baru: `#calendar-rundown`, `#calendar-invitations`, `#ptn-filter`.
- `#account-device` memuat "Hapus izin lokal perangkat" di dalam `details.account-device-help`.
- `data-act="change-candidate"` baru; `#vol-cand-q` tidak ada selama akun terpilih. Opsi `#device-visit` memakai tanggal Indonesia, `value` tetap.
- Test, lama → baru: klik `#account-nav-attendance` setelah associate → tidak perlu, daftar siswa terbuka sendiri (4 file). Ekspor kalender dan filter Mitra/Volunteer → buka `summary` dulu.

## Kebutuhan integrasi (for the integrator)
- `sw.js` cache version: no
- New modules in `server.mjs`: no (hanya `admin-server.mjs`, sudah ditambahkan)
- Proposed `PROJECT_STATUS.md` index line: Rundown sync satu arah dari Google Sheets, flow absensi Mentor lebih singkat (22 Des 2026).

## Actual verification
- `npm.cmd run check` lulus (365 file); `npm.cmd test` 477/477.
- `tests/stage3.mjs`: `--rundown`, `--a2-3`, `--a2-4a`, `--a2-4b`, `--stage9a`, `--stage9b1`, `--stage9b2`, `--invitations`, `--volunteers`, `--finance-ui` lulus.
- `--stage9b1` gagal sekali dengan "Verifikasi ulang akun ditolak." di fixture (302 ms, sebelum browser dibuka), lalu lulus saat diulang tanpa perubahan kode. Penyebabnya belum dicari.
- Browser: `auth-pilot`, `msa-portal` (auth, owner, pic), `msa-partners`, `msa-volunteers`, `msa-access`, `pil` lulus. `mentor-attendance-72` 1/1.
- HP Android lewat ADB (Chrome, 376×715): aktivasi, absen, tinjau, selesai, Beranda; detail pelayanan; sync dari link asli ke data emulator (9 butir, 70 menit, selesai 10.10); tarik ulang melaporkan tidak ada perubahan.
- Browser pane 376×715: Mitra, Volunteer (kosong), Keuangan, Dasbor versi akhir. HP sudah terkunci saat itu.
- Sesudah tambahan cek HP: `check` lulus; `npm.cmd test` 477/477; browser `msa-volunteers`, `msa-partners`, `msa-access`, `msa-import`, `msa-stories`, `msa-invitations`, `msa-portal` (auth, owner, pic) lulus; `stage3` `--a2-3`, `--volunteers`, `--invitations`, `--imports`, `--stories`, `--inventory-transfers` lulus.
- `--inventory-ui` utuh melewati batas 5 menit (dihentikan dua kali di tengah test API). Dijalankan terpisah: bagian Chrome 5/5 lewat salinan sementara runner, test API lulus dalam potongan.
- HP, tambahan: koreksi absensi sampai selesai ulang; tambah mitra, barang, peran dan cerita; form nota, kas kecil dan cuti; Volunteer dari cari akun sampai pratinjau undangan; perangkat; sisa modul dibuka per layar.
- Not tested: "Buat undangan" di HP (bisa membuka WhatsApp), halaman Field susunan acara di HP pada putaran tambahan, WebKit, screen reader.

## Risks and open questions
- Sheet harus terbuka untuk siapa saja yang punya link, jadi nama tim di dalamnya juga terbaca mereka. Alternatifnya tempel isi sel.
- Bila susunan kolom sheet berubah, impor ditolak dengan pesan. Nama tab MASTER dibaca dari halaman `/htmlview`; bila Google mengubahnya, isi FIELD yang dipakai.
- Butir yang Approved di sheet dicatat disetujui oleh akun yang menjalankan sync.
- Mode Uji dan test tidak memanggil Google secara otomatis; jalur baca nyata hanya diuji manual.

## Serah terima
- Task author and turn status: Claude, selesai.
- Baseline commit: a30f1cc; task scope/paths: lihat Changes.
- Local changes of other tasks that are kept: `.claude/launch.json` (sudah dirty sebelumnya; entri `msa-test` dari task ini juga ada di sana), `screenshots/` untracked.
- Remaining work, cross-area needs, or unresolved conflicts: none.

## For the reviewer
- Requested focus: pembacaan URL eksternal di `backend/msa-sheet-source.mjs`, merge ID butir di `rundown-sheet.js`.
- Diff: `git diff a30f1cc -- <task-paths>`
