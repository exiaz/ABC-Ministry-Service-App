# P2b Layar Beranda dan Absensi Mentor (Claude Sonnet)

Agen: Claude · Branch: agent/agy-p2-jalur-mentor · Basis: development @ b5dee3e (+ perubahan P2 belum di-commit) · Tanggal: 2026-11-08
Status: PARTIAL · Produksi: NO-GO

## Ringkasan
Beranda, Absensi, dan Perangkat kini layar terpisah per hash. Beranda memakai kartu fokus merah, kartu cadangan gelap, kartu lain abu. Absensi punya kepala dengan tombol kembali, ringkasan gelap bercincin, dan bilah aksi bawah di ponsel. Tombol `ui-btn--secondary` tidak lagi bergaris merah.

## Perubahan
- `mentor-account.js`: `render()` kini memanggil `paint()` (isi lama) lalu `applyScreen()`, yang menyetel `body[data-screen]` = `home|attendance|device` dari `location.hash`. Layar `attendance` hanya bila `#account-attendance` tidak `hidden` (aturan izin/fase di `paint()` tidak diubah); selain itu Beranda. Listener `hashchange` memanggil `markNavigation` dan `applyScreen`; bila `devicesOpen` dan hash bukan `#account-device`, `devicesOpen` ditutup lalu render (agar "Perangkat saya" tidak terkunci di layar lain). Kartu fokus: kelompok pertama dengan `serviceDate` hari ini. CTA "Mulai absensi" ditambah lingkaran panah (`aria-hidden`).
- `secure-mentor.js` (hanya jalur `personal`): tautan kembali `a.mentor-back[href="#account-profile"]` di kepala; ringkasan `.mentor-progress` berupa cincin `conic-gradient` (`role=progressbar`, `aria-label` memuat jumlah, `aria-valuenow` tetap), persentase, chip Izin/Belum dari `counts`.
- `mentor-account.css`: aturan layar per `data-screen`; kartu fokus/cadangan/abu; kepala D2; kartu ringkasan gelap; bilah aksi bawah tetap dan nav disembunyikan di ponsel saat Absensi; aturan `.ui-btn--secondary` merah (penyebab tombol sekunder bergaris merah) dihapus sehingga gaya `ui/msa-components.css` (hitam) berlaku. Kelas `btn` tidak dihapus.
- Panel aktivasi/offline di `#account-device` tetap tampil di Beranda saat perangkat belum aktif (catatan "terverifikasi" disembunyikan di Beranda); tombol dan manajemen perangkat hanya di layar Perangkat.

## Kontrak yang berubah
Baru: `body[data-screen]`, `.mentor-back`, `.mentor-focus-card`, `.mentor-go`, `.mentor-ring`. `id`, `name`, `data-*` lain, hook server, dan teks assertion tidak berubah. `.mentor-progress__track` dihapus (tidak dipakai tes).

## Penyesuaian tes (hanya langkah navigasi; nilai, assertion, timeout tetap)
- `tests/emulator/msa-a2-3-ui.mjs`: baris 21 + klik `#account-nav-attendance` sebelum menunggu roster; baris 27 + klik `#account-navigation a[href="#account-profile"]` sebelum klik `#account-groups a[href="#account-attendance"]`; baris 66 + klik nav Beranda sebelum `#account-logout`.focus; baris 67 + klik `#account-nav-attendance` setelah `login(user)`. Alasan: elemen berada di layar berbeda.
- `tests/emulator/msa-a2-4a-ui.mjs`: helper `activate` + klik `#account-nav-attendance` sebelum menunggu roster; dua klik `#account-manage-devices` didahului `location.hash='#account-device'` (viewport 390: nav tersembunyi di Absensi).
- `tests/auth-pilot-browser.mjs`: + klik `#account-nav-attendance` sebelum menunggu roster; + klik nav Perangkat sebelum `#account-manage-devices`.
- `msa-session1a-ui.mjs`: tidak perlu diubah.

## Kebutuhan integrasi
`sw.js`/`server.mjs`: tidak ada. Tidak ada perubahan `backend/`.

## Verifikasi aktual
- `node tests/check.mjs`: lulus (249 berkas).
- `node --test` mentor-selection, activation-ui, backup-ui, pil, msa-visual-contract, repository-contracts (24 lulus) dan mentor-ui (2 lulus).
- Pratinjau statis (markup tiruan, data fiktif) 390 dan 1365 px: Beranda (kartu merah/abu/gelap), Absensi (kepala, cincin, bilah bawah fixed, nav hilang di 390; sticky + sidebar di 1365), peralihan hash Beranda/Perangkat; tanpa overflow horizontal.
- Verifikasi lanjutan 2026-11-09 (Claude, workspace utama): `node tests/check.mjs` lulus; `npm.cmd test` 273/273; `node tests/stage3.mjs --a2-3` PASS (termasuk Chrome mentor dan portal); `--a2-4a` PASS; `tests/auth-pilot-browser.mjs` badan tes mencetak `PASS pilot browser` (registrasi sampai suspensi, termasuk klik nav Absensi/Perangkat hasil P2b). Tes itu tetap ✖ karena langkah pembersihan `Stop MSA.cmd` keluar dengan kode 1 (lihat [laporan kegagalan](2026-11-09-claude-laporan-kegagalan-kolaborasi.md)); itu di luar P2b.
- Perbaikan tes di luar P2b: `tests/auth-pilot-browser.mjs` baris 48 memakai tanggal tetap `2026-11-08` yang sudah lampau (backend menolak jadwal lampau dengan 409); diganti `scheduleDate()` dari `tests/fixtures/scheduling-dates.mjs`. Akar masalah ditemukan Codex (read-only) dan sudah ada sebelum P2b.
- Belum diuji: `session1a`, `msa-visual.test.mjs` (posisi slot dashboard), alur nyata dengan klien perangkat; 360/768 px; 900-1099 px.

## Risiko dan pertanyaan terbuka
- Bilah aksi berlaku <900 px (sama dengan titik pindah nav ke sidebar), bukan <1100 px seperti di brief; di 900-1099 px nav sidebar tetap ada dan tombol sticky.
- Hash `#account-attendance` yang tersisa (reload, logout-login) membuka Absensi otomatis begitu izin terbuka; hash tidak ditulis ulang agar alur reload/offline tetap berlaku.
- Tanpa kelompok bertanggal hari ini, tidak ada kartu merah (semua abu).
- `msa-visual.test.mjs` membandingkan posisi slot `dashboard`; tata letak Beranda berubah, belum dijalankan.

## Serah terima
- Penulis: selesai. Baseline: b5dee3e. Path: `mentor-account.css`, `mentor-account.js`, `secure-mentor.js`, tiga berkas tes di atas, laporan ini. Perubahan lokal P2 dipertahankan. Sisa: jalankan suite emulator.

Usulan commit, Summary: `feat(ui): layar Beranda dan Absensi Mentor terpisah, kartu fokus dan cincin`
