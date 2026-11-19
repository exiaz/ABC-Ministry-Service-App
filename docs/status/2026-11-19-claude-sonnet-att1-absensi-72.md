# ATT-1: ukur absensi Mentor 72 siswa (P9 S3)

Agen: Claude (worker Sonnet) · Branch: development · Basis: development @ 221db59 · Tanggal: 2026-11-19
Status: IMPLEMENTED (hanya tes ukur; tidak ada perbaikan tampilan yang diperlukan) · Produksi: NO-GO

## Ringkasan
Tes ukur browser baru untuk absensi Mentor dengan 72 siswa fiktif di 360 dan 390 px. Semua ambang lulus pada kode saat ini, jadi `mentor-account.css` dan `mentor-attendance.js` tidak diubah. Logika simpan dan data absensi tidak disentuh; ATT-2 tidak dikerjakan.

## Perubahan
- `tests/emulator/mentor-attendance-72.mjs` (baru): memakai `mentorAccountFixture`, menambah siswa fiktif sampai 72 di g1 (setiap kelipatan 9 bernama panjang), masuk lewat alur A2.3, lalu mengukur. Tangkapan ke `.emulator-data/att1-screenshots/` (diabaikan Git).

## Hasil ukur (Chrome, 72 baris)
| Lebar | Overflow horizontal | Baris min | Centang min | Menu status min | Pencarian | Tab segmen | CTA / baris terakhir |
|---|---|---|---|---|---|---|---|
| 360x740 | 0 px | 64 px | 48 px | 48 px | 48 px, dalam viewport | 5 tab, tinggi 48 px, terjangkau (strip geser dengan fade) | baris terakhir bawah 500, atas CTA 656; tombol 60 px; tidak tertutup |
| 390x844 | 0 px | 64 px | 48 px | 48 px | 48 px, dalam viewport | 5 tab, tinggi 48 px, terjangkau | baris terakhir bawah 604, atas CTA 760; tombol 60 px; tidak tertutup |

Tidak ada baris yang meluap atau nama terpotong, termasuk nama panjang. Navigasi bawah tidak tampil pada layar absensi (tinggi 0), jadi CTA tetap menjadi satu-satunya bilah bawah.

## Kontrak yang berubah
Tidak ada. Tidak ada `id`, `name`, `data-*`, ARIA, rute, atau teks assertion yang diubah.

## Kebutuhan integrasi
- Versi cache `sw.js`: tidak
- Modul baru di `server.mjs`: tidak
- Runner: berkas ini tidak masuk daftar `tests/stage3.mjs` (di luar lingkup tulis). Integrator dapat menambahkannya ke daftar `browser` bila ingin otomatis. Cara jalan manual: `firebase emulators:exec --only firestore,auth --project demo-abc-attendance "node --test tests/emulator/mentor-attendance-72.mjs"` dengan env emulator seperti `tests/emulator/run.mjs` (di mesin ini perlu `JAVA_TOOL_OPTIONS=-Djdk.net.unixdomain.tmpdir=<dir tidak ada>` agar Firestore emulator hidup).
- Baris indeks `PROJECT_STATUS.md` yang disarankan: ATT-1 diukur 360/390 px dengan 72 siswa fiktif, semua ambang lulus.

## Verifikasi aktual
- `node --test tests/emulator/mentor-attendance-72.mjs` di bawah emulator terisolasi (port bawaan 8080/9099, dihentikan setelah selesai): 1/1 lulus.
- `node --test tests/mentor-attendance.test.mjs`: 6/6 lulus.
- `npm.cmd run check`: 279 berkas lulus.
- `npm.cmd test`: 414/414 lulus.
- Belum diuji: perangkat fisik, keyboard layar nyata pada 72 siswa (tes A2.3 yang ada mencakup keyboard 360/390 dengan data kecil), 768/1365 px, browser selain Chrome.

## Risiko dan pertanyaan terbuka
- Tab segmen di 360 px berupa strip geser; "Tidak Hadir" tersembunyi sebagian sampai digeser. Diterima sebagai desain yang ada, terukur terjangkau.
- Urutan baris mengikuti ID, bukan nama (mis. "08" setelah "71"). Itu urutan data/model, bukan tampilan; dicatat saja.
- Blok "Kelompok Utama/Backup" di atas layar absensi tampil tanpa gaya kartu (teks polos); di luar lingkup S3.
- ATT-2 ("Belum diabsen") tetap milik Codex.

## Serah terima
- Penulis: aktif sampai laporan ini; diserahkan ke orkestrator.
- Baseline commit: 221db59; lingkup: `tests/emulator/mentor-attendance-72.mjs`, laporan ini.
- Perubahan lokal milik tugas lain yang dipertahankan: `AGENTS.md` (pengguna), `msa-assignments.js`, `ui/msa-assignments.css`, `tests/msa-assignments-browser.mjs` (worker S2).
- Pekerjaan tersisa: opsional daftarkan tes ke `tests/stage3.mjs`.
- Agen penerima membaca ulang status, diff dan isi berkas terbaru sebelum menulis.

## Usulan commit
Summary: test(ui): ukur absensi Mentor 72 siswa di 360/390 px (ATT-1)
Description: Tes browser emulator baru dengan 72 siswa fiktif memeriksa overflow, tinggi baris >=64 px, target >=48 px, pencarian, tab segmen, dan CTA simpan tidak menutupi baris terakhir. Semua lulus; tidak ada perubahan kode aplikasi.
