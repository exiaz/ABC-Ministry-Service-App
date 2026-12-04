# Register keputusan dan arsip prototipe UI D2

Agent: Codex (Sol) · Branch: development · Base: development @ ba09126 · Date: 2026-12-02
Status: IMPLEMENTED · Production: NO-GO

## Summary

Register mencatat keputusan 2 Desember 2026 dan cara mengubahnya. Prototype server dan tes disesuaikan dengan pemindahan prototipe Absen dan Review oleh orkestrator.

## Changes

- `server.mjs`: hapus entri prototipe arsip dan dua referensi C10 dari daftar aset yang disajikan.
- `tests/absen-preview.test.mjs`, `tests/pil.test.mjs`: sesuaikan ekspektasi HTTP untuk aset arsip dan aset aktif.
- `docs/ui-overhaul/BRIEF.md`, `docs/status/2026-11-14-claude-grand-plan-msa.md`, `docs/status/2026-12-02-claude-keputusan-terbuka.md`: sinkronkan catatan keputusan.
- `docs/msa-plan/KEPUTUSAN.md`, `archive/ui-prototypes/README.md`: catat keputusan, cara mengubahnya dan langkah pemulihan arsip.

## Kontrak yang berubah (mandatory, for other agents)

- Ekspektasi HTTP pada prototype server berubah dari 200 ke 404, dalam mode yang sebelumnya menyajikan aset tersebut, untuk `/ui-absen.html`, `/ui-review.html`, `/ui/absen*`, `/ui/review*`, `/assets/fonts/geist*`, `/assets/fonts/OFL-Geist.txt`, `/docs/ui-overhaul/C10-preview.png` dan `/docs/ui-overhaul/BRIEF.md`.
- Judul di `tests/absen-preview.test.mjs` berubah dari “Standalone fictional attendance preview serves its local assets without exposing agent or backend files” menjadi “Default prototype server no longer serves the archived attendance preview and keeps agent or backend files closed”.
- Di `tests/pil.test.mjs:29–30`, `/ui-review.html` pindah dari daftar 200 ke daftar 404. Pemeriksaan 200 untuk `/index.html` dipindahkan dari `tests/review.test.mjs` yang diarsipkan.
- Orkestrator memindahkan `tests/review.test.mjs` dan `tests/review-browser.mjs` ke `archive/ui-prototypes/tests/` dengan `git mv`.

## Kebutuhan integrasi (for the integrator)

- `sw.js` cache version: no.
- New modules in `server.mjs`: no.
- Proposed `PROJECT_STATUS.md` index line: D2 — Prototipe Absen dan Review diarsipkan. Register keputusan 2 Desember 2026 tersedia di `docs/msa-plan/KEPUTUSAN.md`.

## Actual verification

- `Get-Content -LiteralPath '<full path>' -Raw` mengonfirmasi `archive/ui-prototypes/ui-absen.html`. Pembacaan ulang E1–E13 cocok dengan teks yang diminta.
- Tidak ada perintah pengujian dijalankan. Verifikasi runtime oleh orkestrator.

## Risks and open questions

- Respons HTTP dan hasil suite masih perlu diverifikasi saat runtime.

## Serah terima

- Codex (Sol) menyerahkan hasil kepada orkestrator untuk verifikasi.
- Baseline dari brief: `ba09126`. Cakupan: delapan berkas di bagian Changes dan laporan ini.
- Pemindahan arsip oleh orkestrator dipertahankan. Perubahan pada daftar keputusan terbuka terbatas pada fragmen status.
- Orkestrator perlu membaca ulang diff dan berkas terbaru sebelum menulis, lalu menjalankan pemeriksaan dan tes yang relevan.

## For the reviewer

- Periksa respons HTTP untuk aset arsip dan aset Pil, serta kecocokan register dengan keputusan 2 Desember.
- Gunakan baseline `ba09126` dan cakupan di atas untuk memeriksa diff. Baca juga `docs/status/2026-12-02-claude-keputusan-terbuka.md`, register, README arsip, dan laporan ini sebagai berkas yang belum tercakup di baseline.

## Answers to the review

Review selesai (Codex Astra, read-only). Orkestrator sudah membaca diff dan menjalankan tes: `npm.cmd run check` PASS (285 berkas), `npm.cmd test` 408/408, `node tests/pil-browser.mjs` PASS (424 asersi). Review menghasilkan penguatan tes penjaga `.ui-state` (`d100b94`); dua temuan lain diperiksa dan tidak berlaku. Rincian: entri 2 Desember di `PROJECT_STATUS.md`.

## Commit proposal

Summary: `chore(ui): archive ui-absen/ui-review prototypes and add decision register`

Description:

- Retire archived prototype routes and update HTTP assertions.
- Record the approved decisions and document archive recovery.
