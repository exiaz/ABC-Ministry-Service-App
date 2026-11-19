# Guard: `git worktree remove` untuk orchestrator

Agen: Claude (melanjutkan perubahan lokal tanpa laporan) · Branch: development · Basis: development @ 20a0b13 · Tanggal: 2026-11-19
Status: IMPLEMENTED · Produksi: NO-GO

## Ringkasan
Hook `collab-guard` sebelumnya menolak semua `git worktree remove` (`DESTRUCTIVE_GIT`), sehingga pembersihan worktree pada 2026-11-18 harus lewat skrip pengguna. Perubahan lokal ini mengizinkan orchestrator non-terdelegasi menghapus satu worktree terdaftar yang bersih, sudah terintegrasi ke HEAD, dan tidak punya tugas aktif. Kode dan tes sudah ada di workspace tanpa laporan; laporan ini mencatat dan memverifikasinya. Penulis awal kode tidak tercatat.

## Perubahan
- `.agents/hooks/policy.mjs`: `worktree remove <path>` diklasifikasi `write` hanya bila `ctx.allowWorktreeRemove`, perintah pertama, tepat satu argumen path tanpa opsi. Lainnya tetap `deny`.
- `.agents/hooks/collab-guard.mjs`: regex perintah tunggal (tanpa rantai shell/metakarakter); `allowWorktreeRemove` hanya untuk non-delegasi. Sebelum klaim: target harus terdaftar di `git worktree list`, bukan checkout aktif, HEAD target leluhur HEAD aktif, tidak berada di dalam root, bersih termasuk berkas ignored, dan tanpa tugas koordinasi. Kode tolak baru: `UNSAFE_WORKTREE`, `WORKTREE_IN_USE`.
- `tests/collab-hooks.test.mjs`: tes worker ditolak, `--force` ditolak, worktree kotor ditolak, tugas aktif ditolak, kasus bersih diizinkan.
- `AGENTS.md`: judul "ABC Attendance" -> "ABC MSA"; satu poin aturan worktree remove.

## Kontrak yang berubah
- Hook: `git worktree remove <path>` dari orchestrator non-terdelegasi: `deny` -> `write` bersyarat. Kode tolak baru `UNSAFE_WORKTREE`, `WORKTREE_IN_USE`.

## Kebutuhan integrasi
- Versi cache `sw.js`: tidak. Modul baru `server.mjs`: tidak.
- `PROJECT_STATUS.md` (integrator): "Guard hook mengizinkan orchestrator `git worktree remove` aman (terdaftar, bersih, terintegrasi, tanpa tugas); `--force` dan worker tetap ditolak."

## Verifikasi aktual
- `npm.cmd run check`: lulus (278 berkas). `npm.cmd test`: 414/414 lulus, termasuk tes worktree remove. `git diff --check`: lulus (hanya peringatan LF/CRLF).
- Belum diuji: penghapusan worktree nyata dari sesi Claude/Codex native; worktree historis bersarang ditolak oleh pemeriksaan `within(target, root)` menurut kode, tidak ada tes khusus.

## Risiko dan pertanyaan terbuka
- Izin teknis hook tidak menggantikan persetujuan pengguna per target.

## Serah terima
- Lingkup: empat berkas di atas dan laporan ini. Perubahan lokal lain (H3 rundown Codex, audit ATT Claude, mockup) dipertahankan. Tidak commit/push.
