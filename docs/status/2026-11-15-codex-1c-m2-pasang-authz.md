# 1C-M2 — Pasang evaluator ke Stage 8/9

Agen: Codex, worker `codex-1c-m2` · Branch: `agent/codex-1c-m2` · Baseline: `b7088ffe347748b5a2089386f12d42a9e9b446a1` · Tanggal: 2026-11-15

Status: IMPLEMENTED untuk pemasangan dan tes stub; PARTIAL untuk penerimaan M2 karena emulator belum berjalan. Produksi: NO-GO.

## Perubahan

- `backend/msa-authz-store.mjs`: `loadSnapshot(tx, options)` menggunakan transaksi pemanggil dan validator akun `subject` yang sudah ada. Membaca akun, organisasi, membership dan (khusus Stage 9) grant event, tanpa cache atau penulisan. Menghasilkan tuple lama `s/o/m/g` serta `input` evaluator dengan kategori dari akun tersimpan, revisi akun/identitas/sesi, organisasi otoritatif dan satu panggilan `now()` per snapshot.
- `backend/msa-core.mjs`: hanya menambah cabang di `member`; principal/provider/session tetap diperiksa sebelum loader dan `evaluate`. Saklar adapter membership aktif.
- `backend/msa-events.mjs`: hanya menambah cabang di `access`; membership organisasi tetap menjadi prasyarat. Saklar eventGrants aktif, calendar mengikuti `ABC_MSA_STAGE9B1`. Array aksi tetap OR. `events:pic` memeriksa eligibility dari adapter, bukan izin evaluator atau assignment yang memberi read/edit. Saklar membership keluaran dimatikan pada snapshot event agar tidak menjadi sumber izin tambahan.
- Kedua cabang hanya aktif pada `ABC_MSA_AUTHZ==='1'` dan namespace `test-*`. Seluruh kode lama tetap utuh untuk flag mati. Import loader/evaluator ditunda ke cabang aktif untuk menghindari siklus inisialisasi: evaluator memakai konstanta yang diekspor core/events.
- `tests/msa-authz-store.test.mjs`: enam tes dengan transaksi dalam memori dan data fiktif. Membandingkan fungsi asli `member/access` saat flag mati dan hidup, termasuk nilai return serta status/pesan penolakan. Mencakup owner/manager/viewer, owner bukan ownerUid, organisasi nonaktif, membership/grant stale/revoked, read/create/edit/publish/cancel/PIC, kalender hidup/mati, OR, identitas legacy, akun/sesi/provider, snapshot tanpa cache, satu jam, koleksi yang dibaca dan pemeriksaan ulang `mutate` sebelum tulis.
- `backend/msa-authz.mjs` tidak berubah. `tests/stage3.mjs` tidak perlu diubah: `demoEnvironment()` menyalin `process.env`, lalu env tersebut diwariskan ke proses tes.

## Kontrak yang berubah

Tidak ada perubahan signature authority, bentuk HTTP, pesan error, data tersimpan, ID, receipt, audit, UI atau absensi. `member` tetap mengembalikan `{s,o,m}`; `access` tetap `{...v,g}`. Penolakan tetap memakai `denied()` lokal yang sama. Kesetaraan terverifikasi pada fixture stub; kesetaraan HTTP/emulator belum terverifikasi.

Ekspor internal baru: `loadSnapshot(tx,{root,actor,organizationId,subject,now,eventGrants,calendar})` menghasilkan `{s,o,m,g,input}`. `subject` adalah fungsi internal validator akun, bukan payload browser; `actor.check()`/gate sesi wajib dilakukan konsumen seperti pada dua cabang ini. `now` berupa fungsi, default `Date.now`; saklar eventGrants/calendar default mati. Tidak membaca `msaRoleGrants`, `msaAssignments` atau `msaRestrictions`.

Resource M2 ini berupa organisasi karena kedua titik authority lama beroperasi pada organisasi. Validasi event/program, larangan perpindahan dan seluruh alur `mutate`/authorize ulang tetap pada fungsi lama yang tidak diubah. M2 ini tidak memasang API/restore/penugasan baru.

## Verifikasi aktual

| Perintah | Flag AUTHZ | Hasil aktual |
|---|---|---|
| `node --test tests/msa-authz.test.mjs tests/msa-authz-store.test.mjs` | tidak disetel | 34 lulus, 0 gagal/skip, exit 0; diulang setelah perluasan matriks grant dan tetap 34/34 |
| Perintah unit yang sama | `1` | 34 lulus, 0 gagal/skip, exit 0 |
| `npm.cmd run check` | tidak disetel | 262 berkas JS/MJS lulus sintaks/import, exit 0 |
| `npm.cmd test` | tidak disetel | 361 tes: 354 lulus, 7 gagal, 0 cancelled/skip, exit 1 |
| `npm.cmd run test:stage8` | mati | 0 tes dijalankan; 1 kegagalan prasyarat, exit 1 |
| `npm.cmd run test:stage9a` | mati | 0 tes dijalankan; 1 kegagalan prasyarat, exit 1 |
| `npm.cmd run test:stage9b1` | mati | 0 tes dijalankan; 1 kegagalan prasyarat, exit 1 |
| `npm.cmd run test:stage9b2` | mati | 0 tes dijalankan; 1 kegagalan prasyarat, exit 1 |
| `npm.cmd run test:stage8` | `1` | 0 tes dijalankan; 1 kegagalan prasyarat, exit 1 |
| `npm.cmd run test:stage9a` | `1` | 0 tes dijalankan; 1 kegagalan prasyarat, exit 1 |
| `npm.cmd run test:stage9b1` | `1` | 0 tes dijalankan; 1 kegagalan prasyarat, exit 1 |
| `npm.cmd run test:stage9b2` | `1` | 0 tes dijalankan; 1 kegagalan prasyarat, exit 1 |

Semua delapan run Stage berhenti dengan pesan: `Dependensi proyek belum lengkap. Minta operator menjalankan npm.cmd ci di folder proyek, lalu coba lagi.` Worktree tidak memiliki `node_modules`; tidak memasang dependensi atau mengambil dependensi dari workspace lain. Java ditemukan di PATH, tetapi runner berhenti sebelum validasi Java/cache/Chrome; kesiapan ketiganya untuk tes tidak diklaim.

Tujuh kegagalan suite lengkap berada pada:

- `tests/collab-guard.test.mjs`: `Shared hook admits both agents...`, `Shared hook rejects Git mutations...`, `Native registrations...`; mismatch keluaran/hasil guard di lingkungan worker.
- `tests/local-demo.test.mjs`: `An unknown occupied application port...`; assertion mengharapkan pesan port, tetapi prasyarat dependensi menghentikan launcher lebih awal.
- `tests/local-msa-setup.test.mjs`: `Actual Windows native password dialog...`; assertion native gagal, belum didiagnosis.
- `tests/stage3-launcher.test.mjs`: `Simple Stage 3 command reports FAIL...`; mengharapkan pesan JDK 21, menerima pesan dependensi belum lengkap.
- `tests/workspace-lock.test.mjs`: `Native hook command strings...`; akses direktori temp ditolak.

Seluruh tes authz lulus pada suite lengkap. Tidak mengubah tes atau konfigurasi di luar lingkup untuk meloloskan kegagalan tersebut; tidak mengklaim semuanya kegagalan baseline karena tidak menjalankan suite pada checkout baseline terpisah.

`git diff --check` lulus; diff tracked hanya penambahan cabang pada dua fungsi. Pemeriksaan whitespace berkas baru dan pembacaan ulang diff dilakukan sebelum serah terima. Pembacaan skill Codebase Memory ditolak filesystem; indeks coverage/search tersedia sebagai petunjuk best-effort dan dilengkapi pembacaan sumber aktual. `rg` tidak tersedia; pencarian memakai PowerShell.

## Kebutuhan integrasi

- Tidak memerlukan perubahan `server.mjs`, service worker, package.json atau dependensi baru. Modul baru hanya diimpor backend pada cabang aktif.
- Integrasikan hanya lima berkas tugas ini. `PROJECT_STATUS.md` tidak diubah; usulan status setelah review: pemasangan M2 di balik flag selesai, unit paritas lulus, penerimaan emulator masih terhalang dependensi.
- Integrator perlu menyiapkan dependensi sesuai lockfile (`npm.cmd ci`), memastikan cache emulator/Java/Chrome tersedia, lalu mengulang check, unit/full suite dan matriks berikut dari lingkungan terisolasi yang diizinkan:

```powershell
Remove-Item Env:ABC_MSA_AUTHZ -ErrorAction SilentlyContinue
npm.cmd run test:stage8
npm.cmd run test:stage9a
npm.cmd run test:stage9b1
npm.cmd run test:stage9b2
$env:ABC_MSA_AUTHZ='1'
npm.cmd run test:stage8
npm.cmd run test:stage9a
npm.cmd run test:stage9b1
npm.cmd run test:stage9b2
```

## Risiko dan sisa

- Kriteria ADR M2 semua tes emulator Stage 8/9 lulus pada kedua flag belum tercapai. Stub bukan bukti transaksi Firestore/browser nyata atau race paralel.
- `platform()`/`msaCorePlatformGrants` dan seluruh jalur A1/akun tetap memakai authority lama. Superadmin A1 tidak otomatis menjadi Superadmin model baru.
- M3 (koleksi baru dan migrasi), R3 pembatasan basi setelah perubahan revisi, step-up HTTP/konsumsi token, serta penjaga Superadmin bersama belum dipasang.
- Loader mewarisi keputusan `mapLegacy` M1 yang konservatif; tidak menambah hak PIC atau sumber model baru. Pola otorisasi ulang dalam transaksi tidak berubah; satu waktu diambil per pemanggilan loader sesuai brief.

## Serah terima

- Penulis selesai dalam scope worker; siap dibaca oleh orkestrator/peninjau yang ditunjuk pengguna. Tidak mendelegasikan, commit, merge, push, deploy atau mengubah konfigurasi agen.
- Scope hasil: `backend/msa-authz-store.mjs` (baru), `backend/msa-core.mjs`, `backend/msa-events.mjs`, `tests/msa-authz-store.test.mjs` (baru), laporan ini (baru). Berkas baru harus dibaca karena tidak muncul di `git diff` biasa.
- Perubahan lokal sejak awal yang dipertahankan: `.agents/bin/delegate.mjs`, `.agents/hooks.json`, `.agents/hooks/workspace-lock.mjs`, `.agents/skills/beads/SKILL.md`, `.agents/skills/beads/agents/openai.yaml`, `.agents/skills/no-ai-slop/SKILL.md`, `.agents/skills/no-ai-slop/eval.md`, `.codex/config.toml`.
- Branch dan baseline dipertahankan. Penerima membaca ulang tiga bagian kontrak/integrasi/serah terima, status, diff dan isi terbaru sebelum menulis. Sisa utama adalah validasi emulator serta diagnosis kegagalan lingkungan full suite.

## Usulan commit

Summary: `feat(authz): wire Stage 8 and 9 authority behind emulator flag`

Description:
- Load transactional legacy authorization snapshots without caching.
- Gate Stage 8 and 9 evaluation while preserving legacy return contracts.
- Test authority parity and document blocked emulator verification.
