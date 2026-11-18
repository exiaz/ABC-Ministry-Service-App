# 2E: akses event oleh PIC program lewat HTTP

Agen: Claude (worker Sonnet 5.5) · Branch: development · Basis: development @ 02edddf (brief menyebut 309262a) · Tanggal: 2026-11-18
Status: IMPLEMENTED (tes terarah dan regresi emulator lulus) · Produksi: NO-GO

## Ringkasan
Akun yang haknya hanya penugasan `program-pic` kini dapat membaca, membuat dan mengubah pelayanan di programnya lewat rute event Stage 9A (dan membaca detail/ekspor lewat Stage 9B.1). Jalur organisasi lama tidak berubah; jalur baru hanya aktif bila `ABC_MSA_AUTHZ=1`, `ABC_MSA_AUTHZ_M3=1` dan namespace `test-*`, dan hanya dicoba setelah jalur organisasi menolak.

## Perubahan
- `backend/msa-events.mjs`: `access(tx,actor,org,action,ctx)` menerima konteks opsional `{eventId}`, `{programId}` atau `{eventId,programId,create}`. Setelah jalur lama menolak (403), `programAccess` memuat snapshot, membentuk sumber daya bertipe `event` (`programId` dari dokumen `msaServiceEvents`, bukan dari klien; event baru memakai id cadangan `_pending`, bukan id event yang valid) dan memutuskan lewat `evaluate`. Hanya alasan `Penugasan:` dengan tipe `program-pic` yang meloloskan; penugasan lain (event-pic dll.) dan sumber event-level tidak melebar. Tanpa `organization:read`. Pemeriksaan akun aktif/terverifikasi, `actor.check()` dan organisasi aktif tetap lewat `loadSnapshot`/`evaluate`.
  - `save`: konteks dipakai di semua pemeriksaan; bila `programId` berubah, aksi yang sama diperiksa juga pada program tujuan (keduanya harus lolos).
  - `detail`, `list` (hasil disaring per event dengan evaluasi pada baris itu; PIC program tanpa program terpegang tetap 403), `options` (hanya program terpegang), `catalog` (menambah organisasi yang dikenal lewat penugasan `program-pic`, izin yang ditampilkan hasil evaluasi).
- `backend/msa-calendar.mjs`: `detail` dan `exportEvent` meneruskan `{eventId}`. `transition` (publish/batal), agenda dan katalog kalender tidak diubah.
- `backend/msa-access.mjs`: modul `/msa-events.html` muncul di profil bila ada penugasan `program-pic` aktif yang meloloskan `events:read` pada programnya (hanya dengan `ABC_MSA_AUTHZ_M3=1`); organisasi itu juga tidak lagi disembunyikan dari profil.
- `tests/msa-authz-store.test.mjs`: 4 tes baru (matriks akses, kedaluwarsa/cabut/revisi/organisasi lain/program nonaktif/event-pic/M3 mati, list-options-catalog-detail, profil).
- `tests/emulator/msa-program-pic.test.mjs` (baru): 4 tes HTTP nyata; `tests/stage3.mjs`: opsi `--program-pic`.
- Tidak disentuh: `backend/msa-authz.mjs`, `msa-core.mjs`, `msa-scheduling.mjs`, `msa-authz-store.mjs`, UI, rute, `firestore.rules`.

## Kontrak yang berubah
- `events.authority.access` mendapat argumen kelima opsional (`ctx`); pemanggil lama tidak berubah. Request/response HTTP yang sama; yang berubah hanya keputusan izin untuk akun PIC program (403 -> 200 pada program sendiri) dan isi `GET /api/stage9a/organizations` (organisasi dari penugasan program ikut tercantum) serta profil portal.
- Tidak ada perubahan teks, id, atau rute.

## Kebutuhan integrasi
- `sw.js`: tidak. Modul baru di `server.mjs`: tidak. `package.json`: tidak.
- Baris `PROJECT_STATUS.md` yang disarankan: "2E: PIC program membaca/membuat/mengubah pelayanan di programnya lewat HTTP (flag AUTHZ+M3, uji); publish, batal, penugasan, jadwal berulang dan kalender agenda belum."

## Verifikasi aktual
- `node --check` lulus untuk `msa-events.mjs`, `msa-calendar.mjs`, `msa-access.mjs`, `tests/msa-authz-store.test.mjs`, `tests/emulator/msa-program-pic.test.mjs`, `tests/stage3.mjs`.
- `node --test tests/msa-authz-store.test.mjs`: 22/22 lulus (4 tes 2E baru).
- `node tests/stage3.mjs --program-pic`: sintaks/import, unit Stage 1–6 (414/414) dan emulator 4/4 lulus.
- Regresi `stage3.mjs --stage9a`, `--stage9b1`, `--authz`, `--assignments`, `--partners`: semua PASS (flag sesuai runner/fixture, termasuk AUTHZ+M3 pada `--authz`/`--assignments`).
- Belum dijalankan: `npm.cmd test` penuh (termasuk Chrome), regresi dengan `ABC_MSA_AUTHZ` mati secara terpisah (tercakup tes unit "flag off" dan M3 mati di emulator).

## Risiko dan pertanyaan terbuka
- Asumsi belum terverifikasi: bentuk dokumen penugasan di tes emulator (ditulis langsung, `authority:'superadmin'`) meniru tes 1G; jalur penugasan delegasi (pemberi aktif) hanya dicakup evaluator dan tes 2D yang sudah ada.
- Belum didukung (di luar brief): dashboard dan agenda kalender, jadwal berulang (`msa-scheduling`) untuk PIC program; mereka tetap ditolak karena enumerasi organisasinya berbasis keanggotaan. Bila diperlukan, paket terpisah.
- `options` untuk PIC program tetap menampilkan daftar anggota PIC yang layak (label "Anggota xxxxxxxx", id opak) karena dibutuhkan formulir; bila dianggap terlalu longgar, saring terpisah.
- Daftar event: saringan memakai satu snapshot dan evaluasi per baris (maks 200 baris, batas pilot yang ada).
- Hanya penugasan `program-pic` yang melebar lewat jalur ini; `event-pic`/`event-team` lewat HTTP tidak diubah.

## Serah terima
- Penulis: worker 2E, giliran diserahkan ke orkestrator untuk menjalankan tes dan integrasi.
- Baseline: 02edddf; path tugas: berkas di bagian Perubahan + laporan ini.
- Perubahan lokal milik tugas lain yang dipertahankan: `.agents/hooks/*`, `AGENTS.md`, `backend/msa-sheet-templates.mjs`, `msa-shell.css`, `xlsx.js`, dan berkas tes terkait (tidak disentuh).
- Pekerjaan tersisa: integrasi/commit atas persetujuan pengguna; `npm.cmd test` penuh bila diinginkan.

## Untuk peninjau
- Fokus: tidak ada pelebaran akses di `access`/`programAccess` (hanya `program-pic`, tanpa `publish`/`cancel`/`assignments:manage`), pemeriksaan program tujuan pada pindah program, dan kegagalan tertutup saat flag mati.
- Diff: `git diff 02edddf -- backend/msa-events.mjs backend/msa-calendar.mjs backend/msa-access.mjs tests/msa-authz-store.test.mjs tests/stage3.mjs`; berkas baru `tests/emulator/msa-program-pic.test.mjs`.

## Usulan commit
Summary: feat(events): akses event oleh PIC program lewat HTTP (2E)
Description: access event menerima konteks sumber daya; penugasan program-pic membaca/membuat/mengubah pelayanan di programnya saja (tanpa publish, batal, penugasan); pindah program memeriksa program tujuan; daftar, opsi, katalog, detail, profil, tes unit dan emulator --program-pic.
