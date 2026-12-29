# Antrean tindak lanjut undangan per pelayanan

Codex · development · base d651c04 · 29 Desember 2026

Status IMPLEMENTED untuk antrean per pelayanan. Produksi NO-GO.

## Ringkasan

Langkah awal otomasi Fase 6 berdasarkan Communication Center di §5 [brief](../msa-plan/BRIEF.md). Staf membuka **Kelola undangan → Tindak lanjut**. Daftar dihitung dari respons undangan yang boleh dibaca untuk pelayanan itu. Setiap tindakan tetap memerlukan konfirmasi staf.

## Perubahan

- `msa-invitations.js` menyaring Menunggu dan Mungkin bila pesan gagal, ditandai terkirim, atau berupa pengingat yang masih diproses. Prioritas yang dipilih untuk paket ini adalah pesan gagal terlebih dahulu, lalu waktu pembaruan terlama dalam setiap kelompok. Indeks baris tetap merujuk kepada penerima dan revisi dari respons asli.
- Filter aktif bertahan saat daftar dimuat kembali setelah tindakan. Pembuatan undangan baru kembali ke Semua. Pelayanan yang dibatalkan atau dimulai tetap hanya bisa dibaca dan tidak memiliki antrean.
- `ui/msa-invitations.css` mengatur filter dan merapikan konfirmasi agar daftar terlihat di layar kecil.
- `tests/msa-invitations-browser.mjs` dan `tests/emulator/msa-invitations-ui.mjs` memeriksa urutan, target tindakan, fokus, batas baca, draf pengingat dan perubahan RSVP.

## Kontrak yang berubah

Ringkasan statis `.inv-summary dd` → tombol `[data-inv-filter]` dengan jumlah dan `aria-pressed` (misalnya Bersedia (1)). Kirim pengingat → Siapkan pengingat. Aksi `remind` hanya menyiapkan draf. Alur buka pesan, izin, pemeriksaan persetujuan kontak, URL, API dan data server tetap.

## Kebutuhan integrasi

Tidak perlu perubahan `sw.js` atau `server.mjs`. Usulan indeks PROJECT_STATUS.md — Antrean tindak lanjut undangan per pelayanan dan filter status, diuji di Chrome Android.

## Verifikasi

- `node tests/stage3.mjs --invitations` lulus. Sintaks dan import 379 file, unit 532/532, API undangan 1/1 dan Chrome dengan Auth serta Firestore emulator 1/1. Run dimulai sebelum perapian terakhir. `node --check` diulang pada tiga berkas JS/MJS yang berubah.
- `node tests/msa-invitations-browser.mjs` lulus dengan fixture 7 undangan, lebar 360, 768 dan 1365 px. Tidak ada target di bawah 48 px pada pemeriksaan layout. `git diff --check` bersih.
- Android Emulator Luna_API35 read-only, Chrome 124, Mode Uji lokal, data fiktif, 360 × 675 dan teks 200% via CSS root. Membuat undangan, membuka pesan dengan `window.open` dicegat, menandai terkirim, menyiapkan pengingat pertama, membuka ulang dan mencatat Mungkin lalu Bersedia. Jumlah antrean 1 → 0 dan tetap 0 setelah reload. Tidak ada overflow halaman. Mode Uji dan AVD ditutup.

## Risiko dan batas

Antrean diperbarui ketika daftar dimuat, tanpa scheduler, batas waktu pengingat atau pengiriman otomatis. Status pengiriman dicatat staf. Tidak ada pesan eksternal yang dikirim. Belum menguji HP fisik, Safari/iOS, TalkBack atau pengiriman nyata. Pada Mode Uji tanpa flag Appearance, request tampilan opsional mengembalikan 404 dan halaman tetap berfungsi.

## Serah terima

Codex selesai di development, base d651c04. Scope sesuai daftar perubahan. `.claude/launch.json` dan `screenshots/` lama tetap terpisah. Tidak ada push atau deploy. Kebijakan waktu pengingat dan integrasi resmi tetap memerlukan keputusan tersendiri.
