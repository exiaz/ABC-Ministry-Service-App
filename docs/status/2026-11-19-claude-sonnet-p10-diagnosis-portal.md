# P10 — diagnosis `msa-portal-browser` gagal ±130 dtk (baca-saja, Sonnet)

Tanggal 19 November 2026. Branch `development`. Hanya berkas ini dan `.emulator-data/p10/` yang ditulis; tidak ada kode repositori diubah.

## Akar masalah
Bukan Firestore, port, atau emulator. `Error: The client has already been terminated` hanyalah **kesalahan susulan**: tes gagal lebih dulu, blok `finally` (`tests/msa-portal-browser.mjs:273`) menghentikan pilot ("Menghentikan pilot…" tercetak sebelum ✖), lalu permintaan yang masih berjalan menabrak klien Firestore yang sudah ditutup dan menimpa kesalahan asli.

Kesalahan asli (salinan diagnostik dengan `catch` yang mencetak error pertama, `.emulator-data/p10/portal-diag.log` baris 9–13):
`AssertionError: '' !== 'hidden'` pada baris 164 tes: `assert.equal(await page.evaluate(()=>document.body.style.overflow),'hidden')` tepat setelah mengklik `#modul > summary` di 390 px.

Penyebab: **race di tes**. Kunci gulir dipasang di pendengar `toggle` (`msa-session.js:267`), dan peristiwa `toggle` pada `<details>` dikirim asinkron setelah klik. Asersi membaca `body.style.overflow` segera setelah klik, sebelum `toggle` terpicu.
Bukti: pada run ketiga (`portal-diag2.log`) saya menambah `snap()` sebelum asersi. Snapshot pertama (langsung): `{"ov":"","open":true,...}`; setelah 700 ms: `{"ov":"hidden","open":true,...}`; seluruh tes **LULUS** (`ℹ pass 1`, EXIT 0). `open:true` sejak awal dan `mq:false` (lebar 390) menunjukkan logika `sheet()` benar; hanya waktunya.
Asersi itu ditambah di `80e60bd` (P7a). Run penuh 2026-11-19 sebelumnya (diagnosis S5) lulus karena waktunya kebetulan menguntungkan; run ini gagal konsisten tiga kali (dua dengan S1, satu di baseline HEAD) pada mesin ini.

## Klasifikasi
Tes (timing), bukan infra, backend, atau UI produksi. Perilaku UI benar: kunci gulir terpasang dalam <700 ms.
Tidak ada bentrok port: log pilot menunjukkan port 4277 siap normal; tidak ada emulator lain pada run diagnostik.

## Perbaikan minimal (belum diterapkan)
Di `tests/msa-portal-browser.mjs` baris 164 ganti dengan penantian, tanpa melemahkan asersi:
`await page.waitForFunction(()=>document.body.style.overflow==='hidden');` lalu pertahankan `assert.equal(...,'hidden')` bila diinginkan. Cek serupa ada untuk kasus pelebaran (jendela dilebarkan → `''`); periksa baris sesudahnya memakai pola yang sama bila perlu.
Usulan tambahan (opsional): di `finally` simpan kesalahan pertama agar `await running` tidak menimpanya, supaya kegagalan berikutnya tidak tersamar `client has already been terminated`.

## Pemilik
Claude UI (berkas tes tampilan). Tidak ada kebutuhan Codex.

## Tes dan berkas
- `node --test tests/msa-portal-browser.mjs`: GAGAL 3× (dengan S1 ×2, baseline ×1), error di atas.
- `.emulator-data/p10/portal-diag.mjs` (salinan, di luar `tests/`): run 1 gagal dengan error pertama di baris 164; run 2 (dengan snapshot) LULUS.
- Log: `.emulator-data/p10/portal-browser.log`, `portal-browser2.log`, `portal-baseline.log`, `portal-diag.log`, `portal-diag2.log`; pembuat salinan `make-diag.cjs`.

## Kontrak yang berubah / Kebutuhan integrasi
Tidak ada. Perbaikan tes baris 164 memerlukan tugas terpisah yang disetujui (berkas di luar grant saya).

## Serah terima
Baseline `2cb88c0`; S1 belum tampak di `git log` saat dicek. Langkah 2 (S2) tidak dimulai sesuai arahan orkestrator.

## Usulan commit
Summary: `docs(status): diagnosis kegagalan msa-portal-browser (race toggle Modul)`
Description: Error Firestore terminated hanya akibat susulan; akar masalahnya asersi kunci gulir baris 164 yang membaca sebelum peristiwa toggle terpicu. Perbaikan usulan: waitForFunction.
