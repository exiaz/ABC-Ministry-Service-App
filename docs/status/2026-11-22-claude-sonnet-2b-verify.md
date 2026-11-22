# Verifikasi 2B: katalog cerita dan field event (emulator + Chrome)

Agent: Claude (Sonnet 5.5, delegated write worker) · Branch: development · Base: development @ b0b72d4 · Date: 2026-11-22
Status: IMPLEMENTED (semua tes baru lulus; tidak ada bug produk ditemukan) · Production: NO-GO

## Summary
Menambah bukti pertama 2B di server nyata dan emulator Firestore: tes HTTP (`tests/emulator/msa-stories.test.mjs`, 2 test) dan tes Chrome 360 px terhadap admin server portal (`tests/emulator/msa-stories-ui.mjs`, 1 test), dijalankan lewat flag baru `--stories`. Kode produk tidak diubah.

## Changes
- `tests/emulator/msa-stories.test.mjs` (baru): test 1 katalog cerita; test 2 field event 2B pada transaksi nyata.
- `tests/emulator/msa-stories-ui.mjs` (baru): Chrome (cookie sesi portal) pada `authzFixture`.
- `tests/stage3.mjs`: flag `--stories` (daftar argumen, filter file `msa-stories.test.mjs`, label uji/PASS "2B cerita dan field event", pengecualian dari `full`). Flag ini juga menjalankan Chrome `msa-stories-ui.mjs` (tidak dikecualikan dari blok Chrome seperti `--partners`).
- Tidak ada data di `.emulator-data/2b` (tidak perlu; emulator terisolasi dibuat harness).

## Cakupan
Test 1 (stories HTTP): create oleh org-manager dan staff; replay `requestId` mengembalikan id sama dan tidak membuat dokumen kedua; payload berbeda dengan `requestId` sama 409; list (aktif + arsip, urut judul, filter `status`); update; `expectedRevision` basi 409 (dua kali); arsip dan pulihkan; audit tersimpan; DELETE 405; viewer, relawan (kategori volunteer + peran org-viewer; ini hanya membuktikan penolakan berbasis peran, bukan gerbang kategori), organisasi lain, dan lintas-organisasi 403; field tak dikenal 400; modul `/msa-stories.html` ada di profil portal org-manager dan tidak ada untuk viewer; dispatch portal 200; flag M3 off dan AUTHZ off keduanya 503.

Test 2 (event 2B, Firestore nyata): simpan editor dengan mitra + kontak + 2 cerita aktif + angka; hitungan kosong tetap `null`, `0` tetap `0`; `partnerSnapshot` terisi; detail tidak memuat nomor/e-mail/nama kontak; mitra diarsipkan 409, mitra/kontak tidak dikenal 400, cerita arsip untuk pilihan baru 400 tetapi tetap tersimpan pada event lama; `teamSize`/`partnerSnapshot` dari klien 400; `teamSize` `null` tanpa penugasan lalu `1` setelah satu penugasan event (hanya hitungan, tanpa uid); pembaca tanpa `events:edit` tidak melihat satu pun dari 16 key 2B di list, detail, dan riwayat; setelah event dipublikasi, agenda kalender dan detail kalender (9B.1) tidak memuat key 2B.

Test 3 (Chrome 360 px): buka `/msa-stories.html` dari menu Modul; tambah dan arsipkan cerita (state diperiksa di Firestore); form event: pilih mitra, kontak, chip cerita, simpan, lalu detail "Informasi tambahan" (mitra, cerita, "Belum ada tim ditugaskan", tanpa kontak mentah di DOM); cerita arsip tidak ditawarkan; mitra/kontak/cerita 403 (route intercept) form tetap terbuka dan tersimpan, dan nilai tersimpan tidak terhapus (`partnerId`, `partnerContactId`, `partnerSnapshot`, `storyIds`, `targetChildren` tetap seperti semula, dibaca dari Firestore); viewer tanpa `stories:read` melihat status ditolak dan tidak punya tautan; tanpa overflow horizontal dan tanpa page error di setiap langkah.

## Kontrak yang berubah
- `tests/stage3.mjs`: argumen baru `--stories`. Tidak ada `id`/`name`/`data-*`/endpoint produk yang berubah. Old → new assertion: none.

## Kebutuhan integrasi
- `sw.js` cache version: no. Modul baru di `server.mjs`: no.
- Baris `PROJECT_STATUS.md`: "2B terverifikasi di emulator dan Chrome: `node tests/stage3.mjs --stories` (flag `ABC_MSA_AUTHZ=1 ABC_MSA_AUTHZ_M3=1`)."
- `--stories` memerlukan kedua flag env (tes tidak menyetelnya sendiri untuk harness; fixture menyetel AUTHZ/M3 di dalam test).

## Actual verification
- `ABC_MSA_AUTHZ=1 ABC_MSA_AUTHZ_M3=1 node tests/stage3.mjs --stories`: sintaks lulus; unit 428/428; API emulator 2/2 pass; Chrome 1/1 pass (dijalankan ulang 2026-11-22 setelah menambah asersi data tidak hilang pada simpan saat katalog 403); baris akhir `PASS · 2B cerita dan field event`.
- `ABC_MSA_AUTHZ=1 ABC_MSA_AUTHZ_M3=1 node tests/stage3.mjs --stage9a`: bagian API 8/8 pass, bagian Chrome 1/1 pass, mencapai baris `PASS · Stage 9A. ...` (exit 0).
- `npm.cmd run check`: lulus (286 file). `npm.cmd test`: 428/428 pass, 0 fail, 0 skipped.
- Perbaikan selama menulis tes (semua di tes, bukan produk): peran penerbit/penyunting kustom untuk publish dan edit event (org-manager tidak membawa `events:*`), publish lewat akun yang punya `events:publish`, dan akun relawan terpisah.
- Tidak dijalankan: `--partners`, `--program-pic`, `--assignments` (tidak ada perubahan di jalurnya), browser selain Chrome, perangkat fisik.

## Risks and open questions
- Transaksi `save` event: seluruh baca mendahului tulis dan tidak ada query komposit baru (hanya `where ==`); terbukti jalan pada Firestore emulator. Emulator tidak memberlakukan composite index, jadi "tidak butuh indeks" belum dibuktikan pada Firestore produksi; secara statis query `msaStories`/`msaAssignments` hanya filter kesetaraan satu field.
- Observasi (bukan bug yang dipastikan): `stories:read/write` tidak punya gerbang kategori akun. Relawan yang diberi peran `staff`/`org-manager` oleh Admin tetap dapat menulis cerita. Relawan tanpa peran itu ditolak 403 (diuji). Sesuai desain B2, tetapi perlu keputusan produk bila relawan tidak boleh memegang izin ini.
- `org-manager` tidak membawa izin `events:*`, jadi pengelola murni tidak punya modul Pelayanan di portal; itu perilaku katalog peran yang sudah ada.
- Koleksi `msaStories*` belum ada di `firestore.rules` (akses hanya Admin SDK), sama seperti catatan B2.

## Serah terima
- Task author: Claude worker verifikasi 2B; turn selesai, diserahkan ke orchestrator. Tidak ada stage/commit/push/stash.
- File saya: `tests/emulator/msa-stories.test.mjs`, `tests/emulator/msa-stories-ui.mjs`, `tests/stage3.mjs`, laporan ini. Perubahan task lain dibiarkan: `.agents/`, `.claude/settings.json`, `docs/status/2026-11-21-claude-haiku-scan-fase1-sisa.md`, `tests/msa-events.test.mjs`.

**Summary:** test(2b): emulator and Chrome verification for stories catalogue and event 2B fields
**Description:** Adds HTTP tests against the Firestore emulator for the story catalogue and the 2B event fields (real transaction, projections, teamSize, calendar exclusion), a 360 px Chrome test on the portal admin server, and a `--stories` flag in `tests/stage3.mjs`. No product code changed.
