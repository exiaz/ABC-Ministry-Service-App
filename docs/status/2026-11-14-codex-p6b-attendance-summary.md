# P6b: endpoint agregat kehadiran

Agen: Codex (worker write) · Branch: agent/codex-p6b2 · Basis: 329603be899398385e61721713d4146b409d71a9 · Tanggal: 2026-11-14
Status: IMPLEMENTED / TESTED dengan fixture; suite penuh gagal · Produksi: NO-GO

## Perubahan dan bukti
- `backend/msa-attendance-summary.mjs:10-65`: pembaca transaksional, pemeriksaan Superadmin sebelum/sesudah pembacaan, filter ketat, allowlist respons dan agregasi.
- `backend/msa-http.mjs:104-108`: GET baru; metode lain 405 setelah autentikasi. Kontrak query dasbor lama dipertahankan.
- `backend/msa-auth.mjs:14,131`: factory didaftarkan hanya bila scheduling Stage 9B.2 tersedia; memakai gate emulator yang sama. Wiring ini diperlukan agar endpoint benar-benar tersedia tanpa perubahan `admin-server.mjs`.
- `tests/msa-attendance-summary.test.mjs`: 11 tes fixture fiktif, termasuk dispatch cookie portal, otorisasi asli `authorizeManager`, allowlist, koreksi, draf, sel satu anak, filter, overflow dan spy larangan akses histori/siswa. Fixture tidak menyediakan operasi tulis.

## Verifikasi model izin dan sumber
Absensi perangkat mensyaratkan `proof.deviceId` serta `canReadRoster` (`backend/attendance.mjs:53-55`); grant harus cocok dengan tuple sekolah/kelompok/sesi (`backend/access-control.mjs:41-42`). Adapter organisasi menyatakan `attendanceAccess:false` (`backend/msa-core.mjs:108`). Tidak ada pemetaan portal ke cakupan absensi yang dipakai endpoint ini.

Hanya Superadmin aktif didukung: policy legacy dan grant sistem A1 diperiksa kembali melalui `backend/msa-accounts.mjs:45-52,68`. Admin/PIC, mentor/volunteer ditolak 403, termasuk bila grant organisasi diberi properti sekolah/kelompok. Karena Admin/PIC seluruhnya ditolak, tidak ada respons sel kecil untuk kedua peran tersebut; Superadmin tetap menerima hitungan lengkap.

Dispatch Stage 9B.2 sudah diizinkan; sesi wajib dan bearer internal dipasang pada `backend/msa-portal-session.mjs:86-92`. Modul itu tidak diubah.

`backend/attendance.mjs:63,66,125-128` membuktikan tanggal di `serviceSessions`, batch terkini di `sessions`, histori disimpan terpisah. Pembaca baru hanya memakai kedua sumber tersebut (`backend/msa-attendance-summary.mjs:36-42`), tidak `attendanceHistory`. Koreksi lama mengubah batch menjadi `draft` (`backend/attendance.mjs:120`): nilai terbaru tampil di `latest`, keluar dari tren sampai finalisasi ulang; tidak mengubah perilaku absensi.

## Kontrak yang berubah
Tambahan `GET /api/stage9b2/attendance-summary` lewat dispatch portal. Parameter `weeks` 1..52 (bawaan 12), `groupId`, `schoolId`; parameter asing/duplikat ditolak. Sekolah wajib dipilih jika registry memiliki beberapa sekolah. Maksimal 20 kelompok. Periode adalah 7 × weeks hari inklusif hingga hari ini WIB; `latest` juga dalam periode. `sessionsCounted` menghitung batch completed per kelompok; delta memakai dua batch completed terakhir, rata-rata memakai maksimal tiga; tanpa pembanding/data menghasilkan null. `notice:null`.

Semua query berbatas: maksimal 2.080 serviceSessions dan 2.080 batch, ditambah dokumen katalog/otorisasi. Query batch memakai `in` per 30 ID sesi, tanpa N+1 siswa. Overflow 413, kelompok berlebih 400, inkonsistensi sumber 409; tidak mengembalikan hasil terpotong. Perkiraan biaya P6a belum diukur; filter kelompok masih membaca batch kelompok lain pada sekolah/tanggal yang sama sebelum seleksi respons.

## Verifikasi aktual
- `node --test tests/msa-attendance-summary.test.mjs`: **11/11 lulus** pada versi akhir.
- `node tests/check.mjs`: **253 berkas lulus** sintaks/import.
- `npm.cmd test`: dijalankan dua kali; keduanya gagal. Run akhir **281 lulus, 6 gagal, 287 total**. Gagal: `collab-guard.test.mjs:28,61`, `workspace-lock.test.mjs:122` (assertion konteks hook menerima worker); `local-demo.test.mjs:32`, `stage3-launcher.test.mjs:66` (dependensi worktree tidak lengkap); `local-msa-setup.test.mjs:36` (tes dialog native, lulus pada run pertama; penyebab kegagalan run kedua belum diperiksa). Tidak memperbaiki area di luar lingkup atau melemahkan tes.
- `git diff --check -- backend tests docs/status`: lulus.
- Belum diuji: Firestore/Auth Emulator nyata, kebutuhan indeks query, ukuran/latensi/biaya transaksi, browser/perangkat fisik. Tes memakai adapter query fixture, bukan bukti integrasi Firestore.

## Kebutuhan integrasi
- Integrasikan dua berkas baru dan perubahan `msa-auth.mjs`/`msa-http.mjs`; jangan ikutkan perubahan konfigurasi agen yang sudah ada.
- `sw.js`/daftar modul frontend `server.mjs`: tidak perlu perubahan untuk modul backend ini.
- Integrator menjalankan ulang suite dan validasi emulator/query. Usulan indeks status: P6b endpoint agregat hanya Superadmin diimplementasikan; fixture 11/11; suite worktree belum hijau; produksi NO-GO.

## Serah terima
Worker selesai; diserahkan ke orkestrator. Lingkup: backend, tests, docs/status. Baseline tercantum di atas. Perubahan awal `.agents/bin/delegate.mjs`, `.agents/hooks.json`, `.agents/hooks/workspace-lock.mjs`, skill Beads/No AI Slop dan `.codex/config.toml` dipertahankan. Tidak commit, merge, push, delegasi, perubahan rules/UI/data atau konfigurasi agen. Penerima wajib membaca ulang status, diff dan berkas untracked sebelum integrasi.

## Usulan commit
Summary: `feat(attendance): add Superadmin attendance summary endpoint`
Description:
- Add bounded read-only attendance aggregates through portal dispatch.
- Reuse live Superadmin authorization and strict response allowlists.
- Cover filters, current batches, draft trends, privacy and portal routing.
