# Cek UI di emulator Android

Agent: Claude · Branch: development · Base: development @ f887db1 · Date: 2026-12-28
Status: IMPLEMENTED · Production: NO-GO

## Summary
Halaman portal dan halaman Mentor dicoba di emulator Android dengan keyboard, tombol Kembali, dialog izin lokasi, dan koneksi yang diputus. Dua masalah ditemukan dan dibetulkan.

## Changes
- `ui/msa-rundown.css`: di Susunan acara, bilah Simpan turun ke tepi bawah saat keyboard terbuka (lebar ≤480 px, tinggi ≤500 px). Dulu bilah itu menutupi kolom Info Master yang sedang diisi.
- `mentor-account.js`: fokus di layar absensi bertahan saat izin diperiksa ulang, misalnya sesudah kembali dari aplikasi lain. Dulu fokus jatuh ke awal halaman, sehingga pengguna keyboard dan pembaca layar kehilangan posisi. Fokus di tombol sudah bertahan sebelumnya.

## Kontrak yang berubah (mandatory, for other agents)
- none

## Kebutuhan integrasi (for the integrator)
- New modules in `server.mjs`: no
- Proposed `PROJECT_STATUS.md` index line: UI dicek di emulator Android 15; bilah Simpan Susunan acara tidak lagi menutupi isian saat keyboard terbuka.

## Actual verification
- Alat: AVD milik proyek lain, dijalankan `-read-only` sehingga tidak ada yang tersimpan. Android 15, Chrome 124, 376 × 715 CSS px, keyboard Gboard, Mode Uji, data fiktif.
- Perbaikan 4172541 dan f887db1 dicoba ulang: kembali ke kartu semula, pesan gagal muat dan "Coba lagi", pencarian Volunteer dengan keyboard.
- Keyboard: isian teks di halaman dan dialog portal diketuk satu per satu. Hanya Info Master yang tertutup; sudah dibetulkan dan disimpan dengan ketukan nyata.
- Mentor: aktivasi perangkat, konfirmasi, cari nama, tandai siswa, tinjau, selesaikan, buka form koreksi. Permintaan simpan digagalkan, lalu jawaban server dihilangkan sesudah data tersimpan: keduanya memberi pesan "Belum pasti tersimpan" dan "Coba simpan lagi" berhasil. Offline lalu online kembali memuat data dari server.
- Absensi kantor dengan lokasi tiruan: dialog izin lokasi Chrome, penolakan di luar radius, check-in, dan check-out. Check-out dengan koordinat yang persis sama ditandai "dugaan lokasi palsu", sesuai aturan.
- check 368 file ok, unit 512/512. Chrome di emulator Firebase: Susunan acara, akun Mentor (A2.3) dan perangkat Mentor (A2.4a) lulus. Dua langkah test baru terbukti gagal bila perbaikannya dicabut. Working tree memuat paket teks besar dari Codex saat diuji.
- Not tested: HP fisik, TalkBack, berbagi ke WhatsApp, membaca Google Sheet lewat tautannya, mengirim koreksi absensi, `identity-review.html` dan `account-recovery.html` dengan keyboard, dialog "Periksa berkas" di impor, dan sebagian dialog di Penugasan (divisi), Inventaris (pinjam) dan Susunan acara (Kelompok, Barang, Evaluasi).

## Risks and open questions
- Chrome 124 di emulator tidak punya CloseWatcher. Di sana tombol Kembali saat dialog Mentor terbuka menutup dialog dan pindah satu layar, sehingga isian koreksi hilang. Chrome yang lebih baru tidak diuji pada putaran ini.

## Serah terima
- Task author and turn status: Claude, selesai.
- Local changes of other tasks that are kept: `.claude/launch.json`; paket teks besar dari Codex (`msa-finance.js`, `ui/msa-{admin,finance,roles,volunteers}.css`, empat file test, `tests/fixtures/msa-large-text.mjs`, `docs/status/2026-12-27-codex-ui-teks-besar.md`); `screenshots/` untracked.

## For the reviewer
- Requested focus: media query bilah Simpan di `ui/msa-rundown.css`.
