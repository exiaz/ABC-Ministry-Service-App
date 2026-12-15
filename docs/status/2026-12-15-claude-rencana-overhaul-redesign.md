# Rencana overhaul UI/UX MSA (redesign 15 Desember 2026)

Status: **RENCANA DISETUJUI 15 Desember 2026 (K-R1–K-R5 diterima). Belum ada paket yang dikerjakan.** Brief R0, R1, R2: `docs/ui-overhaul/prompts/R-aturan-bersama.md`, `R0-komponen.md`, `R1-navigasi.md`, `R2-ringkasan-beranda.md`. Worker per paket tetap dipilih pengguna.

Acuan desain: mockup `mockup ui_ux/redesign/` (56 layar ponsel + 1 desktop, commit `4e09838`, `509dfc6`), riset `docs/status/2026-12-15-claude-riset-ux-pembanding.md`, sistem Pil `docs/ui-overhaul/BRIEF.md`.

## 1. Tujuan

- Beranda menunjukkan "Hari ini" dan "Perlu tindakan" untuk peran pengguna, bukan daftar modul.
- Navigasi: empat tujuan tetap + tombol tengah + menu "Kelola" berkelompok. Hilangkan menu "Modul" berisi sampai 20 halaman.
- Tugas lapangan (absensi Kelompok, catat barang, ajukan nota, check-in) selesai dengan sedikit ketukan di 360 px.
- Tampilan semua halaman `msa-*` mengikuti aturan mockup: delapan ukuran teks, pil satu baris, jarak 24/16/12/28 px.

## 2. Batas yang tidak berubah

- URL halaman, hash route, `id`/`name`/`data-*`/ARIA yang dibaca JS atau tes, dan kontrak request/response API tetap. Bila harus pindah, catat di status paket.
- Model data Absensi, ID Sekolah/Kelompok/Mentor/Siswa/Pelayanan, riwayat koreksi dan snapshot Mentor tetap.
- Izin tetap diperiksa server. Menyembunyikan menu bukan kontrol akses; UI tidak menampilkan aksi yang API tolak.
- Nama tempat tidak diterjemahkan (Castle, Gudang Anak Panah). Nama lokasi datang dari data, bukan dari kode.
- Teks yang dipakai assertion tes diubah bersama tesnya, dengan catatan lama → baru.
- Tanpa framework, bundler atau dependensi baru.

## 3. Peta mockup → kode

| Area mockup | Berkas sekarang | Butuh backend baru? |
|---|---|---|
| Navigasi, tombol tengah, menu Kelola | `msa-session.js`, `msa-shell.css` | Tidak |
| Beranda per peran | `msa-portal.html/js`, `ui/msa-auth.css` | **Ya**: ringkasan "Perlu tindakan" |
| Masuk & akun | `msa-portal.*`, `msa-registration-ui.js`, `mentor-account.*` | Tidak |
| Absensi Kelompok (Mentor) | `secure-mentor.js`, `mentor-account.html`, `mentor-attendance.js` | Tidak (kontrak tetap) |
| Pelayanan, kalender, undangan, susunan acara, mitra | `msa-events.*`, `msa-invitations.*`, `msa-rundown*.*`, `msa-partners.*` | Tidak |
| Inventaris | `msa-inventory.*`, `ui/msa-inventory.css` | Tidak (API lokasi/barang/batch/opname/pinjam sudah ada) |
| Keuangan | `msa-finance.*`, `ui/msa-finance.css` | Tidak |
| Absensi kantor | `msa-office.*` + kartu di Beranda | Tidak (API 4D ada) |
| Sistem | `msa-access.*`, `msa-users.*`, `msa-accounts.*`, `msa-devices.*`, `msa-assignments.*`, `msa-import.*` | Tidak |
| Komponen bersama | `ui/msa-components.css`, `ui/msa-tokens.css`, sprite ikon, `ui-gallery.html` | Tidak |

## 4. Paket kerja

Urutan: fondasi dulu, lalu yang paling sering dipakai di lapangan. R2 (backend) bisa jalan bersamaan dengan R0–R1 karena berkasnya terpisah.

| Paket | Isi | Berkas utama | Bergantung | Worker yang disarankan | Ukuran |
|---|---|---|---|---|---|
| **R0 Komponen** | Pindahkan komponen mockup ke `ui/msa-components.css`: chip status, lencana hitung, bilah aksi bawah, lembar bawah (sheet), ubin menu, stepper, kartu tindakan, jejak lokasi (breadcrumb). Tambah ikon yang belum ada ke sprite. Perbarui `ui-gallery.html`. Belum mengubah halaman. | `ui/msa-components.css`, sprite, `ui/ui-gallery.*` | — | Sonnet medium | S |
| **R1 Navigasi** | Ponsel: navigasi bawah 5 kolom (Beranda, Jadwal/Pelayanan, tombol tengah, Kelola, Akun). Desktop ≥1101 px: sidebar dengan isi yang sama. "Kelola" = lembar berkelompok dari `profile.modules` (tetap disaring server). URL tetap. | `msa-session.js`, `msa-shell.css`, tes navigasi | R0 | Sonnet medium | M |
| **R2 Ringkasan Beranda (backend)** | Endpoint baca-saja `GET` ringkasan per organisasi aktif: jumlah dan tautan "Perlu tindakan" (absensi kantor ditinjau, nota menunggu, opname selisih, Kelompok tanpa Mentor, undangan belum dijawab), hanya untuk item yang izinnya dimiliki akun. Tes izin per item. | `backend/`, tes kontrak + emulator | — | Codex Sol high | M |
| **R3 Beranda per peran** | Beranda = sapaan, "Hari ini", "Perlu tindakan" (dari R2), kartu check-in untuk staf, keadaan kosong "Tidak ada tugas". Mentor melihat jadwal Kelompok. | `msa-portal.*`, `ui/msa-auth.css` | R1, R2 | Sonnet medium | M |
| **R4 Absensi Mentor** | Pilih banyak siswa → tandai dari bilah bawah; "Status lain" (Izin/Tidak Hadir) di lembar bawah; layar tinjau sebelum selesai; riwayat. Panggilan API dan aturan koreksi sama persis. | `secure-mentor.js`, `mentor-account.*`, tes mentor | R0 | Sonnet medium + review Codex (data Absensi) | M |
| **R5 Inventaris** | Tab Lokasi/Barang/Aktivitas; telusuri Castle → lantai → barang; aksi (keluar, masuk, pindah, hitung, pinjam) di dalam lokasi; detail barang dengan batch FEFO; layar "Atur lokasi" memakai API lokasi yang ada. | `msa-inventory.*`, `ui/msa-inventory.css` | R0, R1 | Sonnet medium | L |
| **R6 Absensi kantor** | Check-in, tercatat, riwayat, ajukan izin/sakit/cuti, tinjauan, titik kantor, pengecualian. | `msa-office.*` | R0, R3 | Sonnet medium | M |
| **R7 Keuangan** | Daftar nota per status, ajukan, periksa, kas kecil, bayar nota, hitung kas. | `msa-finance.*`, `ui/msa-finance.css` | R0 | Sonnet medium | M |
| **R8 Pelayanan** | Daftar + kalender, detail, buat pelayanan, pilih pengganti, undangan, susunan acara Master/lapangan, mitra. | `msa-events.*`, `msa-invitations.*`, `msa-rundown*.*`, `msa-partners.*` | R0, R1 | Sonnet medium (bisa dipecah 2) | L |
| **R9 Masuk & akun** | Selamat datang ("Ministry Service App" di bawah logo), masuk, pilih organisasi, akun, perangkat belum aktif. | `msa-portal.*`, `msa-registration-ui.js`, `ui/msa-auth.css` | R0 | Haiku/Sonnet low | S |
| **R10 Sistem** | Peran + ubah izin, peran per akun, pratinjau akses, Mentor tetap Kelompok, perangkat, impor. | `msa-access.*`, `msa-users.*`, `msa-accounts.*`, `msa-devices.*`, `msa-assignments.*`, `msa-import.*` | R0, R1 | Sonnet medium | L |
| **R11 Audit akhir** | Semua halaman: 360 px tanpa overflow, kontras AA, target ≥48 px, pil satu baris (skrip cek yang sama dengan mockup), pemeriksa desain, `npm.cmd run check`, `npm.cmd test`, suite emulator. Pola desktop (sidebar + dua kolom). | semua | R0–R10 | Orkestrator | M |

Ukuran: S ≈ setengah hari kerja worker, M ≈ satu sesi, L ≈ dua sesi atau dipecah.

## 5. Cara eksekusi per paket

1. Orkestrator menulis brief `docs/ui-overhaul/prompts/R<n>-*.md`: berkas yang boleh disentuh, layar mockup acuan, kontrak yang tidak boleh berubah, kriteria terima.
2. Pengguna memilih worker (Sonnet, Codex, Antigravity, atau orkestrator). Worker bekerja di worktree terpisah, tanpa commit.
3. Orkestrator membaca diff asli, mengambil tangkapan layar 360 px dan desktop, membandingkan dengan mockup, menjalankan skrip cek pil/overflow.
4. Satu putaran perbaikan bila perlu (maksimal dua).
5. Terapkan ke `development`, jalankan `npm.cmd run check`, `npm.cmd test`, suite emulator yang terkait.
6. Tulis `docs/status/<tanggal>-<agen>-r<n>-*.md`, commit (tanpa push).

Kriteria terima setiap paket:
- Layar sesuai mockup di 360 px; teks hanya delapan ukuran; pil tidak turun baris; tidak ada overflow horizontal.
- Semua tes yang ada lulus; tes yang teksnya berubah diperbarui dengan catatan lama → baru.
- Tidak ada aksi yang tampil tanpa izin API.

## 6. Keputusan sebelum mulai

| No | Keputusan | Usulan |
|---|---|---|
| K-R1 | Tombol tengah untuk akun dengan beberapa peran | Tombol tengah membuka lembar "Buat/Catat" berisi aksi dari semua peran akun (seperti lembar Ajukan). Akun dengan satu aksi langsung ke aksi itu. Tidak perlu aturan prioritas. |
| K-R2 | Beranda pimpinan (dasbor Fase 4) | Di luar overhaul ini. Pimpinan memakai Beranda supervisor sampai Fase 4. |
| K-R3 | Isi "Perlu tindakan" di R2 | Lima jenis di tabel R2. Tambah jenis lain hanya bila datanya sudah ada di API. |
| K-R4 | Halaman lama (`admin.html`, `index.html` pratinjau Pil, `visual-studio.html`, `identity-review.html`, dst.) | Tidak ikut, kecuali tautannya dari menu Kelola. |
| K-R5 | Nama demo "Gudang Kastil" di `tests/emulator/msa-inventory-demo.mjs` | Ganti ke Castle/Gudang Anak Panah di R5. |

## 7. Risiko

- **Tes teks UI** banyak di `tests/emulator/*-ui.mjs`. Setiap paket memperbarui tesnya sendiri; jangan melemahkan assertion.
- **R4 menyentuh alur Absensi.** Hanya tampilan yang berubah; review diff oleh Codex (read-only) karena menyangkut data Absensi.
- **R2 menyentuh `backend/` dan izin.** Dikerjakan Codex, dengan tes yang memastikan item tanpa izin tidak muncul.
- **Kuota worker.** Paket bisa dihentikan di batas mana pun; setiap paket berdiri sendiri dan di-commit terpisah.

## Kontrak yang berubah

Belum ada (rencana). R2 akan menambah satu endpoint baca-saja; kontrak lain tetap.

## Kebutuhan integrasi

`PROJECT_STATUS.md` dan antrean grand plan diperbarui setelah paket pertama selesai.

## Serah terima

Mulai dari R0 + R1 (fondasi) dan R2 (paralel, Codex). Setelah ketiganya selesai, R3 membuat perubahan paling terlihat bagi pengguna.
