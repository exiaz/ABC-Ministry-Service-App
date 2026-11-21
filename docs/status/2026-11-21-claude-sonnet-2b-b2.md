# 2B B2 — katalog cerita (backend)

Agent: Claude (Sonnet 5.5, delegated worker) · Branch: development · Base: development @ f73675a · Date: 2026-11-21
Status: PARTIAL (one out-of-scope fix needed, see Risks) · Production: NO-GO

## Summary
Menambah modul `backend/msa-stories.mjs` (katalog cerita panggung boneka per organisasi, pola sama dengan `msa-partners.mjs`), route HTTP, dan izin `stories:read`/`stories:write` untuk peran `org-manager`, `supervisor`, `staff` (plus `platform-superadmin` otomatis). Volunteer, leader, org-viewer tidak mendapat izin.

## Changes
- `backend/msa-stories.mjs` (baru): `createMsaStories` → `enabled`, `list`, `create`, `save`. Transaction, org-scope `evaluate` + `loadSnapshot`, `expectedRevision`, receipt `msaStoryReceipts` per `requestId`, audit `msaStoryAudit`, tanpa delete. Archive/restore = `save` dengan `status` (sama seperti partners).
- `backend/msa-route.mjs`: `storiesRoute` baru, dipanggil dari rantai `partnersRoute` (satu baris). Route lain tidak berubah.
- `backend/msa-authz.mjs`: dua entri katalog `organization` (`stories:read`, `stories:write`) dan dua grant pada tiga peran. Evaluator tidak diubah.
- `tests/msa-stories.test.mjs` (baru): 5 test. `tests/msa-authz.test.mjs`: satu baris assertion tambahan (katalog aktif + peran yang punya/tidak punya izin); tidak ada assertion lama yang berubah.

## Kontrak yang berubah
- Permissions baru: `stories:read`, `stories:write` (organization). Roles: `org-manager`, `supervisor`, `staff` (+ `platform-superadmin`).
- Routes (hanya `GET`/`POST`; `DELETE` → 405; parameter duplikat → 400):
  - `GET /api/stage9a/organizations/{org}/stories[?status=active|archived]` → `{stories:[{id,organizationId,title,theme,audience,language,durationMinutes,format,equipmentNote,status,revision,createdAt,updatedAt}]}`; default mengembalikan aktif **dan** arsip, urut judul.
  - `POST …/stories` (buat) dan `POST …/stories/{storyId}` (ubah/arsip/pulihkan). Body: `requestId` (UUID v4), `expectedRevision` (0 untuk buat), `reason` (5–300), `confirmed:true`, `title` (1–120), `audience` (`children|family|adult`), `status` (`active|archived`); opsional `theme`, `language` (default `id`), `durationMinutes` (1..600 atau `null`), `format`, `equipmentNote`. Field lain → 400.
  - Respons tulis: `{updated:true,id,revision,status}`. ID buat = `story-` + 24 hex dari `hash(uid:requestId)`, jadi replay `requestId` yang sama mengembalikan hasil dan id yang sama.
- Collections: `msaStories`, `msaStoryReceipts`, `msaStoryAudit` (belum ada di `firestore.rules`; akses hanya lewat Admin SDK, sama seperti koleksi partners — belum diperiksa).
- Batas pilot 200 cerita per organisasi (409), sama dengan partners.
- Old → new: none (assertion lama tidak berubah).

## Kebutuhan integrasi
- **Wiring di `backend/msa-auth.mjs` (di luar scope saya, belum dikerjakan):** route membaca `adminAuthentication.a1.stories`. Tambahkan, di samping blok partners (~baris 134–137):
  `let stories;const storiesService=()=>stories??=import('./msa-stories.mjs').then(({createMsaStories})=>createMsaStories({db,root,auth,core:api.core,assertLocal,now}));api.stories=Object.fromEntries(['list','create','save'].map(n=>[n,async(...a)=>(await storiesService())[n](...a)]));api.stories.enabled=()=>{assertLocal();if(process.env.ABC_MSA_AUTHZ!=='1'||process.env.ABC_MSA_AUTHZ_M3!=='1'||!root.id.startsWith('test-'))fail(503,'Katalog cerita uji tidak aktif.');api.core.enabled();};`
  Tanpa ini route menjawab 503 di server nyata.
- **Label izin di `backend/msa-access.mjs` (di luar scope, belum dikerjakan):** tambahkan `'stories:read':'Baca katalog cerita','stories:write':'Kelola katalog cerita'` ke tabel label (~baris 18–21). Tanpa ini `tests/msa-access.test.mjs:94` gagal (lihat Actual verification).
- B1 (event): cek id cerita aktif dengan membaca `msaStories/{id}` (`organizationId` sama, `status==='active'`) di transaksi yang sama; cerita arsip tetap terbaca untuk event lama. Atau pakai `api.list(actor,org,{status:'active'})` untuk memilih.
- B3 (UI): pakai `GET` list tanpa filter untuk menampilkan judul cerita arsip di event lama; filter `status=active` untuk pilihan baru. Tombol arsip = `POST` dengan `status:'archived'` dan semua field lain tetap dikirim (full replace, bukan patch); wajib `reason`, `confirmed:true`, `requestId` baru dan `expectedRevision` terbaru.
- `sw.js` cache bump: no. Modul baru di `server.mjs`: no. Usulan baris `PROJECT_STATUS.md`: "2B B2: katalog cerita (`msaStories`) backend + izin `stories:read/write`; UI belum."

## Actual verification
- `node --test tests/msa-stories.test.mjs tests/msa-partners.test.mjs tests/msa-authz.test.mjs tests/msa-authz-store.test.mjs`: 68/68 pass.
- `npm.cmd run check`: pass (282 file).
- `npm.cmd test`: 427/428 pass, **1 fail**: `tests/msa-access.test.mjs:82` "inspector gates before account reads…" (assertion baris 94 `p.name&&p.category&&p.reasons.length`) karena dua izin baru belum punya label di `backend/msa-access.mjs`. Disebabkan perubahan katalog ini; perbaikan = dua label di atas (di luar scope saya).
- Tidak dijalankan: emulator Firestore, browser, `firestore.rules`, wiring `msa-auth.mjs` nyata (test route memakai `a1.stories` palsu seperti test partners).

## Risks and open questions
- Test-suite penuh merah sampai label `msa-access.mjs` ditambahkan oleh orchestrator/integrator.
- `save` memakai semantik full-replace seperti partners; klien yang mengirim sebagian field akan menghapus theme/format dll. (field opsional kosong).
- Tidak ada `msaStories` index/rules baru; query hanya `where organizationId ==` (sama dengan partners).

## Serah terima
- Task author: Claude worker B2; turn selesai, diserahkan ke orchestrator.
- Baseline commit: f73675a; scope: `backend/msa-stories.mjs`, `backend/msa-route.mjs`, `backend/msa-authz.mjs`, `tests/msa-stories.test.mjs`, `tests/msa-authz.test.mjs`, laporan ini.
- Perubahan lokal task lain yang dibiarkan: `.agents/hooks/collab-guard.mjs`, `.claude/settings.json`, `backend/msa-events.mjs`, `tests/msa-events.test.mjs` (B1), `docs/status/2026-11-21-claude-haiku-scan-2b.md`.
- Sisa: wiring `msa-auth.mjs`, label `msa-access.mjs`, UI B3, integrasi B1.

## For the reviewer
- Fokus: otorisasi org-scope (`stories:write` dicek ulang sebelum tulis), receipt/replay, tidak ada delete.
- Diff: `git diff f73675a -- backend/msa-route.mjs backend/msa-authz.mjs tests/msa-authz.test.mjs`; baca juga file baru `backend/msa-stories.mjs`, `tests/msa-stories.test.mjs`.

## Orchestrator integration (Opus)
- Added the `a1.stories` wiring in `backend/msa-auth.mjs` (mirrors partners, same `test-` gate) and the two labels in `backend/msa-access.mjs`.
- After integration with B1: `npm.cmd run check` pass (282 files), `npm.cmd test` 428/428 pass. Emulator and browser not run.
