# P10 S2b — kunci gulir filter, galat isian Indonesia, tes visual (Sonnet)

Tanggal 19 November 2026. Branch `development`, baseline `fdea8c3` (S2 = `215bae0`). Tidak ada commit, push, atau delegasi.

## T1 — lembar filter ponsel mengunci gulir (`msa-events.js`)
Di bawah 900 px `#calendar-filter-details` menjadi lembar. Ditambah `filterLocked`, `filterSheet()`, `syncFilterLock()` (pola `sheetLocked` Modul, tanpa menyentuh `msa-session.js`): `body.style.overflow='hidden'` saat lembar terbuka, lepas saat ditutup (toggle, tombol Tutup/Terapkan, Escape) dan saat jendela dilebarkan (dipanggil juga di handler `change` media query karena `toggle` tidak terpicu bila `open` tetap). Escape menutup lembar dan fokus kembali ke `summary`; tombol Tutup/Terapkan sudah mengembalikan fokus.
Tes (`tests/msa-portal-browser.mjs`, `serviceScreens`, setelah `capture('phase3-<role>-calendar')`): 360 px buka → `overflow==='hidden'`; Escape → `''`, `open=false`, fokus di `summary`; buka lagi lalu lebarkan 1365 → `''`. Tangkapan: `.emulator-data/p10/s2b/p10-s2b-filter-sheet-360.png`.

## T2 — galat isian berbahasa Indonesia
`msa-events.html`: `<form id="event-form" hidden novalidate>`. `msa-events.js`: pendengar `invalid` lama (teks generik "Periksa isian ini…") diganti `markInvalid`/`fieldMessage`; ditambah `validateEventForm()` yang dipanggil di awal `onsubmit` (`if(!validateEventForm())return;`). Pesan per isian dari label: "<Label> wajib diisi." (juga terlalu pendek/panjang; selain itu "<Label>: periksa format dan batas yang diminta."), `aria-invalid="true"`, `aria-describedby` ke `<id>-error`, ringkasan di `#feedback` ("5 isian perlu dilengkapi: Nama pelayanan, Tanggal, …"), fokus ke isian galat pertama. Aturan `required`/`min`/`max` dan payload tidak berubah; validasi server tetap berlaku. Gelembung bawaan browser tidak muncul (`novalidate`).
Tes (lama → baru, `tests/msa-portal-browser.mjs` baris `#draft-name-error`):
- lama: teks `'Periksa isian ini. Lengkapi sesuai format dan batas yang diminta.'`
- baru: `'Nama pelayanan wajib diisi.'` + `form.noValidate===true`, `aria-describedby` memuat `draft-name-error`, fokus di `#draft-name`, `#feedback` memuat "Nama pelayanan".
Tangkapan 360 px: `.emulator-data/p10/s2b/t2-form-error-360.png` (tanpa overflow, `scrollWidth=360`; ringkasan: "5 isian perlu dilengkapi: Nama pelayanan, Tanggal, Waktu mulai, Tempat, Penanggung Jawab Pelayanan.").

## T3 — "element is not stable" di `msa-visual.test.mjs:111`
Akar: **waktu di tes, bukan UI**. `#crop-apply` hanya menutup dialog dan `changed()` menerapkan `object-position`/zoom ke gambar yang sama di iframe pratinjau (tidak ada `src` baru, `visual-studio.js:117`, `previewImage`). Sampel `getBoundingClientRect` gambar: segera setelah apply `x=-0,50 y=-1,72 w=392,3 h=497,9`, lalu stabil `0,0,390×495` dalam ±100–200 ms (penyesuaian skala/penggulungan dialog tertutup). `img.screenshot()` langsung setelah apply menabrak jendela itu dan `scrollIntoView` tidak pernah stabil. Percobaan awal menunggu `objectPosition`/`src` berubah salah (tidak berubah/habis waktu 30 dtk), lalu dibuang.
Perbaikan (`tests/emulator/msa-visual.test.mjs`, dua tempat, sebelum `left` dan `right` screenshot): `await page.waitForFunction(({s})=>new Promise(res=>{…requestAnimationFrame…}),{s:slot})` yang menunggu rect gambar iframe identik selama 5 frame berturut-turut. Timeout tidak dinaikkan, asersi tidak dihapus (`assert.notDeepEqual(left,right)` tetap). Sumber UI tidak diubah.

## Berkas diubah
`msa-events.js`, `msa-events.html` (atribut `novalidate`), `tests/msa-portal-browser.mjs`, `tests/emulator/msa-visual.test.mjs`, laporan ini. (`visual-studio.js` dan CSS tidak diubah.)

## Hasil tes (aktual)
- `npm.cmd run check`: lulus.
- `npm.cmd test`: 417/417.
- `node tests/stage3.mjs --visual`: **PASS** (tes Visual emulator 3/3; sebelumnya gagal di HEAD).
- `node tests/stage3.mjs --stage9b2`: PASS (22/22).
- `node --test tests/msa-portal-browser.mjs`: 1/1 lulus pada run ke-2; run ke-1 gagal pada `waitForSelector('#admin-devices[data-state=ready]')` (`verifyDestination`, baris 193), flake lama yang didiagnosis S5 (`2026-11-19-claude-sonnet-diagnosis-portal-browser.md`), bukan terkait perubahan ini; asersi T1/T2 lulus pada run ke-2.

## Kontrak yang berubah
Form `#event-form` kini `novalidate`; teks galat isian lama → baru (di atas). Id, name, data-*, ARIA yang ada, rute, payload API tidak berubah. Ditambah `aria-describedby`/`aria-invalid` yang sudah ada polanya.

## Kebutuhan integrasi
Tidak ada untuk Codex. Tidak ada perubahan `sw.js`/`server.mjs`. Form lain (mis. `msa-core` Tambah program, login) tetap memakai validasi bawaan; di luar S2b.

## Serah terima
Perubahan lokal tugas lain tidak disentuh. Skrip bantu `.emulator-data/p10/s2-audit.mjs`, `make-s2.cjs`. Pekerjaan tersisa: flake `#admin-devices` tetap terbuka (usulan S5: diagnostik saat gagal atau muat ulang otomatis).

## Usulan commit
Summary: `fix(ui): P10 S2b kunci gulir filter, galat isian Indonesia, tes visual stabil`
Description: Lembar filter ponsel mengunci gulir halaman dan fokus kembali saat ditutup; formulir pelayanan memakai novalidate dengan pesan Indonesia inline, aria-invalid dan ringkasan di #feedback; tes visual menunggu rect gambar pratinjau stabil sebelum screenshot.
