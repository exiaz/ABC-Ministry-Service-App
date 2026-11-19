# P10 S2 — audit layar P7b dan perbaikan tes portal (Sonnet)

Tanggal 19 November 2026. Branch `development`, baseline `2cb8380` (S1 = `5202388`). Tidak ada commit, push, atau delegasi.

## Langkah 0 — perbaikan tes (`tests/msa-portal-browser.mjs`)
Akar masalah: lihat `2026-11-19-claude-sonnet-p10-diagnosis-portal.md` (race `toggle` Modul + error susulan Firestore).
- Baris 164 lama: `assert.equal(await page.evaluate(()=>document.body.style.overflow),'hidden');`
  → baru: `await page.waitForFunction(()=>document.body.style.overflow==='hidden');` lalu `assert.equal` yang sama (dipertahankan).
- Asersi kunci gulir sesudahnya (baris 168–172) sudah memakai `waitForFunction`; tidak diubah.
- `let browser;` → `let browser,firstError;`; `}finally{… await running;` → `}catch(error){firstError=error;throw error;}finally{… await running.catch(error=>{if(!firstError)throw error;});` agar error pertama tidak tertimpa. Timeout dan asersi lain tidak diubah.
Hasil: `node --test tests/msa-portal-browser.mjs` LULUS (1/1).

## Audit (emulator sungguhan, Superadmin fiktif, 360/390/768/1365 px)
Skrip: `.emulator-data/p10/s2-audit.mjs` (dibuat `make-s2.cjs` dari setup tes portal; di luar `tests/`). Hasil: `.emulator-data/p10/s2/results.json`, tangkapan `s2/*.png`.

| Layar | Overflow | Target <48 px (sebelum → sesudah) | Urutan Tab / cincin fokus | Kontras | Reduced motion |
|---|---|---|---|---|---|
| (e) masuk portal + bilah info | tidak | 6 tautan/summary 44 px → 0 | masuk akal; cincin 3 px tampak di putih/abu/merah | teks kecil 7,48:1; biru 6,67:1; banner ink/biru-muda ≈6:1 | maks 1 µs |
| (a) migration-readiness | tidak | 0 | Segera ke Segarkan/Keluar lalu nav; cincin 3 px putih di tombol merah, tinta di putih | – | 1 µs |
| (b) Visual Studio | tidak | 1 (`a.btn` 44) → 0 | masuk akal | – | 1 µs |
| (c) lembar filter ponsel 360 | tidak (sw=360) | 5 (3 select, tombol 44) → 0 | masuk akal | – | – |
| (d) galat isian `msa-events` | tidak | 6 → 0 | lihat temuan T2 | – | – |
| `msa-users`, `msa-core` | tidak | 0 | – | – | – |

(a) Judul "Cutover produksi: NO-GO": h2 32 px, `text-wrap: balance`, 326×72 px di 360 px: patah dua baris rapi, tidak terpotong. Tidak ada cacat.

## Perbaikan (hanya CSS)
1. `min-height:44px` → `var(--control)` (48 px) di `msa-shell.css` (baris 10, 11, 19, 41), `msa-intake.css` (baris 5, 9, 13, 15, 28) dan `visual-studio.css` (baris 3). Akar: aturan portal `:is(input,select,textarea):not(.ui-input)` (msa-shell:10) mengalahkan `.ui-select`/`.ui-btn`, dan tautan/summary di-hardcode 44 px. Hasil audit: 0 target <48 px di semua layar di atas.
2. Butir (f): `summary` "Administrasi platform" (`msa-core`) dan "Program (opsional)" (`msa-events`) di dalam portal ternyata biru `--msa-blue` (aturan `msa-shell.css:18`), bukan tinta. Ditambah `msa-shell.css:19`: `body[data-msa-portal] :is(.msa-events #draft-optional,.msa-core #core-platform)>summary{color:var(--ink)}`. Terukur: `rgb(35,31,32)` untuk keduanya. (`ui/msa-admin.css:44` yang merah hanya berlaku di luar portal; tidak diubah.)

## Temuan tidak selesai dengan CSS (belum diperbaiki)
- **T1 Lembar filter ponsel tidak mengunci gulir** (c): di 360 px `#calendar-filters` `position:fixed` 360×720, tetapi `body.style.overflow` kosong; halaman di belakang masih bisa digulir. Usulan: pola kunci gulir seperti lembar Modul (`msa-session.js:267`). Pemilik: Claude UI (`msa-events.js`, perlu izin markup/JS).
- **T2 Galat isian memakai gelembung bawaan browser** (d): kirim formulir kosong di `msa-events` memicu validasi native ("Please fill out this field." bahasa Inggris pada Chrome uji); `#feedback` kosong. Usulan: `novalidate` + pesan Indonesia inline atau `setCustomValidity`. Pemilik: Claude UI (JS). `msa-users` tidak punya formulir wajib terisi yang dapat diuji (hanya login/cari).
- **T3 Tes `tests/emulator/msa-visual.test.mjs:111`** (`stage3 --visual`): GAGAL `locator.screenshot: Timeout… element is not stable` pada `img.screenshot()` setelah `#crop-apply`. **Gagal di HEAD 5202388 tanpa perubahan S2**: `msa-shell.css`, `msa-intake.css` dan `visual-studio.css` dikembalikan ke isi HEAD (`git show`, backup di `.emulator-data/p10/s2-backup/`), `--visual` dijalankan sekali: gagal identik (log `.emulator-data/p10/visual-fullbase.out`). Berkas dipulihkan dan `git diff --stat` sama dengan sebelumnya. Dugaan akar (belum terbukti): gambar masih berubah ukuran/animasi saat crop. Pemilik: Claude UI (tes) bila bukan backend.
- **T4** Run audit/tes sesekali berakhir dengan `Error: The client has already been terminated` pada teardown walau semua langkah lulus (muncul pada 1 dari 2 run audit). Error susulan teardown pilot; tidak mengganggu tes portal (lulus).

## Hasil tes
- `npm.cmd run check`: lulus (279 berkas).
- `npm.cmd test`: 417/417 lulus.
- `node tests/stage3.mjs --visual`: **GAGAL** (T3); unit Stage 1–6 PASS; gagal identik pada baseline HEAD penuh tanpa perubahan S2 (3 berkas CSS dikembalikan), jadi bukan regresi S2.
- `node tests/msa-portal-focus-browser.mjs`: 2/2 lulus.
- `node --test tests/msa-portal-browser.mjs`: 1/1 lulus (setelah langkah 0 dan perbaikan CSS).

## Kontrak yang berubah
Hanya ukuran minimum target (44 → 48 px) dan warna dua `summary` di portal; di tes: penantian `waitForFunction` dan penangkapan error pertama. Id, name, data-*, ARIA, rute, API tidak berubah.

## Kebutuhan integrasi
Tidak ada untuk Codex. Tidak ada perubahan `sw.js`/`server.mjs`. T1/T2 perlu izin menyentuh `msa-events.js`/markup; T3 perlu keputusan siapa memeriksa tes visual.

## Serah terima
Berkas diubah: `msa-shell.css`, `msa-intake.css`, `visual-studio.css`, `tests/msa-portal-browser.mjs`, laporan ini. Perubahan lokal tugas lain tidak disentuh. Skrip dan log bantu di `.emulator-data/p10/` (diabaikan Git). Pekerjaan tersisa: T1–T3.

## Usulan commit
Summary: `fix(ui): P10 S2 target sentuh 48 px, summary tinta, tes portal tahan race`
Description: Target sentuh portal, formulir Visual Studio dan tautan intake dinaikkan ke 48 px; summary Administrasi platform dan Program (opsional) berwarna tinta; tes portal menunggu kunci gulir Modul dan menyimpan error pertama. Temuan T1–T3 dicatat.
