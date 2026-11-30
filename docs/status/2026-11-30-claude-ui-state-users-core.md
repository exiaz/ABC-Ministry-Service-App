# Markup status `.ui-state` untuk msa-users dan msa-core — Claude, 30 November 2026

Agent: Claude (orkestrator, dikerjakan langsung) · Branch: development · Base: development @ 0d6c581 · Status: IMPLEMENTED (tampilan dan satu syarat tunggu tes); verifikasi manual: belum · Produksi: NO-GO

Delegasi ke Codex dicoba dua kali dan ditolak guard (`SCOPE_CONFLICT` dengan klaim sesi Claude sendiri di worktree yang sama); perubahan kecil ini dikerjakan langsung oleh orkestrator.

## Perubahan
- `msa-users.js`: import `uiIcon`; `stateHtml` lokal; status memuat (spinner), galat (`ui-state--error`, `role="alert"`) dan kosong ("Tidak ada akun yang cocok.") di `#msa-list` kini `.ui-state`. Teks tidak berubah. `#msa-feedback` tetap teks.
- `msa-core.js`: import `uiIcon`; `stateHtml` lokal; kosong program ("Belum ada program untuk organisasi ini."), kosong anggota ("Belum ada anggota.") dan ditolak ("Anda tidak memiliki izin melihat daftar anggota.") kini `.ui-state`. `#feedback` tetap teks.
- `ui/msa-admin.css`: tiga aturan spasi/grid untuk `.ui-state` di `body.msa-core` dan `body.a1-users` (daftar anggota berupa grid, sehingga status memakai `grid-column:1/-1`).
- `tests/msa-portal-browser.mjs` baris 202 (satu-satunya edit tes): `document.querySelector('#msa-list')?.childElementCount>0` -> `document.querySelector('#msa-list [data-user]')!==null` (status memuat kini berupa elemen sehingga syarat lama lolos terlalu dini).

## Verifikasi (dijalankan)
- `npm.cmd run check` PASS (286 berkas); `npm.cmd test` 410/410; `git diff --check` bersih.
- `node --test tests/emulator/msa-worst-data-ui.mjs` PASS 1/1 (mencakup users dan core pada 360, 768, 1365 px dengan data terburuk).
- `node tests/msa-portal-browser.mjs` PASS 1/1 (699 detik; menjalankan `/msa-users.html` dan `/msa-core.html`, termasuk teks "tidak memiliki izin" dan "Belum ada program").
- `node tests/stage3.mjs --stage8` PASS (Chrome Stage 8: keadaan viewer/kosong/dicabut dan empat lebar layar).

## Belum diuji
Tampilan visual status baru di layar (tidak ada tangkapan layar yang saya periksa); perangkat fisik, Safari/iOS, pembaca layar. Keadaan galat `#msa-list` hanya diuji lewat teks, bukan tampilan.

## Kontrak yang berubah
Hook, teks, `id`, `data-*`, route, API: tidak ada. Tes: syarat tunggu di `tests/msa-portal-browser.mjs:202` (lama -> baru di atas). Penanda yang hilang: kelas `core-empty-state` pada status kosong program (tidak dipakai tes; aturan CSS-nya tetap ada tetapi tidak lagi mengenai elemen apa pun).

## Kebutuhan integrasi
`sw.js` tidak ada di repo; tidak ada modul server baru.

## Serah terima
Selesai untuk paket ini. Terbuka: pemeriksaan visual status baru; `--type-body`; halo dasbor Mentor.

## Usul commit (Inggris)
Summary: `feat(ui): use shared ui-state markup for users and core list states`
Description: Render loading, error, empty and denied states of msa-users and msa-core lists with `.ui-state`; keep all texts and hooks; update the msa-portal-browser wait condition to `[data-user]` so the loading state no longer satisfies it.
