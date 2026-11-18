# 1C-M2 — Pasang `msa-authz` ke pemeriksaan Stage 8/9 (brief untuk Codex)

Dari: Claude (orkestrator) · Untuk: Codex (write, bridge proyek) · Baseline: `b7088ff` · Tanggal: 15 November 2026
Acuan mengikat: ADR-001 §7 baris M2 dan **§12** (mengalahkan bagian lain). Kontrak snapshot: `docs/status/2026-11-15-codex-1c-msa-authz.md` bagian "Bentuk snapshot untuk M2" dan "Jawaban atas tinjauan".

## Tujuan
Di balik `ABC_MSA_AUTHZ=1`, keputusan izin Stage 8 (`member` di `backend/msa-core.mjs`) dan Stage 9 (`access` di `backend/msa-events.mjs`, dipakai juga oleh `msa-calendar.mjs` dan `msa-scheduling.mjs` lewat `authority`) diambil oleh `evaluate()` atas sumber hasil `mapLegacy()`. Flag mati = perilaku dan kode jalur lama tidak berubah sama sekali.

Kriteria ADR M2: semua tes emulator Stage 8/9 lulus **dengan flag mati dan flag hidup**, tanpa perubahan kontrak HTTP (status, body, pesan galat).

## Berkas yang boleh ditulis
- `backend/msa-authz-store.mjs` (baru): pemuat snapshot transaksional.
- `backend/msa-core.mjs`, `backend/msa-events.mjs`: hanya titik cabang flag di `member` dan `access`; jangan ubah fungsi lain.
- `backend/msa-authz.mjs`: hanya bila perlu ekspor kecil; tidak mengubah keputusan yang sudah diuji.
- `tests/msa-authz-store.test.mjs` (baru, stub transaksi dalam memori, data fiktif).
- `tests/stage3.mjs`: **hanya** bila env `ABC_MSA_AUTHZ` tidak diteruskan ke proses tes; perubahan minimal untuk meneruskannya.
- `docs/status/2026-11-15-codex-1c-m2-pasang-authz.md` (baru, laporan).

Jangan sentuh `server.mjs`, `admin-server.mjs`, `msa-portal-session.mjs`, `msa-accounts.mjs`, `firestore.rules`, UI, `package.json`.

## Isi
1. **Pemuat (`msa-authz-store.mjs`)**: `loadSnapshot(tx, {actor, organizationId, ...})` membaca dalam transaksi pemanggil dokumen yang **sama** dengan yang kini dibaca `subject`/`member`/`access` (akun, organisasi, keanggotaan, grant event), menyusun `actor` (revisi, kategori bila tersedia), `resource` organisasi dengan leluhur otoritatif, lalu `mapLegacy` dengan saklar `memberships` (Stage 8) dan `eventGrants` (+`calendar` bila `ABC_MSA_STAGE9B1=1`). Satu `now` per pemanggilan, dari `now()` modul. Tanpa cache.
2. **Cabang flag**: bila `ABC_MSA_AUTHZ==='1'` dan namespace `test-*`, `member`/`access` memanggil pemuat + `evaluate(permission)`; tolak → `denied()` yang sama persis seperti sekarang (status dan pesan tetap). Nilai kembalian (`{s,o,m}` / `{...v,g}`) tetap berbentuk sama agar pemanggil tidak berubah. Aksi array di `access` = boleh bila salah satu izin lolos (seperti sekarang).
3. **Tidak memperluas hak (§12.1)**: tidak membaca `msaRoleGrants`/`msaAssignments`/`msaRestrictions` pada M2 (itu M3). `platform()` (`msaCorePlatformGrants`) dan jalur A1/akun tidak diubah; catat sebagai sisa.
4. **Pemeriksaan ulang sebelum tulis** tetap lewat pola `mutate` yang ada (authorize dipanggil dua kali dalam transaksi yang sama); jangan ubah pola itu.

## Tes
- `tests/msa-authz-store.test.mjs`: untuk fixture Stage 8 (owner/manager/viewer, membership stale, owner bukan `ownerUid`, organisasi nonaktif) dan Stage 9 (grant read/edit/publish/pic, `membershipRevision` basi, kalender hidup/mati), keputusan jalur lama = keputusan jalur baru. Panggil fungsi lama yang sebenarnya, bukan salinan aturannya.
- Jalankan: `node --test tests/msa-authz.test.mjs tests/msa-authz-store.test.mjs`, `npm.cmd run check`, `npm.cmd test`, lalu `npm.cmd run test:stage8`, `test:stage9a`, `test:stage9b1`, `test:stage9b2` **dua kali**: tanpa flag dan dengan `ABC_MSA_AUTHZ=1`. Bila emulator/Java/Chrome tidak tersedia di worktree, laporkan apa adanya dan sebut perintah yang harus dijalankan integrator.

## Aturan
- Ikuti `AGENTS.md`. Tanpa dependensi baru, tanpa refaktor di luar dua titik cabang. Pesan galat tetap seperti sekarang. Hanya data fiktif. Tidak commit/push.
- Laporan wajib memuat Kontrak yang berubah, Kebutuhan integrasi, Serah terima, hasil tes aktual (angka lulus/gagal per perintah, per flag) dan sisa: `platform()`, A1, M3 (koleksi baru, R3 pembatasan basi), step-up dan penjaga Superadmin belum dipasang.
