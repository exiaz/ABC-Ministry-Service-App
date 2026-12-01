# Markup loading dan empty state pada Akses efektif

Agent: Codex · Branch: development · Base: development @ 15fdf5e · Date: 2026-12-01  
Status: IMPLEMENTED · Production: NO-GO

## Summary

Empat state pada halaman Akses efektif memakai markup bersama `.ui-state`. Static guard memeriksa enam halaman yang sudah dimigrasikan.

## Changes

- `msa-access.js` memakai spinner saat mencari akun dan menghitung akses efektif, serta ikon informasi saat organisasi atau hasil saringan kosong.
- `tests/ui-state-markup.test.mjs` memeriksa penggunaan `.ui-state`, menolak markup `class="msa-empty"` pada enam halaman, dan memeriksa spinner pada Akses efektif.
- `docs/status/2026-12-01-codex-sol-ui-state-access.md` mencatat perubahan dan serah terima verifikasi.

## Kontrak yang berubah

Tidak ada perubahan pada teks, `id`, `name`, `data-*`, atribut ARIA yang sudah ada, route, atau endpoint. `role="status"` untuk loading pindah ke pembungkus dan spinner dekoratif memakai `aria-hidden="true"`. Class `msa-empty` dihapus dari `msa-access.js`. Perubahan assertion lama → baru tidak ada.

## Kebutuhan integrasi

- Cache `sw.js` tidak perlu diperbarui karena berkas itu tidak ada menurut brief.
- Modul server baru tidak ada.
- Usulan baris indeks `PROJECT_STATUS.md` adalah “Empat state Akses efektif memakai `.ui-state` dan static guard mencakup enam halaman.”

## Verifikasi (Actual verification)

Worker: tidak dijalankan (worker tanpa shell).

Orkestrator Claude (1 Desember 2026, setelah membaca diff `msa-access.js`; diff sesuai brief):
- `npm.cmd run check` PASS (287 berkas); `npm.cmd test` 411/411; `node --test tests/ui-state-markup.test.mjs` 1/1; `git diff --check` bersih.
- `node tests/msa-access-browser.mjs` PASS 1/1 (129 detik).
- Belum diuji: tampilan visual empat status baru di layar; tes penjaga belum dicoba dengan sengaja merusak markup (uji negatif); perangkat fisik, Safari/iOS, pembaca layar.

## Risks and open questions

Tampilan loading dan empty state masih menunggu verifikasi browser.

## Serah terima

- Codex menyerahkan hasil implementasi kepada orchestrator.
- Baseline `15fdf5e`. Scope mencakup `msa-access.js`, `tests/ui-state-markup.test.mjs`, dan laporan ini.
- Perubahan lokal tugas lain di luar scope dipertahankan. Git status tidak diperiksa sesuai brief.
- Orchestrator membaca ulang laporan, diff, dan berkas terbaru sebelum menulis. Jalankan `npm.cmd run check`, `npm.cmd test`, `node --test tests/ui-state-markup.test.mjs`, `node tests/msa-access-browser.mjs`, dan `git diff --check`.

## For the reviewer

- Periksa empat state, teks dan ARIA loading, serta cakupan static guard.
- Tinjau `git diff 15fdf5e -- msa-access.js tests/ui-state-markup.test.mjs docs/status/2026-12-01-codex-sol-ui-state-access.md` dan baca langsung dua berkas baru bila masih untracked.

## Answers to the review

Belum ada hasil review.

## Commit proposal

Summary: feat(ui): use shared ui-state markup for msa-access loading and empty states

Description:
- Use shared UI states for account search, access calculation, and empty results.
- Add a static regression guard for migrated pages.
