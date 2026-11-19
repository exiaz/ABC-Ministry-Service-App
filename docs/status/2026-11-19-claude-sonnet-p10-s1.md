# P10 S1 — Kepala halaman seragam dan residu P7 (Sonnet)

Tanggal 19 November 2026. Branch `development`, baseline `dc7e1b0`. Tidak ada commit, push, atau delegasi.

## Perubahan dan bukti (harness statis, `.emulator-data/p10/shot.mjs`; computed style 360 dan 1365 px)

Tangkapan sebelum/sesudah: `.emulator-data/p10/{before,after}-{core,events}-{360,1365}.png`; angka di `after.json`.

1. **Tombol akun** — terbuka sebelumnya: `msa-core` kelas `secondary` (putih), `msa-events` `ui-btn--text` (teks merah). Sekarang keduanya `ui-btn ui-btn--tertiary` (kuning) "Periksa ulang izin" dan `ui-btn ui-btn--secondary` "Keluar", persis pola `msa-session.js:138`. Tinggi 48 px, posisi sama di 360 dan 1365 px. Id dan teks tetap.
2. **`<summary>Program (opsional)</summary>`** — terbuka sebelumnya: `rgb(200,30,30)`. Sekarang tinta `rgb(35,31,32)` (`msa-intake.css`, aturan `.msa-events summary:not(.ui-chip)`). Catatan: `body.ui-admin summary` (`ui/msa-admin.css:44`, "Administrasi platform" di `msa-core`) masih `var(--primary)`; tidak diubah karena di luar butir.
3. **Baris anggota `msa-core`** — terbuka: 112 px (360) dan 96 px (1365). Sekarang 104 px dan 60 px, padding token `--space-2/3/4/5`, celah baris `0`/`--space-1`, tetap ≥48 px. Aturan baru memakai `#core-member-list` karena `body.ui-admin :is(...,#detail)` memiliki spesifisitas ID.
4. **Label PIC anonim** — asal: `backend/msa-calendar.mjs:26` mengirim `'Anggota '+8 hex pertama membershipId`; `msa-events.js` detail (baris 98) menampilkannya mentah. API tidak mengirim nama. Sekarang detail menampilkan "PIC belum bernama" (atau "Anda"), tanpa potongan ID (`picDetail` di `msa-events.js`). Kartu daftar sudah menyembunyikan label anonim lewat `picText`.

## Berkas diubah
`msa-core.html`, `msa-events.html`, `msa-events.js` (satu helper tampilan), `msa-intake.css`, `ui/msa-admin.css`. Tidak ada tes yang assertion-nya berubah (tes memakai id).

## Hasil tes
- `npm.cmd run check`: lulus (279 berkas).
- `npm.cmd test`: 416/416 lulus.
- `node tests/stage3.mjs --stage9b2`: PASS.
- `node --test tests/msa-portal-browser.mjs`: **GAGAL** (2 kali dengan perubahan, ~130 dtk) dengan `Error: The client has already been terminated` (Firestore, setelah pilot berhenti lebih awal). Dijalankan ulang dengan berkas S1 dikembalikan ke HEAD (baseline): gagal identik, jadi bukan akibat S1. Akar masalah sebenarnya (langkah yang membuat pilot berhenti) belum dipastikan; log di `.emulator-data/p10/portal-browser*.log`, `portal-baseline.log`. Perlu diagnosis Codex/orkestrator.

## Kontrak yang berubah
Hanya kelas CSS tombol akun dan teks detail PIC: lama "Anggota xxxxxxxx" → baru "PIC belum bernama". Id, name, data-*, ARIA, rute, API tidak berubah.

## Kebutuhan integrasi
**Codex:** `backend/msa-calendar.mjs:26` perlu mengirim nama tampilan PIC (atau `picDisplayName`) bila pemanggil berhak melihat; UI lalu memakainya menggantikan "PIC belum bernama". Pustakan juga bahwa `msa-events.js` `options.pics` sudah punya `label` untuk daftar.
Tidak ada perubahan `sw.js`/`server.mjs`.

## Serah terima
Path: lima berkas di atas + laporan ini. Perubahan lokal tugas lain (collab-guard, AGENTS.md, 00-aturan-worker, collab-guard.test, berkas P10/rencana) tidak disentuh. Ditunda: tangkapan penuh dengan emulator (harness statis dipakai; JS dikosongkan, DOM diisi fiktif); `summary` admin merah di `msa-core`.

## Usulan commit
Summary: `fix(ui): P10 S1 kepala halaman seragam dan residu P7`
Description: Tombol akun msa-core/msa-events memakai pola portal (tertiary/secondary), ringkasan Program (opsional) berwarna tinta, baris anggota msa-core dirapatkan sesuai token, dan detail pelayanan menampilkan "PIC belum bernama" alih-alih potongan ID.
