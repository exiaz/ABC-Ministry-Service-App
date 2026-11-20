# Terjemahan file agen ke Inggris dan penghematan context

Agent: Claude · Branch: development · Base: development @ 227d383 (perubahan lokal belum di-commit) · Date: 2026-11-20
Status: IMPLEMENTED · Production: NO-GO

Kebijakan pengguna: konten teknis dan file yang dibaca agen berbahasa Inggris (ASD-STE100); chat dan laporan ke pengguna, termasuk badan laporan `docs/status/`, tetap Indonesian; teks UI aplikasi tetap Indonesian; commit message Inggris. Alur kerja: Haiku scan, Opus medium draf, Sonnet menerapkan.

## Summary
Bagian "Kolaborasi" dipindah dari `AGENTS.md` ke `docs/agents/KOLABORASI.md`; `AGENTS.md`, `KOLABORASI.md`, dua skill, aturan worker, template, pesan hook dan pesan `coord.mjs`/`delegate.mjs` diterjemahkan. "Prinsip desain dan UX" dipindah ke `docs/ui-overhaul/BRIEF.md` bagian 8. 5 laporan usang dihapus.

## Changes
- `AGENTS.md`: Inggris, ringkasan kolaborasi, aturan commit Inggris, aturan bahasa baru.
- `docs/agents/KOLABORASI.md` (baru, belum tracked): isi lengkap kolaborasi, Inggris.
- `.claude/skills/msa-workflow/SKILL.md`, `.agents/skills/msa-coordination/SKILL.md`: Inggris.
- `.agents/hooks/collab-guard.mjs` (23 string), `.agents/hooks/coord.mjs` (26 string), `.agents/bin/delegate.mjs` (11 string, termasuk pembuka prompt worker: laporan worker wajib Indonesian).
- `tests/collab-guard.test.mjs` (5 assertion), `tests/workspace-lock.test.mjs` (1 assertion): regex pesan hook baru.
- `docs/ui-overhaul/prompts/00-aturan-worker.md`, `docs/status/_TEMPLATE.md`, `docs/reviews/_TEMPLATE.md`: Inggris; nilai kesiapan review tetap SIAP/SIAP DENGAN CATATAN/TIDAK SIAP.
- `docs/ui-overhaul/BRIEF.md`: bagian 8 baru.
- Dihapus (masih ada di riwayat git): lima laporan usang di `docs/status/` (multi-agent-v3, taste-coordination-status, p5e-cutover-bagian-1, dua laporan hapus PWA lama).
- `CLAUDE.md` global (di luar repo): baris Indonesian diterjemahkan, aturan bahasa global ditambah.

## Kontrak yang berubah
- Pesan SessionStart hook: kunci `agen=` menjadi `agent=`; teks "Workspace bersama: OK" menjadi "Shared workspace: OK", "Path bersama" menjadi "Shared path", "Payload hook tidak valid" menjadi "Invalid hook payload". Tes diubah bersama.
- Kode galat (`SCOPE_CONFLICT`, `DESTRUCTIVE_GIT`, dan lainnya), regex, kunci, dan logika tidak berubah.
- Judul laporan status "Kontrak yang berubah", "Kebutuhan integrasi", "Serah terima" dipertahankan verbatim.
- Pembuka prompt worker di `delegate.mjs` kini Inggris dan meminta laporan Indonesian.

## Kebutuhan integrasi
- `sw.js` cache version: tidak.
- Modul baru di `server.mjs`: tidak.
- `PROJECT_STATUS.md`: usulan satu baris: "Terjemahan Inggris file agen dan pemisahan KOLABORASI.md (2026-11-20), konteks awal sesi MSA 48.4k → sekitar 36.6k token menurut `/context`."
- `docs/agents/KOLABORASI.md` belum tracked Git; harus ikut di-commit.
- Blok `agent-collab`/`caveman-and-graphify` di `CLAUDE.md` global bisa tertimpa jika alat meregenerasinya.

## Actual verification
- `npm.cmd run check` lulus; `npm.cmd test` 417/417 lulus (setelah semua perubahan kecuali satu kalimat di `delegate.mjs`); `node --test tests/delegation.test.mjs tests/collab-hooks.test.mjs` 24/24 lulus setelah kalimat itu.
- `/context` headless dari folder MSA: total awal 48.4k → 36.6k token; `AGENTS.md` 11.3k → 3.4k; `CLAUDE.md` global 1.8k → 1.5k; memory files 13.5k → 5.2k. Sebagian penurunan total di luar memory files tidak dijelaskan.
- Not tested: perilaku Codex terhadap `AGENTS.md` dan `KOLABORASI.md` berbahasa Inggris; token riil di sesi lain; delegasi worker nyata dengan pembuka baru.

## Risks and open questions
- Aturan privasi siswa dan absensi diterjemahkan dekat kata demi kata; tabel Indonesian vs Inggris ada di scratchpad sesi (`review-table.md`), belum ditinjau pengguna per baris.
- Komentar kode Indonesian di `coord.mjs`, `delegate.mjs`, `collab-guard.mjs` belum diterjemahkan (hanya mengenai token saat file dibaca).
- `workspace-lock.mjs` (mekanisme lama, 12 pesan dikunci tes) sengaja tidak disentuh.

## Serah terima
- Penulis tugas: Claude, giliran aktif.
- Baseline commit: 227d383; path: lihat daftar Changes.
- Perubahan lokal tugas lain yang dipertahankan: `.claude/settings.json`, `docs/ui-overhaul/prompts/00-aturan-worker.md` (sudah berubah sebelum tugas ini, kini juga diterjemahkan).
- Sisa pekerjaan: komentar kode, tinjauan pengguna atas aturan keselamatan, commit.
- Agen penerima membaca ulang status, diff, dan isi berkas terbaru sebelum menulis.

## Commit proposal
Summary: Translate agent-facing rules to English and split collaboration rules out of AGENTS.md
Description: Move the collaboration section to docs/agents/KOLABORASI.md and translate AGENTS.md, two skills, worker rules, report templates, and hook, coord and delegate messages to English. Move UI principles to docs/ui-overhaul/BRIEF.md section 8. Remove five obsolete status reports. Update the six test assertions that match hook messages. Session start context for MSA drops from about 48k to about 37k tokens.
