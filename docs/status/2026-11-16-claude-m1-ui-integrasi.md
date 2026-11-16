# M1 UI: pemilih organisasi dan halaman Akses efektif — integrasi (Claude, orkestrator)

Agen: worker Sonnet 5.5 (`m1-ui`, 516 dtk, laporan `2026-11-16-claude-m1-ui-worker.md`) + Claude (tinjauan, perbaikan, integrasi) · Branch: development · Baseline: `4bad49f` · Tanggal: 2026-11-16 · Status: IMPLEMENTED di balik `ABC_MSA_AUTHZ=1` + namespace `test-*`. Produksi: NO-GO

## Perubahan
- Worker: `msa-session.js` (kapsul + lembar organisasi, header `X-MSA-Organization`, 403 `organization-revoked` → lembar wajib-pilih, menu akun tanpa label peran untuk non-Superadmin), `msa-portal.js` (kartu Beranda), `msa-access.html/js` (baru), gaya di `msa-shell.css` dan `ui/msa-admin.css`, `tests/msa-access-browser.mjs` (baru). Semua kode baru hanya aktif bila profil memuat `organizations`.
- Orkestrator:
  - `admin-server.mjs`: daftar aset `msa-access.html`, `msa-access.js`.
  - `tests/msa-portal-focus.test.mjs`: stub untuk impor baru (`setMsaOrganizations`, `msaActiveOrganization`) dan metode DOM `remove`/`before`; assertion tidak diubah.
  - Perbaikan tampilan dari tangkapan: tombol daftar/alasan Akses efektif tidak lagi merah (gaya tombol `ui-admin` dikalahkan), judul tidak runtuh vertikal di 360 px (`flex:1 1 200px`), kapsul `position:absolute` (tidak melayang di atas isi), jarak ikon pencarian, tinggi baris hasil ≥64 px.

## Verifikasi aktual
- `node tests/check.mjs` lulus (266 berkas).
- `npm.cmd test`: 369 lulus, 1 gagal — `tests/collab-hooks.test.mjs` milik perubahan hook sesi lain yang belum di-commit (`.agents/hooks/*`, `AGENTS.md`), bukan M1.
- `node tests/msa-portal-browser.mjs` (flag mati): PASS — tampilan lama tidak berubah.
- `node tests/msa-access-browser.mjs` (`ABC_MSA_AUTHZ=1`): PASS 3 kali (setelah tiap putaran perbaikan). Ini juga uji pertama login portal nyata dengan flag hidup (profil `organizations`, kapsul/lembar, header konteks, `organization-revoked`, halaman Akses efektif, penolakan non-Superadmin).
- Tangkapan 360/390/768/1365 di `.emulator-data/msa-access-qa/screenshots` diperiksa langsung (360 dan 1365).

## Belum / penyimpangan dari SPEC
- Keadaan kapsul "Memuat organisasi…" dan galat jaringan belum dibuat (dicatat worker).
- "Pilih akun lain" muncul dua kali di 1365 px (kolom Organisasi dan kartu hasil); kosmetik.
- Pembaca layar, Safari/iOS, perangkat fisik belum diuji.

## Kontrak yang berubah
Tidak ada kontrak API baru dari UI. `resumeMsaSession` menerima opsi `onDenied` (dipakai `msa-access.js`). Ekspor baru `setMsaOrganizations`, `msaActiveOrganization` di `msa-session.js`.

## Kebutuhan integrasi / Serah terima
Path: berkas di atas, brief `docs/ui-overhaul/prompts/M1-ui-organisasi-akses.md`, laporan worker dan berkas ini. Worktree `../abc-msa-wt/m1-ui`, `1de-api`, `1de-wire`, `p8a-kosmetik`, `p8b-tes-ui` dapat dihapus atas persetujuan pengguna. `PROJECT_STATUS.md` belum diperbarui.

Usulan commit — Summary: `feat(ui): pemilih organisasi dan halaman Akses efektif (M1)`; Description: kapsul + lembar organisasi, header konteks, organisasi dicabut, inspektor akses Superadmin; hanya aktif dengan ABC_MSA_AUTHZ=1 di test-*; tes browser baru lulus, tes portal lama tetap lulus.
