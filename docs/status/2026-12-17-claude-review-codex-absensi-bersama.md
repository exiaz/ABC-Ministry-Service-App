# Review hasil Codex dan absensi kantor bersama

Claude · 17 Desember 2026 · branch `development`

## Keputusan

Pengguna mengonfirmasi bahwa ABC Movement dan Yayasan berbagi satu penyimpanan absensi kantor. Ini keputusan pengguna, bukan inisiatif agent. Penyimpanan bersama mencakup catatan harian, izin, titik kantor, tinjauan, pengecualian dan koordinat mentah. Izin tetap diperiksa pada organisasi yang diminta.

## Perubahan

- **Konfigurasi, bukan kode:** `backend/msa-office-attendance.mjs` tidak lagi menulis ID organisasi fiktif secara langsung. Pasangan organisasi sekarang dibaca dari `ABC_MSA_SHARED_OFFICES` dengan format `anggota:induk,...`.
  - Jika env kosong, setiap organisasi terpisah.
  - Jika format tidak valid, server menolak dengan HTTP 503 (fail closed).
- **Ringkasan bulanan:** nilai `sharedOffice` sekarang benar untuk kedua organisasi dalam pasangan.
- **Pilot:** `local-auth-pilot.mjs` mengisi `ABC_MSA_SHARED_OFFICES=fictional-yayasan-abc:fictional-abc-movement`, hanya pada mode unified.
- **Tes isolasi dikembalikan:** `tests/emulator/msa-office-attendance.test.mjs` sekarang menguji tiga hal:
  - pembagian data saat env aktif;
  - HTTP 503 untuk konfigurasi tidak valid;
  - isolasi organisasi saat env kosong: daftar kosong dan slot harian terpisah.
- **Tes lain:**
  - `tests/emulator/msa-reports-ui.mjs` sekarang mengisi env yang sama.
  - `tests/auth-pilot.test.mjs` memeriksa bahwa env tersebut hanya terisi di pilot unified.

## Validasi

- `npm.cmd run check`: 355 file lulus.
- `npm.cmd test`: 469/469 lulus.
- Tes emulator `msa-office-attendance.test.mjs`, `msa-reports-ui.mjs` dan `msa-office-ui.mjs` lulus 3/3 (`--test-timeout=280000`). Tes berjalan pada emulator pilot yang sedang aktif, dengan namespace `test-*` terpisah.
- Hasil review commit Codex `20537de`…`1362066`: check dan unit lulus di HEAD sebelum perubahan ini.

## Kontrak yang berubah

- Env baru `ABC_MSA_SHARED_OFFICES`. Deployment di luar pilot tidak berbagi data selama env ini tidak diisi.

## Kebutuhan integrasi

- Pilot yang sedang berjalan masih memakai kode lama, tetapi perilakunya sama. Kode baru aktif setelah restart.
- `tests/msa-portal-browser.mjs` belum dijalankan karena port pilot sedang dipakai.

## Serah terima

- **Catatan review Codex:**
  - CSP `msa-office.html` sekarang mengizinkan `tile.openstreetmap.org`. Ini bertentangan dengan catatan Codex "Tidak ada perubahan kebijakan CSP".
  - Di dialog check-in, fokus jatuh ke judul, bukan ke tombol.
- **Sebelum produksi:** tinjau kewenangan lintas organisasi, retensi koordinat dan migrasi data.
