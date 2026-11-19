# P9 S2: Tab Mentor M3C dapat diubah

Agen: Claude (worker Sonnet) · Branch: development · Basis: development @ 221db59 · Tanggal: 2026-11-19
Status: IMPLEMENTED · Produksi: NO-GO

## Ringkasan
Tab Mentor di Penugasan kini dapat mengubah Mentor tetap per kelompok (bertanggal efektif, termasuk mengubah rencana pergantian) dan menetapkan pengganti untuk satu sesi. Semua lewat API mutasi 2D (`309262a`); izin, tanggal dan konflik revisi diputuskan server, pesan galatnya ditampilkan apa adanya.

## Perubahan
- `msa-assignments.js`: `tabMentor` ditulis ulang (kartu per kelompok, tombol "Ganti Mentor mulai tanggal…" dan "Pengganti untuk satu sesi", daftar "Rencana pergantian" dan "Pengganti per sesi" dengan tombol Ubah, riwayat dengan nama Mentor); dialog baru `mentorDialog` (Mentor, tanggal efektif atau sesi, alasan wajib, kotak konfirmasi wajib sebelum simpan); penangan klik `data-mentor-perm` / `data-mentor-temp`.
- `ui/msa-assignments.css`: gaya alasan tombol nonaktif (`.asg-why`), jarak judul bagian, tombol aksi, kotak konfirmasi 48 px.
- `tests/msa-assignments-browser.mjs`: mock API Mentor dibuat dinamis (GET + POST `/assignments/mentors/...`); bagian 7 ditulis ulang.

Pemakaian API (dibaca dari `backend/msa-assignments.mjs` dan `backend/msa-route.mjs`, tidak diubah):
- GET `/assignments/mentors` mengembalikan `groups[{id,name,mentor,history[{id,mentorId,effectiveFrom,disabledFrom,revision}],sessions[{id,date,override[{id,mentorId,revision}]}]}]`, `mentors[{id,name}]`, `canChange`. Server menjawab 403 bila tanpa `assignments:manage`.
- POST `/assignments/mentors/{kelompok}/permanent` dan `/sessions/{sesi}/temporary` dengan `requestId`, `expectedRevision` (0 untuk baris baru, revisi baris untuk ubah), `reason`, `confirmed:true`, `mentorId`, `effectiveFrom` (hanya tetap), `existingId` (hanya ubah).
- Aksi ubah hanya ditawarkan bila `canChange===true`; bila tidak, tampil "Hanya baca" tanpa tombol. Tombol nonaktif (tanpa Mentor yang dapat dipilih, atau tanpa sesi mendatang) disertai alasan terlihat dan `aria-describedby`. 409 memuat ulang daftar di belakang dialog.

## Kontrak yang berubah
- id, name, data-*, ARIA, rute hash, endpoint: tidak ada yang diubah; yang ditambah: `data-mentor-perm`, `data-mentor-temp`, `data-existing`, `data-session`, `#asg-mentor`, `#asg-eff`, `#asg-sess`, `#asg-confirm`.
- Teks yang dipakai assertion tes: "Penggantian Mentor menyusul" lama -> "Hanya baca" baru (hanya tes browser penugasan, diubah bersama tesnya). Pesan baca-saja bila `canChange` false: "Anda dapat melihat penugasan Mentor, tetapi tidak dapat mengubahnya."
- Format tanggal riwayat/berlaku kini "1 Agu 2026" (sebelumnya ISO `2026-08-01`).

## Kebutuhan integrasi
- Versi cache `sw.js`: tidak
- Modul baru di `server.mjs`: tidak
- Baris indeks `PROJECT_STATUS.md`: "P9 S2: tab Mentor Penugasan (M3C) dapat mengubah Mentor tetap dan pengganti sesi lewat API 2D."

## Verifikasi aktual
- `ABC_MSA_AUTHZ=1 ABC_MSA_AUTHZ_M3=1 node --test tests/msa-assignments-browser.mjs`: 1/1 lulus (kasus berhasil tetap, ubah rencana, pengganti sesi, ubah pengganti, konfirmasi wajib, 403, 409, tombol nonaktif beralasan, baca-saja, ditolak; tanpa overflow, target >=48 px dan teks >=12 px diperiksa di 360/390/768/1365).
- Tangkapan: `.emulator-data/msa-assignments-qa/screenshots/penugasan-mentor*-{360,390,768,1365}.png`.
- `npm.cmd run check`: lulus (279 berkas).
- `node tests/stage3.mjs --assignments`: PASS (API penugasan Fase 2). `npm.cmd test` (flag mati): 414/414 lulus, 0 gagal.
- Belum diuji: terhadap server emulator nyata (API ditiru lewat page.route, seperti tes 2C lainnya); perangkat fisik; screen reader.

## Risiko dan pertanyaan terbuka
- Server tidak mengirim flag per kelompok; `canChange` global per respons. Bila nanti izin per kelompok berbeda, tombol harus mengikuti flag baru (kebutuhan Codex).
- Mentor pengganti hanya sesi mendatang yang dikirim server; sesi lampau tidak tampil (sesuai kunci riwayat server).

## Serah terima
- Penulis tugas: aktif sampai laporan ini selesai.
- Baseline commit: 221db59; path: `msa-assignments.js`, `ui/msa-assignments.css`, `tests/msa-assignments-browser.mjs`, laporan ini.
- Perubahan lokal milik tugas lain yang dipertahankan: `AGENTS.md` (pengguna), pekerjaan S3 (`mentor-attendance.js`, `mentor-account.css`, tes baru).
- Pekerjaan tersisa: tidak ada.

## Usulan commit
Summary: feat(ui): tab Mentor Penugasan dapat mengubah Mentor tetap dan pengganti sesi (P9 S2)
Description: Ganti Mentor tetap bertanggal efektif, ubah rencana, pengganti satu sesi dengan konfirmasi, alasan wajib, pesan galat server apa adanya, tombol nonaktif beralasan dan mode baca-saja. Tes browser penugasan diperluas (berhasil, 403, 409).
