# 1G: uji penerimaan Fase 1 dan penerusan `providerCheck` (worker Claude)

Baseline `eb7477d` · 16 November 2026 · belum dijalankan (worker tanpa shell; hanya pembacaan kode).

## Perubahan
- `backend/msa-core.mjs`: ekspor `authProvider(auth)` (pemeriksaan penyedia Auth yang sama dengan `msa-access.mjs`); `member` meneruskan `providerCheck` ke `loadSnapshot` hanya di cabang `ABC_MSA_AUTHZ==='1'`.
- `backend/msa-events.mjs`: `access` meneruskan `providerCheck` di cabang flag yang sama.
- `tests/msa-authz-store.test.mjs`: `runtime()` kini menampilkan `auth` yang dapat diatur (`providerCalls`, `providerDisabled`); tes baru "1G: wired member/access forward the Auth-provider check".
- `tests/stage3.mjs`: opsi `--authz` (hanya `msa-authz-acceptance.test.mjs`, tanpa langkah Chrome).
- Baru: `tests/emulator/msa-authz-fixture.mjs`, `tests/emulator/msa-authz-acceptance.test.mjs` (S1, S3, S4/R3, S5, S8, migrasi dua kali + M3 mati).

## Kontrak yang berubah
Tidak ada kontrak HTTP/data. Ekspor baru `authProvider` di `msa-core.mjs`. Perilaku produksi tanpa flag tidak berubah; dengan flag + M3, penugasan terdelegasi kini dinilai terhadap status Auth pemberi (sebelumnya selalu gagal tertutup di jalur Stage 8/9).

## Kebutuhan integrasi
- Jalankan `node tests/stage3.mjs --authz`, unit authz, `npm.cmd test`, Stage 8/9 pada tiga kombinasi flag.
- Eksekusi penuh `tests/stage3.mjs` (tanpa opsi) kini ikut menjalankan berkas penerimaan ini karena globnya semua `*.test.mjs`; berkas mengatur flag sendiri lewat fixture.

## Temuan / risiko
1. **Bug laten `msa-events.mjs:52`** (`catalog`): `v.g.permissions` memakai dokumen `msaEventGrants` legacy. Akun dengan keanggotaan legacy + `events:read` dari model baru tetapi tanpa event grant legacy membuat `g` undefined → TypeError → login portal 503. Di luar lingkup (hanya penerusan `providerCheck`); tes menghindarinya (akun uji tanpa keanggotaan legacy). Perlu keputusan/perbaikan Codex.
2. Penugasan model baru (`msaAssignments`) tidak dievaluasi pada sumber daya event oleh rute HTTP mana pun; S3 diuji pada store emulator nyata + evaluator + jam yang dapat diatur, bukan HTTP. S8 tingkat fungsi; audit penolakan HTTP menunggu Role Editor (Fase 5).
3. Tes `providerCheck` membuktikan penerusan (pemanggilan `auth.getUser` untuk pemberi lewat `member`/`access`) dan hasil evaluator untuk pemberi aktif/nonaktif; efek penugasan pada resource event tidak terlihat lewat `member`/`access` (resource organisasi).

## Asumsi belum terverifikasi (tidak ada eksekusi)
- Login portal untuk akun `f.account()` dan `stage8.owner` (inspektor) berhasil; dispatch `/api/portal/dispatch/api/stage8|stage9a/...` untuk GET.
- `students:private:read` dan `programs:read` berstatus aktif di katalog; suspend → 401, reaktivasi lewat `/api/a1/accounts/:uid/change` seperti di tes Stage 9A.
- Rekonsiliasi migrasi kosong untuk fixture Stage 8/9.

## Serah terima
Baseline `eb7477d`; lingkup path: lihat Perubahan; tidak ada commit/push; perubahan lokal lain dipertahankan. Orkestrator menjalankan semua tes dan memperbaiki kegagalan asumsi di atas.

## Usulan commit
Summary: `test(authz): penerimaan Fase 1 emulator dan penerusan providerCheck (1G)`
Description: tes emulator S1/S3/S4/S5/S8/migrasi, opsi `--authz`, `providerCheck` diteruskan dari `msa-core`/`msa-events` di balik `ABC_MSA_AUTHZ`.
