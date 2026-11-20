# P10 H3 — Regresi akhir

- Tanggal jalan: 2026-11-20 (14:39–15:08 WIB)
- Agen: Claude (Haiku 5.5), paket H3
- Baseline: branch `development`, HEAD sebelum H3 berisi commit S4 `908e885`
- Lingkup tulis: laporan ini dan log di `.emulator-data/p10-h3/`
- Tidak ada kode yang disunting; tidak ada commit, push, delegasi, atau pindah branch.

## Hasil

| # | Perintah | Durasi | Hasil | Log |
|---|---|---|---|---|
| 1 | `npm.cmd run check` | 18 s | PASS (exit 0) | `.emulator-data/p10-h3/cmd1.log` |
| 2 | `npm.cmd test` | 97 s | PASS (exit 0) | `cmd2.log` |
| 3 | `node tests/stage3.mjs --from-browser` | 334 s | PASS (exit 0) | `cmd3.log` |
| 4 | `node tests/stage3.mjs --visual` | 315 s | PASS (exit 0) | `cmd4.log` |
| 5 | `node tests/stage3.mjs --assignments` (`ABC_MSA_AUTHZ=1`, `ABC_MSA_AUTHZ_M3=1`) | 245 s | **FAIL (exit 1)** | `cmd5.log` |
| 6 | `node tests/msa-access-browser.mjs` (`ABC_MSA_AUTHZ=1`) | 96 s | PASS (exit 0) | `cmd6.log` |
| 7 | `node --test tests/msa-portal-browser.mjs` | 673 s | PASS (exit 0) | `cmd7.log` |

Ringkasan log: `.emulator-data/p10-h3/summary.txt`.

Tidak ada kegagalan emulator karena port. Tidak ada PID atau port yang perlu dicatat. Perintah 7 lolos dari percobaan pertama, sehingga tidak perlu dijalankan ulang untuk flake `#admin-devices`.

## Detail kegagalan perintah 5

Perintah 5 gagal pada suite `Regresi unit Stage 1–6` dengan tujuh tes yang gagal (`tests/msa-authz.test.mjs`):

- Stage 8 loader and wired member preserve real legacy decisions and return/error contracts
- Stage 9 read/edit/publish/PIC, stale membership revisions, calendar and OR actions preserve legacy access
- loader uses caller transaction, one clock read, authoritative category and no new collections or cache
- legacy linked identities, account gates and session checks retain original errors
- existing mutate reauthorizes in the same transaction before any write
- M1 parity executes Stage 8 member and Stage 9 access against representative active and invalid fixtures
- Stage 9 mapping parity includes lifecycle grants and calendar gate; bad membership keys cannot become virtual authority

Galat yang tercatat berulang: `TypeError [Error]: root.collection(...).where is not a function` pada `backend/msa-authz-store.mjs:26` (fungsi `owned`, dipanggil dari `activeTags` dan `loadSnapshot`). Penyebabnya terlihat pada objek repositori tiruan yang dipakai tes, bukan pada emulator. Ini belum diselidiki lebih jauh karena perbaikan di luar lingkup H3.

Perintah 5 tidak dijalankan ulang. Sesuai instruksi, kegagalan tidak diperbaiki.

## git status --short (setelah H3)

```
 M .claude/settings.json
 M docs/ui-overhaul/prompts/00-aturan-worker.md
```

Dua perubahan itu sudah ada sejak awal sesi dan bukan milik H3. Laporan ini dan folder log `.emulator-data/p10-h3/` tidak tampil karena keduanya diabaikan Git atau belum di-stage saat perintah dijalankan. Sumber log tetap tersedia di disk.

## Kontrak yang berubah

Tidak ada.

## Kebutuhan integrasi

- Perintah 5 (`stage3 --assignments` dengan flag AUTHZ) gagal di tujuh tes `msa-authz.test.mjs`. Pemilik: Codex (`backend/msa-authz-store.mjs`, tes terkait backend). Orkestrator perlu memutuskan apakah ini blokir untuk H4 sebelum entri `PROJECT_STATUS.md` ditulis sebagai "PASS".
- Hasil H4 belum boleh menyatakan regresi akhir lulus penuh selama perintah 5 gagal.

## Serah terima

- Baseline dan hasil perintah 1–4, 6, 7: PASS, sudah dicatat di tabel.
- Perintah 5: FAIL, log lengkap ada di `.emulator-data/p10-h3/cmd5.log`.
- Pekerjaan tersisa: menyelidiki penyebab galat `where is not a function` (pemilik Codex), lalu menjalankan ulang perintah 5 setelah perbaikan.
- Tidak ada commit dari H3.
