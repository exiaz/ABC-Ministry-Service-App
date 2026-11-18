# 2E: akses event oleh PIC program lewat HTTP — brief untuk worker Sonnet 5.5

Dari: Claude (orkestrator) · Untuk: worker Sonnet 5.5 (write, worktree, **tanpa shell**) · Baseline: `309262a` · Tanggal: 18 November 2026
Penugasan lintas area eksplisit dari pengguna: worker Sonnet mengerjakan backend izin untuk paket ini.
Acuan mengikat: `AGENTS.md`; `docs/msa-plan/SPEC-fase2.md` §6c; ADR-001 §12 (§12.2, §12.3, §12.4); `docs/status/2026-11-17-claude-2d-integrasi.md` bagian "Belum"; `docs/status/2026-11-17-codex-2d-mentor-pic-program.md`.

## Masalah
Evaluator (`backend/msa-authz.mjs`) sudah benar untuk paket `program-pic`: `programs:read` + `events:read|create|edit` pada event di program itu (fungsi `assignmentResource`, uji unit lulus). Tetapi rute event Stage 9 memanggil `access(tx,actor,org,action)` di `backend/msa-events.mjs` (dipakai juga oleh `msa-calendar.mjs` dan `msa-scheduling.mjs`) dengan resource **organisasi**, dan lebih dulu memanggil `member(tx,actor,org,'organization:read')` (`backend/msa-core.mjs`). Akibatnya akun yang haknya hanya penugasan `program-pic` ditolak (tidak punya `organization:read`, dan resource yang dievaluasi bukan event/program). Tujuan: PIC program dapat membaca, membuat dan mengubah pelayanan di programnya lewat HTTP, dan hanya itu.

## Tujuan (hanya di cabang `ABC_MSA_AUTHZ==='1'` + `ABC_MSA_AUTHZ_M3==='1'` + namespace `test-*`; flag mati = kode jalur lama tidak berubah)
1. `access` menerima konteks sumber daya opsional: `{eventId}` (event ada → baca `programId` otoritatif dari `msaServiceEvents`, §12.4, bukan dari klien) atau `{programId}` (membuat event baru di program tertentu). Bila konteks ada, evaluasi `evaluate(...)` dengan resource bertipe `event` (membawa `programId`, `organizationId`, rantai organisasi) sehingga `assignmentResource` mencocokkan `program-pic`. Tanpa konteks perilaku tetap seperti sekarang.
2. Jangan mensyaratkan `organization:read` untuk akun yang lolos lewat penugasan program; tetap wajib akun aktif terverifikasi dan organisasi aktif (pemeriksaan `principal`/`subject`, bukan hak membaca organisasi). Jalur akun bermodul lama tidak boleh melebar: akun tanpa grant/penugasan tetap ditolak.
3. Terapkan konteks di rute yang menyentuh satu event: baca detail (`events:read`), buat (`events:create` dengan `programId` dari value), ubah (`events:edit`, `programId` lama dari dokumen **dan** `programId` baru bila dipindah: keduanya harus lolos), daftar event (hanya event di program yang boleh dibaca: filter hasil menurut evaluasi per event; tanpa itu daftar organisasi tetap ditolak untuk PIC program), katalog/profil organisasi untuk PIC program (nama program saja, tanpa program lain).
4. **Tidak boleh:** publish, batal (`events:publish`, `events:cancel`) dan penugasan (`assignments:manage`) oleh PIC program; membaca/mengubah event program lain; membuat event tanpa program atau di program lain; mengubah `programId` event ke program yang tidak dipegang.
5. `msa-access.mjs` (inspektor/profil) harus menampilkan modul `/msa-events.html` untuk PIC program hanya bila ia punya penugasan aktif di organisasi itu (cek sudah ada pola `managesAssignments` per program; tiru).

## Berkas yang boleh ditulis
`backend/msa-events.mjs`, `backend/msa-calendar.mjs`, `backend/msa-scheduling.mjs` (hanya penerusan konteks), `backend/msa-core.mjs` (hanya bila `member` perlu varian tanpa `organization:read` di cabang flag), `backend/msa-authz-store.mjs`, `backend/msa-access.mjs`, `tests/msa-authz-store.test.mjs`, `tests/emulator/msa-program-pic.test.mjs` (baru) + opsi runner `--program-pic` di `tests/stage3.mjs` (pola `--assignments`), `docs/status/2026-11-18-claude-2e-worker.md` (laporan).
Dilarang: `backend/msa-authz.mjs` (keputusan evaluator tidak diubah), UI, `admin-server.mjs`, `server.mjs`, `firestore.rules`, `package.json`, `.agents/`, `AGENTS.md`, `msa-shell.css`, berkas sesi lain yang sedang berubah.

## Tes wajib (emulator, HTTP nyata, data fiktif)
Penugasan `program-pic` di program A: baca/buat/ubah event program A diizinkan; event program B dan event tanpa program ditolak; buat di program B ditolak; pindah event A→B ditolak; publish dan batal ditolak; menugaskan orang ditolak; penugasan kedaluwarsa (`validUntil`) atau dicabut ditolak pada permintaan berikutnya; akun tanpa penugasan ditolak; flag mati tidak berubah. Regresi: Stage 8/9 dan `--assignments`, `--partners`, `--authz` tetap lulus dengan flag mati dan `ABC_MSA_AUTHZ=1 ABC_MSA_AUTHZ_M3=1`.

## Verifikasi dan aturan
Anda tidak punya shell; periksa sintaks dengan membaca dan **baca kode nyata sebelum menyunting** (jangan menebak nama fungsi). Orkestrator menjalankan seluruh tes. Laporan: Kontrak yang berubah, Kebutuhan integrasi, Serah terima, dan asumsi yang belum terverifikasi. Tanpa dependensi baru, tidak commit/push.
