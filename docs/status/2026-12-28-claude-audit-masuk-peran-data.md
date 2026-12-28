# Audit masuk, peran, dan data

Agent: Claude · Branch: development · Base: development @ 8446960 · Date: 2026-12-28
Status: IMPLEMENTED · Production: NO-GO

## Summary
Alur masuk, daftar, pemulihan akun, impor sampai langkah akhir, dan alur per peran diperiksa. Audit menemukan 24 masalah dan semuanya terbukti saat diperiksa ulang. 21 dibetulkan di tampilan; tiga perlu ubahan server dan tiga perbaikan tampilan masih punya sisa di server (lihat "Temuan server").

## Changes
Masuk, akun, organisasi:
- `msa-registration-ui.js`, `account-recovery.js`: satu keputusan yang ditolak (403) tidak lagi mengosongkan ruang kerja peninjau. Ruang kerja hanya ditutup bila sesi berakhir atau antrean sendiri ditolak. Penugasan tetap yang tidak dapat dibaca tidak lagi menutup tinjauan akun.
- `msa-session.js`: organisasi terakhir dicabut → ada tombol "Ke Beranda". Akun lain masuk dari tab lain → halaman dimuat ulang. Ganti organisasi → alamat pelayanan atau orang dari organisasi lama tidak ikut terbawa.
- `msa-portal.js`: pemeriksaan sesi saat kembali ke halaman tidak lagi mengunci tombol, jadi ketukan pertama tidak hilang. Tetap hanya satu pemeriksaan pada satu waktu.
- `mentor-account.js`: kunjungan pertama tidak lagi menampilkan "Sesi tidak berlaku".
- `register.html`, `msa-registration-ui.js`: pola nomor telepon dan fokus ke pesan sesudah mendaftar. `account-recovery.js`: membuka pengajuan memindahkan fokus ke judul tinjauan; di portal bagian masuk peninjau disembunyikan.

Pelayanan dan penugasan:
- `msa-events.js`: simpan yang ditolak mempertahankan isian dan menjelaskan sebabnya. Draf seri yang jam mulainya sudah lewat tidak lagi menawarkan "Lanjut terbitkan". Tanpa daftar PIC, halaman menulis "Nama PIC tidak tersedia".
- `msa-assignments.js`: "Tugaskan ulang" kini mengakhiri penugasan lama sesudah pengganti tersimpan.
- `msa-invitations.js`: undangan pelayanan yang harinya sudah lewat hanya dapat dibaca.
- `msa-rundown-field.js`, `msa-rundown.js`: bila jam mulai pelayanan berubah sesudah terbit, Field (layar, cetak, teks, dan gambar) memberi peringatan dan penanda sekarang/berikutnya disembunyikan. Tinjauan terbit menyebut bahwa hanya jamnya yang berubah.

Data:
- `msa-import.js`: impor atau pembatalan yang berhenti di tengah ditandai "Belum selesai", dengan "Batalkan impor ini" atau "Lanjutkan pembatalan". Pratinjau menampilkan nama pelayanan.
- `xlsx-reader.js`: tab yang lebih lebar dari 50 kolom tidak menggagalkan impor workbook. Pesan batas ukuran memakai batas yang sebenarnya.
- `msa-reports.js`: laporan gabungan menyebut organisasi yang tidak ikut dihitung, juga di XLSX.
- `msa-inventory.js`: jumlah terhitung di opname mulai kosong, bukan 0.
- `msa-office.js`: izin yang ditolak ditulis "tidak disetujui" beserta penjelasannya. Titik dari peta atau GPS dihitung sebagai isian.
- `msa-volunteers.js`: bila profil lama dipakai, pesan tidak lagi mengaku isian baru tersimpan.

## Kontrak yang berubah (mandatory, for other agents)
- `#fld-moved` baru di Field. Tidak ada perubahan API.
- Teks lama → baru: "Tugaskan ulang" (judul dialog pelayanan) → "Tugaskan pengganti <nama>"; "Diganti oleh PIC baru" (alasan di jejak audit) → "Diganti oleh penugasan baru"; "maksimal 20 MB" → batas yang berlaku, misalnya "maksimal 1 MB".
- `tests/msa-portal-focus-browser.mjs`: dulu mengharapkan ruang kerja `aria-busy` selama pemeriksaan sesi, kini mengharapkan tombol tetap aktif.
- `tests/msa-invitations-browser.mjs`: tanggal pelayanan uji kini dihitung dari hari ini (dulu 20 Desember 2026, sudah lewat).

## Kebutuhan integrasi (for the integrator)
- New modules in `server.mjs`: no
- Proposed `PROJECT_STATUS.md` index line: Audit masuk, peran, dan data: 21 dari 24 temuan dibetulkan di tampilan; sisanya menunggu izin ubahan server.

## Temuan server (sudah dibetulkan pada hari yang sama)
Pengguna memberi izin sesudah audit ini. Hasilnya ada di [update development](2026-12-28-claude-update-development.md). Daftar di bawah adalah keadaan saat audit.
1. PIC Program melihat "Buat Pelayanan Baru", tetapi server selalu menolak: `backend/msa-scheduling.mjs:27,37` memeriksa izin tanpa `programId`.
2. Impor riwayat membaca teks "1.000" sebagai 1: `backend/msa-import-parser.mjs:61-66`.
3. Nomor baris di pratinjau dan CSV galat impor meleset bila sheet punya baris kosong: `backend/msa-import-parser.mjs:120,122`, bersama `xlsx-reader.js`.
4. Izin yang ditolak tetap mengunci tanggal itu, jadi staf tidak bisa check-in: `backend/msa-office-attendance.mjs:193-204`.
5. Undangan untuk pelayanan yang dibatalkan atau sudah mulai hari ini masih menawarkan tindakan: jawaban `backend/msa-invitations.mjs:96` hanya memuat tanggal.
6. "Simpan sebagai template" tampil untuk PIC dan staf yang selalu ditolak: profil sesi tidak memuat izin itu.

## Actual verification
- check 368 file ok, unit 514/514.
- Chrome tanpa emulator Firebase, lulus: akses organisasi, undangan, penugasan, impor, fokus portal (3/3), portal (masuk, pemilik, PIC), masuk akun, mitra, volunteer, rekap, cerita, peran.
- Chrome di emulator Firebase, lulus: pendaftaran (A2.2), akun Mentor dan perangkat (A2.4a, A2.4b, sesi 1a), organisasi, pelayanan (9A, 9B2), kelompok pelayanan, jenis konten, undangan, impor, workbook, rekap, Susunan acara, laporan, kantor, volunteer, inventaris (5/5), data ekstrem.
- Pemeriksaan baru di tes terbukti gagal dengan kode lama, atau dengan satu perbaikan dicabut. Tanpa pembuktian terpisah: nama pelayanan di pratinjau impor, pola nomor telepon, dan peringatan di gambar Field.
- Tes portal bagian pemilik gagal dua kali sebelum lulus. Kali pertama berjalan bersamaan dengan tes lain yang memakai port yang sama; penyebabnya tidak dipastikan. Kali kedua karena pemeriksaan "akun lain" yang baru memicu fokus sebelum halaman siap; pemeriksaan itu dipindah ke `tests/msa-portal-focus-browser.mjs`. Sesudah itu lulus dua kali berturut-turut.
- Tes akses gagal sekali dengan `ECONNRESET` pada server uji lokal, lalu lulus dua kali.
- Android 15 (emulator): halaman impor, tinjauan pemulihan, serta masuk, daftar, dan pemulihan dengan keyboard dicoba sebelum perbaikan audit. Perbaikan audit sendiri belum dilihat di Android.
- Working tree memuat paket teks besar dari Codex saat diuji.
- Not tested: HP fisik, TalkBack, berbagi ke WhatsApp, membaca Google Sheet lewat tautannya.

## Risks and open questions
- PIC Program tetap belum bisa membuat pelayanan sampai temuan server nomor 1 dibetulkan; sekarang isiannya tidak hilang dan alasannya jelas.
- Riwayat impor "Belum selesai" yang berumur di bawah lima menit belum bisa dibatalkan, karena prosesnya mungkin masih berjalan.
- Isian yang sedang diketik saat akun lain masuk dari tab lain ikut hilang; ini disengaja.

## Serah terima
- Task author and turn status: Claude, selesai.
- Local changes of other tasks that are kept: `.claude/launch.json`; paket teks besar dari Codex (`msa-finance.js`, `ui/msa-{admin,finance,roles,volunteers}.css`, `tests/emulator/msa-a1-ui.mjs`, `tests/emulator/msa-finance-ui.mjs`, `tests/msa-roles-browser.mjs`, `tests/msa-volunteers-browser.mjs`, `tests/fixtures/msa-large-text.mjs`, `docs/status/2026-12-27-codex-ui-teks-besar.md`); `screenshots/` untracked.

## For the reviewer
- Requested focus: syarat pengosongan ruang kerja pada 401/403 di `msa-registration-ui.js`, `account-recovery.js`, `msa-events.js`, dan `moved()` di `msa-rundown-field.js`.
