# P9 S4: sisa P3c dan tangkapan setelah P8

Agen: Claude (worker Sonnet) · Branch: development · Basis: development @ 695e2ce · Tanggal: 2026-11-19
Status: PARTIAL (ikon galat Mentor diperbaiki; `.brand-copy` 10 px di tiga halaman di luar lingkup tulis) · Produksi: NO-GO

## Ringkasan
Dari tiga sisa P3c, hanya ikon galat halaman Mentor yang masih terbuka; penyebabnya CSP Mentor memblokir mask `data:` dan kini diganti ikon CSS murni di `mentor-account.css`. Tinjauan visual Pemulihan dan peninjau sudah dilakukan dan tidak menemukan cacat. Ukur `.brand-copy` menemukan 10 px (bukan 12 px) di Pemulihan, Tinjauan identitas, dan Kesiapan migrasi.

## Status per butir (bukti)
1. Ikon galat di halaman Mentor: **TERBUKA, diperbaiki.** Sebelum: `ui/msa-auth.css:61,66` memakai `mask:url("data:image/svg+xml,...")`; CSP `server.mjs:43` (`default-src 'self'`) memblokir `data:` sehingga tangkapan `mentor-login-galat-390` menampilkan tepi merah dengan ruang ikon kosong. Sesudah: `mentor-account.css` (akhir berkas) menggambar lingkaran + glyph "i"/"!" tanpa gambar; computed `::before` `maskImage:none`, 24 px, tangkapan `mentor-feedback-zoom.png` menunjukkan ikon "!" merah di kiri teks.
2. Tinjauan visual Pemulihan (`account-recovery.html`, permintaan, peninjau tertutup/terbuka): **TERTUTUP (sudah beres).** Empat lebar, `scrollWidth - innerWidth = 0` di semua, tangkapan `recovery-*`. Bilah info/galat memakai ikon mask `data:` yang tampil (halaman tidak diberi CSP Mentor di server pilot `f.base`); tidak ada perbaikan.
3. Ruang peninjau (`identity-review.html`, sebelum dan sesudah masuk): **TERTUTUP.** Tanpa overflow di empat lebar, tangkapan `identity-review*`; bilah info biru "Cakupan peninjau telah diperiksa oleh server." tampil dengan benar.
4. `.brand-copy` (computed style, empat lebar): halaman Mentor `mentor-account` **12 px** (sesuai). **10 px** di `account-recovery.html`, `identity-review.html`, `migration-readiness.html`: sumbernya `msa-intake.css:3` (`.msa-brand .brand-copy{font-size:10px}`); `a2e0e6b` hanya mengubah `msa-shell.css:103` (kapsul shell). Ini di luar lingkup tulis S4, dicatat sebagai temuan.

## Perubahan
- `mentor-account.css`: tambah dua aturan `::before` untuk `#account-feedback` pada layar masuk Mentor (ikon CSS murni; spesifisitas dinaikkan dengan prefiks `html` agar menang atas `ui/msa-auth.css` yang dimuat belakangan). Tidak ada perubahan JS/HTML.

## Tangkapan (di `.emulator-data/s4-screenshots/`, 360/390/768/1365 px)
`mentor-login-galat-{w}.png`, `mentor-feedback-zoom.png`, `recovery-request-{w}.png`, `recovery-reviewer-closed-{w}.png`, `recovery-reviewer-open-{w}.png`, `identity-review-{w}.png`, `identity-review-masuk-{w}.png`, `migration-readiness-{w}.png`. Skrip bukti sekali pakai ada di scratchpad sesi dan tidak ikut repo.

## Kontrak yang berubah
Tidak ada (`id`, `name`, `data-*`, ARIA, rute, teks tetap).

## Kebutuhan integrasi
- Versi cache `sw.js`: tidak. Modul baru di `server.mjs`: tidak.
- Temuan untuk pemilik `msa-intake.css`: `.brand-copy` 10 px di tiga halaman; naikkan ke 12 px bila ingin seragam dengan shell (`msa-intake.css:3`, ukur dengan computed style).
- Alternatif jangka panjang untuk ikon Mentor: izinkan `img-src data:` di CSP mode Mentor (Codex, `server.mjs`) lalu hapus aturan CSS khusus ini.

## Verifikasi aktual
- `npm.cmd run check`: 279 berkas lulus. `npm.cmd test`: 415/415.
- Tes pilot/emulator via skrip bukti (Chrome, 4 lebar): lulus, tanpa overflow horizontal, tanpa galat CSP terekam.
- `node tests/stage3.mjs --a2-4b`: PASS. `node tests/stage3.mjs --a2-3`: PASS (run ulang; keluaran run pertama tidak terekam). Keduanya dijalankan setelah perubahan CSS.
- Belum diuji: Safari/iOS, screen reader, perangkat fisik.

## Risiko dan pertanyaan terbuka
- Glyph "i"/"!" memakai huruf font halaman, bukan ikon SVG; secara visual setara tetapi bukan sumber ikon yang sama dengan portal.

## Serah terima
- Penulis: Claude worker, selesai. Baseline 695e2ce; path: `mentor-account.css`, laporan ini.
- Perubahan lokal milik pihak lain dipertahankan: `AGENTS.md`, `.agents/hooks/collab-guard.mjs`, `docs/ui-overhaul/prompts/00-aturan-worker.md`, `tests/collab-guard.test.mjs`.
- Tersisa: `.brand-copy` 10 px (`msa-intake.css`), di luar lingkup.

## Usulan commit
Summary: `fix(ui): ikon umpan balik Masuk Mentor tanpa mask data: (CSP)`
Description: Mask data: di ui/msa-auth.css diblokir CSP mode Mentor sehingga ikon galat/info kosong. Ikon digambar dengan CSS murni di mentor-account.css. Tidak ada perubahan JS, HTML, atau teks.
