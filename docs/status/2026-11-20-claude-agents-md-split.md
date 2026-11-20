# Pemisahan AGENTS.md: ringkasan wajib + KOLABORASI.md

Agen: Claude · Branch: development · Basis: development @ 227d383 · Tanggal: 2026-11-20
Status: IMPLEMENTED · Produksi: NO-GO

## Ringkasan
Bagian `## Kolaborasi Claude dan Codex` (~71% `AGENTS.md`) dipindah utuh ke `docs/agents/KOLABORASI.md`. `AGENTS.md` kini memuat ringkasan aturan wajib yang ditegakkan hook dan tautan ke berkas lengkap. Tujuan: memangkas biaya konteks per sesi.

## Perubahan
- `docs/agents/KOLABORASI.md` (baru): isi lama bagian kolaborasi (sub-bagian Acuan, Peran, Workspace dan branch, Kepemilikan berkas, Sumber desain, Berbagi informasi, Siklus tugas, Kontrak antaragen, Beads), tak berubah makna. Satu perubahan: baris tabel kepemilikan integrator kini mencantumkan `docs/agents/`. Ditambah judul dan catatan pembuka.
- `AGENTS.md`: bagian kolaborasi diganti ringkasan 11 butir + tautan; diakhiri "wajib dibaca sebelum mendelegasikan, serah terima, atau menyelesaikan konflik klaim". Blok `codebase-memory-mcp` dipertahankan.

## Kontrak yang berubah
- Judul bagian di `AGENTS.md`: `## Kolaborasi Claude dan Codex` → `## Kolaborasi Claude dan Codex (ringkasan)`. Tidak ada rujukan ke judul itu di kode, tes, `.codex/`, atau skill (hasil grep). Rujukan ke "tabel sumber desain" dan "tabel kepemilikan" di `.claude/skills/msa-workflow/SKILL.md` kini berarti `docs/agents/KOLABORASI.md`.
- `CLAUDE.md` tetap tepat `@AGENTS.md` (tes `collab-guard.test.mjs` baris 94 tidak terpengaruh). Fixture `agent-workspace.mjs` tetap menyalin `AGENTS.md`.

## Kebutuhan integrasi
- `sw.js`, `server.mjs`: tidak ada.
- `.agents/hooks/collab-guard.mjs` baris 76 menulis "Baca AGENTS.md." Sudah cukup karena `AGENTS.md` memuat tautan dan kewajiban baca; tidak diubah (berkas itu memiliki perubahan lokal tugas lain). Opsional: sebut `docs/agents/KOLABORASI.md` di pesan itu.
- Codex membaca `AGENTS.md` langsung dan tidak mengikuti tautan otomatis; `.codex/config.toml` tidak punya daftar baca. Ketergantungannya pada kalimat "wajib dibaca" di `AGENTS.md`. Skill `msa-coordination` dan `msa-workflow` hanya menyebut `AGENTS.md`; bila ingin pasti, tambahkan rujukan `docs/agents/KOLABORASI.md` di sana (path `.agents/`/`.claude/` milik integrator, tidak disentuh).
- Baris indeks `PROJECT_STATUS.md` disarankan: "2026-11-20 — `AGENTS.md` dipisah; aturan kolaborasi lengkap di `docs/agents/KOLABORASI.md`."

## Verifikasi aktual
- `npm.cmd run check`: 280 berkas JS/MJS lulus.
- `npm.cmd test`: 417 tes, 417 lulus, 0 gagal.
- `claude -p "/context"` (MSYS_NO_PATHCONV=1, dari folder MSA): baris `AGENTS.md` 11.3k → 4.8k token (−6.5k); Memory files 13.5k → 6.9k; total konteks awal 47.3k → 40.8k.
- Belum diuji: perilaku agen nyata (Codex/worker) mengikuti tautan ke `KOLABORASI.md`.

## Risiko dan pertanyaan terbuka
- Agen yang melewatkan tautan bisa melewatkan detail (mis. opsi `push` di `policy.mjs`, prosedur `recover`). Ringkasan memuat semua aturan yang ditegakkan hook; rincian tetap di berkas lengkap.
- Dua tempat harus dijaga sinkron bila aturan koordinasi berubah.

## Serah terima
- Penulis tugas dan status giliran: selesai.
- Baseline commit: 227d383; lingkup: `AGENTS.md`, `docs/agents/KOLABORASI.md`, laporan ini.
- Perubahan lokal milik tugas lain yang dipertahankan: `.agents/hooks/collab-guard.mjs`, `.claude/settings.json`, `docs/ui-overhaul/prompts/00-aturan-worker.md`.
- Pekerjaan tersisa: keputusan opsional soal pesan hook dan rujukan skill (lihat Kebutuhan integrasi). Belum di-commit.
- Agen penerima membaca ulang status, diff dan isi berkas terbaru sesuai `AGENTS.md`.

## Usulan commit
Summary: docs(agents): pisahkan aturan kolaborasi ke KOLABORASI.md, AGENTS.md jadi ringkasan
Description: Pindahkan bagian Kolaborasi Claude dan Codex ke docs/agents/KOLABORASI.md. AGENTS.md memuat ringkasan aturan wajib hook dan tautan. Token AGENTS.md 11.3k → 4.8k. check dan 417 tes lulus.
