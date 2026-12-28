# Update development MSA: 17 commit sejak push terakhir, siap dilanjutkan di thread baru

Agent: Claude · Branch: development · Base: development @ 4100783 (`origin/development`) · Date: 2026-12-28
Status: IMPLEMENTED (lokal, belum di-push) · Production: NO-GO

## Summary
Dokumen ini menutup thread overhaul UI/UX MSA dan menjadi titik mulai thread berikutnya. Sejak push terakhir ada 17 commit lokal, ditambah commit dokumen ini. Isinya: kegagalan muat yang jelas, isian yang tidak hilang, audit alur masuk/peran/data, dan enam perbaikan server yang disetujui pengguna pada 28 Desember 2026.

## Commit yang belum di-push (lama → baru)
| Commit | Isi | Laporan |
|---|---|---|
| `6ba394a`, `85aaf07` | Codex: hasil pencarian dan isian lembar tetap di atas keyboard Android | [peran](2026-12-28-codex-peran-android.md), [keyboard](2026-12-28-codex-keyboard-android.md) |
| `4172541` | Kartu pelayanan yang gagal dimuat memberi tahu; fokus tetap di tempatnya | [kartu dan fokus](2026-12-28-claude-cek-ui-kartu-fokus.md) |
| `f887db1` | Sebagian data gagal dimuat dilaporkan; kembali ke kartu yang dibuka | [gagal muat](2026-12-28-claude-cek-ui-gagal-muat.md) |
| `91b186e` | Isian Susunan acara tidak tertutup bilah simpan; fokus halaman Mentor | [emulator Android](2026-12-28-claude-cek-emulator-android.md) |
| `31e15d5`, `a5eba64`, `7fd025d`, `8446960` | Jumlah tim di rekap, filter sumber dana aset, peringatan sebelum isian hilang | [isian aman, rekap, aset](2026-12-28-claude-isian-aman-rekap-tim-aset.md) |
| `86164a6`, `54fcb24`, `4347af5`, `f1d0d13` | Audit alur masuk, peran, dan data: 24 masalah | [audit](2026-12-28-claude-audit-masuk-peran-data.md) |
| `530206a`, `e2f86d2`, `6a41c6a`, `0049b3e` | Enam perbaikan server dan dua regresi (di bawah) | dokumen ini |

## Changes (ronde terakhir)
Enam temuan server dari audit:
1. **PIC Program dapat membuat pelayanan** di programnya sendiri. Program lain, tanpa program, dan penugasan yang sudah berakhir tetap ditolak server. Formulir hanya menawarkan program miliknya. Tombol buat di Beranda dan halaman Pelayanan ikut muncul, juga untuk pembaca organisasi yang sekaligus PIC Program. (`backend/msa-scheduling.mjs`, `backend/msa-events.mjs`, `msa-events.js`)
2. **Angka impor**: teks "1.000" atau "1.0" ditolak dengan penjelasan, tidak lagi dibaca sebagai 1. Sel angka biasa tetap diterima. (`backend/msa-import-parser.mjs`, `msa-import.js`)
3. **Nomor baris impor** sama dengan nomor di spreadsheet, juga bila ada baris kosong. (`xlsx-reader.js`, `backend/msa-import-parser.mjs`)
4. **Izin yang ditolak** tidak lagi menghalangi check-in hari itu. Check-in menjadi revisi berikutnya dari catatan yang sama; izin lama tersimpan utuh di riwayat. (`backend/msa-office-attendance.mjs`, `msa-office.js`)
5. **Undangan** pelayanan yang dibatalkan atau sudah dimulai hanya dapat dibaca, dengan sebabnya. (`backend/msa-invitations.mjs`, `msa-invitations.js`)
6. **"Simpan sebagai template"** hanya tampil untuk akun yang boleh menyimpannya. (`backend/msa-rundown.mjs`, `msa-rundown.js`)

Dua regresi dari commit sebelumnya, ditemukan saat tes lengkap dijalankan:
- Sejak `54fcb24`, data pelayanan tetap di layar bila izin dicabut lalu pengguna menekan salinan kalender. Halaman kini ditutup lagi. (`msa-events.js`)
- Sejak `98451a4`, tinggi baris judul besar meleset sepersekian piksel. Kini tepat. (`ui/msa-tokens.css`)

## Kontrak yang berubah (mandatory, for other agents)
Semua field baru bersifat tambahan; field lama tidak berubah.
- `GET /api/stage9a/organizations/:org/options`: `createPrograms` (daftar ID program), hanya bila akun tidak boleh membuat untuk seluruh organisasi.
- `GET /api/stage9a/organizations`: pembaca organisasi yang juga PIC Program kini menerima `events:create`.
- `GET /api/stage9b2/dashboard`: `organizations` juga memuat organisasi yang hanya dicapai lewat penugasan PIC Program, dengan `canCreate:true`.
- Jawaban Susunan acara (baca, buat, simpan, pulihkan): `canSaveTemplate`.
- Daftar undangan: `event.closed` = `null`, `'cancelled'`, atau `'started'`.
- Riwayat absensi kantor: revisi check-in di atas izin yang ditolak memuat `previous`.
- `readWorkbook({allSheets:true})`: tiap sheet memuat `numbers`. Mode satu sheet tidak berubah.
- Fingerprint batch impor berubah (penanda `baris-berkas`).
- Teks yang dibaca tes, lama → baru: "Tanpa program" → "Pilih program" dan "Program (opsional)" → "Program" (hanya formulir PIC Program); "check-in belum bisa dilakukan. Hubungi supervisor Anda." → tombol "Check-in"; pesan `count-invalid` → "harus angka bulat dari 0 sampai 100.000, ditulis tanpa titik (misalnya 1000)".
- Token: `--type-hero` `/1.0833` → `/calc(13/12)`; `--type-screen` `/1.1429` → `/calc(8/7)`.

## Kebutuhan integrasi (for the integrator)
- `sw.js` cache version: no. Modul baru di `server.mjs`: no.
- **Sebelum memasang versi ini**: selesaikan atau batalkan impor yang masih "Belum selesai", lalu muat ulang halaman impor yang terbuka. Batch lama ditolak (409) bila dilanjutkan, tetapi tetap dapat dibatalkan. Centang konfirmasi dari pratinjau lama bisa menunjuk baris lain.
- Proposed `PROJECT_STATUS.md` index line: `28 Desember 2026 — Audit UI/UX MSA dan enam perbaikan server: IMPLEMENTED; laporan docs/status/2026-12-28-claude-update-development.md; perangkat fisik: belum.`

## Actual verification
- `node tests/check.mjs`: 369 file ok. Unit: 518/518.
- API di emulator Firebase, lulus: PIC Program 5/5, penugasan 7/7, pelayanan 9A 8/8, kalender 9B1 11/11, penjadwalan 9B2 11/11, kelompok pelayanan 2/2, jenis materi 4/4, impor, undangan, Susunan acara, absensi kantor, rekap (masing-masing 1/1).
- Chrome di emulator Firebase, lulus: A1, A2.3, A2.4c, 9A, 9B1, 9B2, PIC Program (tes baru), kelompok, jenis materi, impor, undangan, Susunan acara, kantor, rekap, keuangan, cerita, data ekstrem.
- Chrome tanpa emulator, lulus: undangan, impor, penugasan, akses organisasi, cerita, rekap, gambar visual, galeri komponen, portal bagian masuk.
- Lulus pada ronde sebelumnya, tidak diulang: A2.2, A2.4a, A2.4b, sesi 1a, organisasi (stage 8), workbook, laporan, volunteer, inventaris, portal bagian pemilik dan PIC, masuk akun, mitra, fokus portal, peran.
- Tes untuk enam perbaikan dan perbaikan dari reviewer terbukti gagal dengan kode lama atau dengan perbaikannya dicabut. Tanpa pembuktian terpisah: tombol template di browser dan penolakan undangan di API.
- Tiga reviewer read-only memeriksa diff enam perbaikan dan memberi delapan temuan. Enam dibetulkan. Dua dicatat: pengajuan izin baru di tanggal yang izinnya ditolak ("Batas ronde terakhir") dan centang dari pratinjau impor lama ("Kebutuhan integrasi"). Perbaikan sesudah tinjauan itu tidak ditinjau ulang, hanya diuji.
- `tests/msa-import-browser.mjs` gagal karena race di tes itu sendiri. Urutan tunggunya dibetulkan; semua assertion tetap.
- Not tested: HP fisik, emulator Android untuk commit Claude sesudah `91b186e`, TalkBack, berbagi lewat WhatsApp, membaca Google Sheet lewat tautannya, browser selain Chrome.

## Risks and open questions
Batas ronde terakhir:
- Izin yang ditolak tetap menutup tanggal itu untuk pengajuan izin **baru**. Jalannya lewat "Koreksi".
- Sesudah check-in, izin yang ditolak tidak lagi terhitung di ringkasan bulanan; hanya ada di riwayat server.
- Beranda PIC Program belum menampilkan pelayanan programnya di "Mendatang", kecuali ia juga ditugaskan di pelayanan itu.
- Impor siswa (`backend/msa-xlsx.mjs`) masih salah menyebut nomor baris bila ada baris kosong.

Batas lama yang masih berlaku:
- Data besar: `orgMonth()` gagal mulai 1.001 dokumen, daftar titik kantor mulai 301, undangan dibatasi 200, kalender 200 per rentang, `backend/msa-authz-migrate.mjs` berhenti di 200 baris, akun dengan 1.000 penugasan perlu operator.
- `backend/msa-inventory-units.mjs:65`: "Terima" yang diulang mendapat 403. `backend/msa-tags.mjs:33`: tag yang diarsipkan tidak bisa dilepas. `backend/msa-http.mjs:64`: error ditelan tanpa catatan.
- `msa-finance.js:242`: fokus hilang sesaat (file sedang dipegang paket Codex).
- Isian yang belum disimpan hilang bila sesi berakhir. Tautan langsung sebelum masuk berakhir di Beranda.
- Firestore sungguhan perlu composite index.

Keputusan yang menunggu pengguna (jangan dibangun dulu):
- Nama organisasi yang ditampilkan.
- Menyalakan `ABC_MSA_FINANCE_ENTITIES`, `ABC_MSA_INVENTORY_FUNDING`, dan `ABC_MSA_EVENT_CONTENT_TYPE` di pilot.
- Filter bukti per badan hukum, perlakuan data lama, unggah foto bukti, data donor, label QR.
- Index dan TTL produksi.
- Kirim ulang otomatis absensi Mentor.

## Serah terima
- Task author and turn status: Claude, selesai. Thread ini ditutup.
- Baseline commit: `4100783`; diff ronde terakhir: `git diff f1d0d13 0049b3e`.
- Local changes of other tasks that are kept (paket "teks besar" Codex, belum di-commit): `msa-finance.js`, `ui/msa-admin.css`, `ui/msa-finance.css`, `ui/msa-roles.css`, `ui/msa-volunteers.css`, `tests/emulator/msa-a1-ui.mjs`, `tests/emulator/msa-finance-ui.mjs`, `tests/msa-roles-browser.mjs`, `tests/msa-volunteers-browser.mjs`, `tests/fixtures/msa-large-text.mjs`, `docs/status/2026-12-27-codex-ui-teks-besar.md`. Juga `.claude/launch.json` dan `screenshots/`. Tes di atas berjalan dengan perubahan ini ikut ada di folder kerja.
- Remaining work, urutan yang disarankan:
  1. Push 17 commit ini dan commit dokumennya (perlu izin pengguna).
  2. Selesaikan atau commit paket "teks besar" Codex.
  3. Cek HP fisik: Pelayanan sebagai PIC Program, check-in sesudah izin ditolak, impor, undangan.
  4. Betulkan nomor baris impor siswa.
  5. Ambil keputusan di atas, lalu lanjut ke antrean di [grand plan MSA](2026-11-14-claude-grand-plan-msa.md).
- The receiving agent reads the status, the diff and the latest file content again, as `AGENTS.md` requires, before it starts to write.

## For the reviewer
- Requested focus: otorisasi PIC Program (`backend/msa-events.mjs`, `backend/msa-scheduling.mjs`) dan riwayat absensi kantor (`backend/msa-office-attendance.mjs`).
- Diff: `git diff f1d0d13 0049b3e -- backend msa-events.js msa-office.js xlsx-reader.js`

## Commit proposal
Sudah di-commit lokal; lihat tabel di atas.
