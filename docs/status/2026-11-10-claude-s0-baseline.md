# S0 Rapikan: baseline sebelum P3c–P7

Agen: Claude (orkestrator) · Branch: development · Basis: 9b1468a + perubahan lokal (`account-recovery.js` P3, pemulihan operator Codex) · Tanggal: 2026-11-10
Status: PARTIAL (baseline emulator belum selesai saat laporan ditulis; commit dan pembersihan worktree menunggu pengguna) · Produksi: NO-GO

## Ringkasan
Baseline diambil pada workspace apa adanya. Unit dan check lulus. Dari enam suite emulator yang sudah selesai, dua gagal **sebelum** pekerjaan baru dimulai; keduanya di layar yang disentuh P3. Mockup P4 diekstrak dan prompt P4b/P4c dikoreksi terhadap data yang benar-benar dikirim API.

## Perubahan
- `PROJECT_STATUS.md`: entri 10 November (aditif) untuk P0–P3 dan grand plan.
- `docs/ui-overhaul/prompts/P4b-portal-beranda.md`, `P4c-pelayanan-kalender.md`: koreksi setelah melihat mockup (lihat "Temuan mockup").
- `.emulator-data/mockup-p4/` (diabaikan Git): D5, D10, D8, D8b, D8c sebagai JPEG.
- Tidak ada kode aplikasi yang diubah.

## Baseline (dijalankan 10 November, workspace utama)
| Suite | Hasil | Catatan |
|---|---|---|
| `node tests/check.mjs` | lulus, 249 berkas | |
| `npm.cmd test` | 274/274 | |
| `stage3 --a1` | PASS | 69 detik |
| `stage3 --a2-1` | **FAIL** | `tests/emulator/msa-a2-1-ui.mjs:21`: `.msa-brand` tidak terlihat dalam 30 detik pada salah satu dari empat halaman (admin, mentor, demo, `/username.html`); halaman mana belum ditentukan |
| `stage3 --a2-2` | PASS | |
| `stage3 --a2-3` | PASS | |
| `stage3 --a2-4a` | PASS | |
| `stage3 --a2-4b` | **FAIL** | `tests/emulator/msa-a2-4b-ui.mjs:17` (dipanggil dari baris 31, tangkapan `fresh-login` di `mentor-account.html`): ada isian terlihat dengan `font-size` < 16 px |
| `--a2-4c`, `--stage8`, `--stage9a` | PASS | |
| `--stage9b1`, `--stage9b2`, `--visual`, `msa-portal-focus-browser`, `msa-portal-browser` | PASS | berjalan sesudah patch P3c diterapkan ke workspace, jadi bukan baseline murni |

Diagnosis sesudahnya: `--a2-1` gagal karena tes membuka akar server Mentor/demo yang menjawab 404 sejak PWA lama dihapus (`1658bf7`), bukan regresi UI; diserahkan ke Codex. `--a2-4b` diperbaiki di P3c ([laporan](2026-11-10-claude-p3c-orkestrasi.md)).

Kedua kegagalan belum dibandingkan dengan commit sebelum P2b/P3, jadi asalnya belum terbukti. Keduanya menyentuh layar masuk/Mentor dan diperlakukan sebagai pekerjaan orkestrator di P3c (butuh emulator, yang tidak tersedia bagi worker headless).

## Temuan mockup (dilihat langsung)
- **D5/D10 Beranda Admin:** tiga ubin (abu, kuning, hitam), kartu merah "Dasbor kehadiran", daftar "Pelayanan berikutnya", item nav "Dasbor kehadiran". API beranda (`/api/portal/dispatch/api/stage9b2/dashboard`) hanya mengirim `upcoming`, `assigned`, `drafts`, `horizonDays`, `organizations[].canCreate`. Maka kartu dan nav Dasbor tidak dibuat sampai P6, dan label ubin "Pelayanan minggu ini"/"Volunteer bertugas" tidak dipakai.
- **D8/D8b/D8c Kalender:** tab Minggu/Bulan, strip pekan bertitik, tiga kapsul filter (Organisasi, Program, Status) yang membuka bottom sheet, keadaan kosong dengan "Buat pelayanan" dan "Atur ulang filter". Halaman sekarang punya `#calendar-filters`, `#filter-program`, `#filter-from`, `#filter-to`; filter Organisasi/Status dan tampilan Bulan belum diverifikasi ada.

## Worktree lama
Tujuh worktree di `abc-msa-wt/` masing-masing masih memuat 12–22 berkas berubah yang belum di-commit; tidak disentuh. Penghapusan menunggu izin pengguna.

## Kontrak yang berubah
Tidak ada.

## Kebutuhan integrasi
- Commit menunggu izin pengguna, diusulkan tiga commit terpisah: (a) `account-recovery.js` lanjutan P3; (b) pemulihan operator Codex (`.agents/hooks/coord.mjs`, skill, `AGENTS.md`, `tests/collab-hooks.test.mjs`, laporannya); (c) dokumen grand plan, prompt, laporan ini dan `PROJECT_STATUS.md`.
- Worktree worker dibuat dari `HEAD`, jadi tidak memuat perubahan `account-recovery.js` sebelum (a) di-commit.

## Risiko dan pertanyaan terbuka
- Baseline emulator belum lengkap.
- Dua kegagalan baseline berarti P3 yang sudah di-commit belum bersih di suite `--a2-1` dan `--a2-4b` (keduanya tidak dijalankan saat P3).

## Serah terima
Claude masih penulis aktif (lanjut P3c). Tidak ada commit, push, merge, atau deploy.

## Usulan commit
Summary: `docs(ui): baseline S0, entri status P0–P3, koreksi prompt P4`
Description: Hasil baseline sebelum P3c–P7 (dua kegagalan emulator yang sudah ada dicatat), entri PROJECT_STATUS untuk P0–P3, dan koreksi prompt P4b/P4c terhadap data API yang tersedia.
