# Fase 6 — pintasan tindak lanjut dari Pelayanan dan Kalender

Codex · development · base 5b2e7a4 · 29 Desember 2026

Status IMPLEMENTED untuk pintasan, filter dan waktu terakhir. Riwayat lengkap masih tertunda. Produksi NO-GO.

## Ringkasan

Staf yang sudah berizin dapat membuka antrean langsung dari detail Pelayanan atau Kalender. Pintasan hanya tampil jika ada undangan yang perlu ditindaklanjuti. Angka berasal dari daftar yang sudah dimuat untuk pelayanan tersebut.

## Perubahan

- `msa-session.js` menyediakan fungsi UI `invitationFollowUp` agar detail dan antrean memakai kriteria yang sama. Logika sesi dan izin tidak berubah.
- `msa-events.js` menambah pintasan berisi jumlah tindak lanjut di kedua tampilan detail tanpa request tambahan.
- `msa-invitations.js` memulihkan filter setelah reload, menampilkan waktu pembaruan terakhir serta pencatatan jawaban dalam WIB, dan menghilangkan aksi membuka draf pengingat untuk jawaban final. Koreksi jawaban tetap tersedia pada pelayanan terbuka.
- `tests/msa-invitations-browser.mjs` dan `tests/emulator/msa-invitations-ui.mjs` memeriksa filter, waktu, pintasan, dan batas aksi pengingat.

## Kontrak yang berubah

Parameter URL opsional `filter=follow` atau salah satu status undangan di `msa-invitations.html`. Semua menghapus parameter. Filter asing atau tindak lanjut untuk pelayanan tertutup kembali ke Semua. URL Kelola undangan lama tetap berlaku. Tidak ada perubahan backend atau data tersimpan.

## Kebutuhan integrasi

Tidak ada perubahan `sw.js` atau `server.mjs`. Usulan indeks PROJECT_STATUS.md — Pintasan Tindak lanjut di detail Pelayanan dan Kalender, filter bertahan setelah reload dan waktu jawaban WIB.

## Verifikasi

- `node tests/stage3.mjs --invitations` lulus. Sintaks dan import 379 file, unit 532/532, API 1/1 dan Chrome 1/1 pada Auth dan Firestore emulator. Run dimulai sebelum penyempurnaan akhir tampilan waktu dan aksi pengingat.
- `node tests/msa-invitations-browser.mjs` lulus sesudah perubahan akhir, termasuk fixture 360, 768 dan 1365 px, tanggal WIB lintas tengah malam, pengingat WhatsApp/email setelah jawaban final, pelayanan dibatalkan dan sudah dimulai. `node --check` pada dua file terakhir dan `git diff --check` bersih.
- Android Emulator Luna_API35 read-only, Chrome 124, lebar 360 CSS px, teks normal dan 200% via CSS root tanpa overflow halaman. Mode Uji lokal memakai data fiktif. Pintasan Kalender membuka antrean yang benar. Filter Mungkin dan Bersedia bertahan setelah reload. Filter asing kembali ke Semua. Saat jawaban Bersedia, pintasan hilang. Pada draf pengingat, urutan koreksi Bersedia → Mungkin → Tidak bisa menghasilkan jumlah 0 → 1 → 0 dan aksi buka pesan hanya tersedia saat Mungkin. Pembukaan WhatsApp dicegat, tidak ada pesan terkirim. Mode Uji dan AVD ditutup.

## Risiko dan batas

Waktu terakhir berasal dari `updatedAt` dan `rsvp.recordedAt`. Rangkaian tindakan lengkap memerlukan tambahan respons backend yang belum disetujui. Pembatasan draf pengingat hanya pada UI. Belum menguji HP fisik, Safari/iOS, TalkBack atau pengiriman eksternal. Mode Uji mengembalikan 404 pada tampilan opsional dan rundown yang belum ada, tanpa menghalangi alur undangan.

## Serah terima

Codex selesai untuk scope UI di development, base 5b2e7a4. Daftar file di atas. Perubahan awal `.claude/launch.json` dan `screenshots/` tetap terpisah. Tidak ada push atau deploy.
