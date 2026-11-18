# 1G: uji penerimaan Fase 1 (emulator) dan penerusan `providerCheck` — brief worker

Dari: Claude (orkestrator) · Untuk: worker Sonnet 5.5 (write, worktree, **tanpa shell**) · Baseline: `eb7477d` · Tanggal: 16 November 2026
Acuan mengikat: `AGENTS.md`; ADR-001 §8 (skenario penerimaan), §12 (mengalahkan bagian lain); laporan `docs/status/2026-11-16-claude-1f-integrasi.md` dan `docs/status/2026-11-16-claude-1f-m3-worker.md` (bagian risiko: `providerCheck`).

## Tujuan
1. **Tes emulator penerimaan Fase 1** di `tests/emulator/msa-authz-acceptance.test.mjs` (baru), memakai fixture Stage 8/9 yang ada (`tests/emulator/msa-stage8-fixture.mjs` dan pola `msa-stage9*.test.mjs`) dengan `ABC_MSA_AUTHZ=1` dan `ABC_MSA_AUTHZ_M3=1`, namespace `test-*`, data fiktif. Data izin ditulis lewat skrip migrasi tepercaya `backend/msa-authz-migrate.mjs` dan, bila perlu, langsung ke koleksi baru dengan bentuk dokumen ADR §6 (seperti tes memori `tests/msa-authz-store.test.mjs`). Setiap skenario diuji lewat **HTTP nyata** (rute Stage 8/9 dan inspektor), bukan hanya fungsi murni:
   - **Skenario 1 (§12.8):** Superadmin memberi peran custom berizin aktif `events:read` pada organisasi A; akun itu dapat membaca event organisasi A, modulnya muncul di profil sesi portal, dan inspektor menampilkan `allowed` dengan alasan pemberian. Kategori `volunteer` dengan peran custom berisi `students:private:read` tetap ditolak.
   - **Skenario 3:** penugasan `event-pic` pada event X dengan `validUntil`: event X boleh sesuai paket, event Y di organisasi yang sama ditolak; setelah `validUntil` (gunakan jam yang dapat diatur seperti tes yang ada) X juga ditolak.
   - **Skenario 4:** grant dicabut (`status:'revoked'`) atau akun di-suspend → permintaan berikutnya ditolak tanpa menunggu sesi berakhir; reaktivasi tidak menghidupkan grant lama; pembatasan tetap berlaku setelah reaktivasi (R3).
   - **Skenario 5:** grant di organisasi A tidak memberi apa pun di organisasi B (Stage 8 dan Stage 9), termasuk lewat header `X-MSA-Organization`.
   - **Skenario 8:** supervisor yang mencoba pemberian `system:*` atau cakupan platform ditolak oleh `checkGrantChange`; karena API mutasi peran belum ada (Fase 5), uji di tingkat fungsi dan catat bahwa audit penolakan HTTP menunggu Role Editor.
   - Tambahan: migrasi dijalankan dua kali tidak menggandakan; rekonsiliasi kosong; `ABC_MSA_AUTHZ_M3` mati = keputusan sama dengan legacy untuk fixture yang sama.
2. **Opsi runner** `--authz` di `tests/stage3.mjs`: hanya menambah pilihan yang menjalankan `msa-authz-acceptance.test.mjs` (pola sama dengan `--stage8`); jangan ubah perilaku pilihan lain.
3. **Penerusan `providerCheck`** dari `msa-core.mjs` (`member`) dan `msa-events.mjs` (`access`) ke `loadSnapshot`, memakai pemeriksaan penyedia Auth yang sudah dipakai `msa-access.mjs`, hanya di jalur `ABC_MSA_AUTHZ==='1'`. Tambahkan satu tes yang membuktikan penugasan terdelegasi dari pemberi aktif kini berlaku dan dari pemberi nonaktif di penyedia ditolak.

## Berkas yang boleh ditulis
`tests/emulator/msa-authz-acceptance.test.mjs` (baru), `tests/emulator/msa-authz-fixture.mjs` (baru, bila perlu), `tests/stage3.mjs` (hanya opsi `--authz`), `backend/msa-core.mjs` dan `backend/msa-events.mjs` (hanya penerusan `providerCheck` di cabang flag), `tests/msa-authz-store.test.mjs` (tes `providerCheck`), `docs/status/2026-11-16-claude-1g-worker.md` (laporan).
Dilarang: UI, `server.mjs`, `admin-server.mjs`, `msa-portal-session.mjs`, `msa-auth.mjs`, `msa-authz.mjs` (keputusan evaluator tidak diubah), `firestore.rules` (sudah tolak-semua di `match /{document=**}`), `package.json`, `.agents/`, `AGENTS.md`.

## Verifikasi
Anda tidak punya shell; periksa sintaks dengan membaca, dan baca fixture/rute nyata sebelum memakainya (jangan menebak nama fungsi). Orkestrator menjalankan `node tests/stage3.mjs --authz`, unit authz, `npm.cmd test`, dan Stage 8/9 pada tiga kombinasi flag. Laporan wajib memuat Kontrak yang berubah, Kebutuhan integrasi, Serah terima, dan asumsi yang belum terverifikasi. Tidak commit/push.
