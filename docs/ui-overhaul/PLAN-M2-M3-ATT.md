# Rencana kerja: mockup M2/M3 dan audit absensi (ATT)

Dari: Claude (orkestrator) · Tanggal: 16 November 2026 · Status: RENCANA
Masukan: `mockup ui_ux/MSA UI UX overhaul · Mockup M2 dan M3.html` (22 artboard: M2A–M2E, M3A–M3F, keadaan wajib, ATT1–ATT4) dan `mockup ui_ux/MSA UI UX Overhaul Audit Final dan Spesifikasi Perbaikan.pdf` (9 halaman).

## 1. Temuan saat membaca
1. **PDF audit mengukur aplikasi lama, bukan kode sekarang.** Basisnya repo `abc-goes-to-school-attendance-pwa` commit `c42ef29` ("Initial ABC Attendance prototype"), dengan `app.js`, `styles.css`, `sw.js` (`abc-school-v8`), `recentFriday()`, `rosterView`, `.present-btn`. Di workspace aktif `app.js` dan `sw.js` sudah tidak ada (PWA lama dihapus; AGENTS.md), `styles.css` legacy di luar lingkup, dan absensi Mentor kini ada di `mentor-attendance.js`/`mentor-account.*` dengan token Pil. Selektor, nilai warna dan nomor baris di PDF **tidak dapat diterapkan langsung**; yang tetap berlaku adalah *keputusan* Q1–Q5 dan kriteria penerimaannya.
2. **Dua keputusan PDF bertentangan dengan aturan proyek** dan perlu dipilih ulang:
   - Q4 target ketuk 44 px vs AGENTS.md ≥48 px (Pil memakai 48).
   - Q5 font Inter vs sistem Pil (Baloo 2 + Nunito Sans, sudah dihosting sendiri di `assets/fonts/`). Bagian ikon PWA/`sw.js` tidak relevan lagi.
3. **Q1 "Belum diabsen" menyentuh data absensi** (penanda pada rekaman Tidak Hadir otomatis). Ini wilayah Codex dan aturan riwayat absensi (tidak menimpa, jejak perubahan). `mentor-attendance.js` sudah punya konsep `unmarked`/`finalize`; perlu diperiksa apakah penanda sudah ada sebelum mengubah kontrak.
4. **Mockup M2/M3 lengkap dan sesuai brief**: semua layar (termasuk jenis mitra, divisi, tag), varian kontak berizin/tanpa izin, peringatan duplikat lunak, dialog tugaskan dengan batas kewenangan + dampak + alasan wajib, status penugasan ikon+teks, keadaan wajib. Tambahan di luar spesifikasi yang perlu diputuskan: tingkat izin pemasangan tag ketiga "Boleh dipasang pengelola" (M3F), dan dua varian daftar mitra (kartu vs ringkas).

## 2. Paket kerja (urutan)
| # | Paket | Isi | Pemilik / worker | Bergantung pada |
|---|---|---|---|---|
| 1 | **Audit mockup M2/M3** | Audit `impeccable` seperti M1 (render 360/1365, kontras, target, izin tersirat) | Orkestrator | — |
| 2 | **Spesifikasi UI M2/M3** | Varian terpilih, koreksi audit, teks keadaan, kebutuhan API per layar | Orkestrator | #1 + pilihan pengguna |
| 3 | **2A API mitra + jenis mitra** | `msaPartners`, `msaPartnerContacts`, `msaPartnerKinds`, izin `partners:*`, tes | Sonnet 5.5 / Codex | #2 |
| 4 | **2C API penugasan + divisi + tag** | `msaAssignments` (event-pic/team/division, program-pic), `msaDivisions`, `msaTags`/`msaAccountTags`, validasi §12.2, tes penerimaan skenario 2 | Sonnet 5.5 / Codex | #2; paralel dengan #3 (berkas tidak beririsan) |
| 5 | **UI 2A** | `msa-partners.html/js`, jenis mitra di dasbor Superadmin | Sonnet 5.5 | #3 |
| 6 | **UI 2C** | `msa-assignments.html/js`, divisi, tag | Sonnet 5.5 | #4 |
| 7 | **2B event diperluas + katalog cerita** | API + formulir M2C + M2D | Sonnet / Codex | #3 |
| 8 | **ATT-0 ukur ulang absensi Mentor** | Jalankan kriteria PDF (kontras, ≥48 px, teks ≥12 px, alur 72 siswa di 360/390, tombol selesai terjangkau, nama tombol unik) pada `mentor-attendance.js` sekarang; petakan ATT1–ATT4 ke kode nyata | Orkestrator | — (paralel) |
| 9 | **ATT-1 perbaikan UI absensi** | Ringkasan satu baris + tombol selesai lengket, tanggal default jadwal terdekat (Q2), temuan ATT-0 | Sonnet 5.5 | #8 |
| 10 | **ATT-2 penanda "Belum diabsen" (Q1)** | Kontrak data + ekspor + riwayat, rekaman lama tetap valid | Codex (data absensi) | #8 + keputusan pengguna |

## 3. Keputusan yang diperlukan dari pengguna
1. Q4: 44 px (PDF) atau tetap ≥48 px (AGENTS.md/Pil)?
2. Q5: tetap Baloo 2 + Nunito Sans (Pil) atau ganti Inter?
3. M2A: varian 1 kartu atau varian 2 daftar ringkas?
4. M3F: tambahkan tingkat "Boleh dipasang pengelola" selain supervisor?
5. Worker untuk paket #3–#7 dan #9 (Sonnet 5.5 default; Antigravity bila ingin).

### Jawaban pengguna (16 November 2026)
1. Target ketuk tetap **≥48 px**.
2. Font tetap **Baloo 2 + Nunito Sans** (Pil); bagian Inter dan ikon PWA di PDF tidak dipakai.
3. M2A: **varian 1 kartu**.
4. M3F: **dua tingkat pemasangan tag** ("Boleh dipasang pengelola" dan "Boleh dipasang supervisor"); spesifikasi Fase 2 §6b diperluas.
5. Worker: menunggu pilihan per paket.

## Kontrak yang berubah / Kebutuhan integrasi / Serah terima
Belum ada (rencana). Mockup HTML dan PDF tetap di `mockup ui_ux/` milik pengguna; tidak disalin.
