# Pemindahan fitur demo lama ke MSA (serah terima ke Codex)

Agen Claude · Branch `claude/codex-legacy-optimization-15a997` · 2026-11-04 · Keputusan pengguna: **pindah ke MSA**

Klasifikasi `msa-workflow`: **sensitif** (otorisasi, privasi siswa, data absensi, API `backend/`). Wilayah Codex; Claude tidak mengimplementasikan. Dokumen ini hanya kontrak dan urutan kerja.

## Peta fitur demo → MSA

| Fitur demo (`app.js` mode demo) | Padanan MSA saat ini | Pekerjaan |
|---|---|---|
| Ekspor XLSX (absensi, siswa) — `reports.js`, `xlsx.js` | Tidak ada di `backend/` atau portal | **Bangun baru** |
| Impor siswa XLSX — `student-import.js`, `xlsx-reader.js` | Tidak ada | **Bangun baru** |
| Kalender/pilih tanggal offline | Kalender portal + ekspor `.ics`/Google Calendar (`backend/msa-calendar-export.mjs`); Mentor sengaja menutup data privat saat offline | Tidak perlu fitur baru; keputusan: offline demo dihentikan |
| Formulir siswa (tambah/ubah, sementara, tinjau) — `student-data.js` | `backend/msa-registration.mjs` (pendaftaran, tinjauan identitas) dan roster/absensi Mentor | Periksa celah: siswa sementara dan penonaktifan |
| Penugasan Mentor, ulang tahun | `assignments`/`backup-assignments`, modul portal | Pastikan padanan, bukan salin |

## Kontrak yang disarankan untuk ekspor/impor (Codex memutuskan final)

- Server-side dan terproteksi lewat scope roster yang ada (`SCOPE_KEYS`, `validRosterScope`); tanpa data di luar scope pemanggil, tanpa field privat opsional untuk peran Mentor.
- Ekspor: pembacaan terlindungi dengan `expectedRevision`, dicatat audit. Sel diawali `= + - @` dinetralkan (formula injection).
- Impor: dua tahap pratinjau → konfirmasi dengan revisi/idempotency key, atomik (semua baris atau tidak sama sekali), batas 20 MB dan 5000 baris seperti demo, ID siswa sebagai teks, tanpa mengubah absensi atau penugasan.
- Pembaca XLSX memakai ulang `xlsx-reader.js`/`xlsx.js` bila lolos tinjauan; pindahkan ke modul bersama, bukan menyalin.

## Urutan setelah fitur siap

1. Pindahkan skenario `tests/browser.mjs`, `admin-browser.mjs`, `student-forms-browser.mjs` ke portal MSA atau hapus bersama fitur.
2. Buat entry Mentor tanpa mode demo; hapus `index.html` dan modul yang tak lagi diimpor (13 kandidat di laporan optimasi, 104.693 byte); perbarui allowlist `server.mjs`, README, skrip tes.
3. Jalankan `check`, `test`, `test:stage6`, Chrome portal terpadu; pertahankan `/sw.js` penghentian selama masa transisi (sudah terverifikasi, lihat `2026-11-04-legacy-pwa-retirement.md`).

## Rekomendasi tinjauan

`/codex:adversarial-review` pada API impor/ekspor (privasi, scope, formula injection, replay impor).
