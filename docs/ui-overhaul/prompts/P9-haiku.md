# P9 — prompt worker Haiku (tugas mekanis)

Disusun orkestrator 19 November 2026 dari baca status `a2e0e6b`. Model: Haiku 5.5. H1 dan H2 tidak berbagi berkas dan boleh berurutan dalam satu sesi. Jangan jalankan H1 bersamaan dengan worker lain yang menulis `msa-access.js`.

## Aturan bersama (tempel di awal setiap prompt)

```
Workspace: D:\Work\ABC Ministry Service App\abc-ministry-service-app, branch development. Baca AGENTS.md.
Mulai: git status --short. Berkas di "mockup ui_ux/" milik pengguna: jangan sentuh.
Tulis HANYA berkas di "Lingkup tulis". Jangan ubah logika, backend, atau teks lain. Bila ragu atau tes gagal karena hal di luar lingkup: berhenti dan laporkan, jangan menebak.
Selesai: jalankan perintah di "Cek", laporkan hasil aktual. Tanpa commit/push.
```

## H1 — Hapus tombol ganda "Pilih akun lain" (S)

Lingkup tulis: `msa-access.js`, dan `tests/msa-access-browser.mjs` hanya bila assertion menghitung tombol itu.

Di 1365 px tombol "Pilih akun lain" muncul dua kali: `msa-access.js` sekitar baris 59 (kepala panel, `data-act="restart"`) dan sekitar baris 121 (di dalam `.acc-counts`). Hapus yang di baris 121 saja; pertahankan baris 59 beserta `data-act="restart"`. Pastikan handler `restart` masih terpasang dan tidak ada CSS yang hanya menargetkan tombol yang dihapus (`grep -n "acc-counts" ui/*.css`).
Cek: `npm.cmd run check`; `node tests/msa-access-browser.mjs` dengan `ABC_MSA_AUTHZ=1`.

## H2 — Entri PROJECT_STATUS untuk P3c–P8c dan M1–M3 (S)

Lingkup tulis: `PROJECT_STATUS.md` saja, tambahkan satu entri di atas entri teratas. Tugas integrator; kerjakan hanya bila pengguna menyetujui H2.

Tulis satu entri bertanggal 19 November 2026 berjudul "UI/UX overhaul P3c–P8c dan UI M1–M3". Isi singkat, satu paragraf per kelompok, hanya fakta dari laporan berikut (jangan menambah angka yang tidak tertulis di sana):
- P3c: `docs/status/2026-11-10-claude-p3c-orkestrasi.md`
- P4–P7: laporan `docs/status/` bertanggal 2026-11-10 s/d 2026-11-14 bernama p4*, p5*, p6*, p7*
- P8a–P8c: `docs/status/2026-11-15-claude-p8a-kosmetik.md`, `docs/status/2026-11-15-claude-p8b-tes-ui.md`
- M1: `docs/status/2026-11-16-claude-m1-ui-integrasi.md`; M2/M3: `docs/status/2026-11-17-claude-m2-m3-ui-integrasi.md`
- Pensiun admin lama: `docs/status/2026-11-18-claude-sonnet-pensiun-admin-lama.md`
Untuk tiap kelompok tulis: status (IMPLEMENTED/PARTIAL), hasil tes yang tercatat, yang belum diuji, tautan laporan. Akhiri dengan "Produksi: NO-GO." Ikuti gaya entri yang sudah ada.
Cek: `git diff --check -- PROJECT_STATUS.md`; tautan relatif menunjuk berkas yang ada (`ls` tiap path).
