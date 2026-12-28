# Gagal muat yang diam-diam dan kembali ke kartu semula

Agent: Claude · Branch: development · Base: development @ 4172541 · Date: 2026-12-28
Status: IMPLEMENTED · Production: NO-GO

## Summary
Setiap permintaan data di 27 alamat halaman dibuat gagal satu per satu. Lima tempat tidak memberi tahu pengguna; kelimanya dibetulkan. Kembali dari detail ke Beranda pelayanan kini mendarat di kartu yang tadi dibuka.

## Changes
- `msa-assignments.js`: bila daftar divisi gagal dimuat, tim tidak ditampilkan dan ada "Coba lagi". Dulu anggota divisi tampil di "Divisi lain", dan dialog Pindahkan hanya menawarkan "Tanpa divisi".
- `msa-office.js`: tab "Titik kantor" dan "Pengecualian" yang gagal dimuat tetap ada dengan "Coba lagi". Dulu tab itu hilang. Yang ditolak server (403) tetap tersembunyi. Status 503 hanya berarti "belum aktif" bila pesan server memang tentang absensi kantor.
- `msa-partners.js`: bila jenis mitra gagal dimuat, "Tambah mitra" dan "Ubah" meminta daftar itu lagi, dan memberi tahu bila tetap gagal. Dulu form terbuka dengan pilihan kosong sehingga tidak bisa disimpan, dan kartu menampilkan ID seperti `school`.
- `msa-rundown.js`: bila data pelayanan gagal dimuat, halaman mengatakannya dan menawarkan "Muat ulang". Daftar "Salin dari pelayanan sebelumnya" yang gagal juga mendapat tombol itu.
- `admin-client.js`: pesan gagal memuat tidak lagi menyebut "email sudah dipakai". Pesan gagal menyimpan tetap.
- `msa-events.js`: tombol kembali dan Back dari detail kembali ke kartunya di Beranda pelayanan, termasuk yang ada di "Lihat … pelayanan lainnya".
- `msa-volunteers.js`, `msa-office.js`, `msa-assignments.js`: fokus tidak hilang sesudah "Terapkan filter" atau "Coba lagi".

## Kontrak yang berubah (mandatory, for other agents)
- Beranda pelayanan, fokus sesudah kembali dari detail: `#dashboard-title` → tombol `[data-dashboard-event]` pelayanan itu. `tests/emulator/msa-stage9b2-ui.mjs` diubah bersamanya. Tab Beranda sendiri tetap memindah fokus ke judul.
- `data-act="reload"` di Susunan acara kini juga berlaku sebelum susunan acara dibuat.
- Pesan `admin-client.js` untuk GET yang gagal: "Permintaan belum berhasil. …" → "Data belum dapat dimuat. Periksa koneksi, lalu muat ulang."

## Kebutuhan integrasi (for the integrator)
- New modules in `server.mjs`: no
- Proposed `PROJECT_STATUS.md` index line: Halaman memberi tahu saat sebagian data gagal dimuat (Penugasan, Absensi kantor, Mitra, Susunan acara, Akun Admin); kembali dari detail mendarat di kartu semula.

## Actual verification
- Permintaan GET digagalkan (503) satu per satu: Superadmin 27 alamat, Staff dan Supervisor 9 alamat. Tidak ada halaman yang macet di kerangka muat. Kartu Susunan acara dan Undangan di detail pelayanan tidak ikut terulang; keduanya diuji pada 4172541.
- Dialog: setiap tombol di Beranda pelayanan, Kalender, detail pelayanan, dan form pelayanan ditekan otomatis; dialog Staff (3 halaman) dan Supervisor (4 halaman) punya nama, menerima fokus, dan tertutup dengan Escape.
- Setiap perbaikan dicoba di Mode Uji (data fiktif, Chrome komputer ukuran HP).
- check 368 file ok, unit 512/512. Browser: penugasan, mitra, Volunteer, portal (auth, owner, pic). Chrome di emulator: Susunan acara, Absensi kantor, Volunteer, 9A, 9B1, 9B2. Semua lulus; penugasan dan Absensi kantor lulus sesudah langkah test yang baru dibetulkan (halamannya belum dimuat ulang). Working tree memuat paket teks besar dari Codex saat diuji.
- Not tested: HP fisik (tidak tersambung), TalkBack, browser selain Chrome.

## Risks and open questions
- Staf tanpa izin yang satu permintaannya gagal bisa melihat tab "Titik kantor" sebentar; tab itu hilang lagi begitu server menjawab 403. Isi datanya tidak pernah tampil.
- `msa-finance.js`: fokus hilang sebentar saat pindah tab di koneksi lambat; belum dibetulkan karena file itu memuat perubahan Codex yang belum di-commit.

## Serah terima
- Task author and turn status: Claude, selesai.
- Local changes of other tasks that are kept: `.claude/launch.json`; paket teks besar dari Codex (`msa-finance.js`, `ui/msa-{admin,finance,roles,volunteers}.css`, empat file test, `docs/status/2026-12-27-codex-ui-teks-besar.md`); `screenshots/` untracked.

## For the reviewer
- Requested focus: `availableTabs()` di `msa-office.js` dan penanganan divisi di `msa-assignments.js`.
