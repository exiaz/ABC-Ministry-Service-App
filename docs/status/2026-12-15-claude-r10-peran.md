# R10 — Peran: daftar peran dan editor izin peran

Agent: Claude (Opus) · Branch: development · Base: development @ 7d821be · Date: 2026-12-15
Status: IMPLEMENTED · Production: NO-GO (pilot lokal, namespace `test-*`, flag `ABC_MSA_ROLES=1`)

## Summary
Layar 1–2 mockup `mockup ui_ux/redesign/08-sistem.html` sekarang ada: daftar peran dengan jumlah akun dan badge "Bawaan", plus editor izin untuk peran khusus. Superadmin absolut membuat dan mengubah peran khusus. Setiap simpan wajib ketik ulang kata sandi (K5) dan menambah revisi. Rencana yang disetujui pengguna: `docs/status/2026-12-15-claude-r10-peran-plan.md`. Jawaban pengguna untuk §13: (1) cakupan organisasi saja, (2) `students:private:read` boleh dipilih dengan tanda "Sensitif", (3) alasan wajib.

## Changes
- `backend/msa-roles.mjs` (baru): service `list`, `detail`, `save`, `canManage`, plus `canManageRoles` dan `selectable`.
  - Pemeriksaan Superadmin absolut: grant `platform-superadmin` model baru, dicek lewat `loadAuthority` + `evaluate` dengan `decision.allowed` dan alasan "Superadmin platform aktif.".
  - Peran khusus: `allowedScopes:['organization']`. Izin `system:*`, izin platform/event/group dan izin `planned` tidak bisa dipilih.
  - Bawaan, migrasi (`legacy-*`), ID cadangan dan `base:true` hanya baca.
  - Kata sandi diverifikasi lewat Auth emulator (`verifyPassword`) dengan limiter `msaLoginLimits` (key `reauth:<uid>`). Email dan status provider dicek ulang di dalam transaction.
  - Revisi `msaRoleRevisions/{id}-{rev}` dibuat dengan `create` (tidak bisa ditimpa). Audit `msaAuthorizationEvents` berisi before/after, alasan dan `reauth:'password'`.
  - Audit penolakan: `not-superadmin`, `reauth-failed`, `rate-limited`, `read-only`, `identity-changed`. Ditulis di luar transaction simpan; satu baris per aktor/sebab/menit dengan `count`. Kegagalan audit tidak ditelan.
- `backend/msa-auth.mjs`: memasang `api.roles` (lazy import) dengan `verifyPassword`/`consumeAttempt` privat, dan meneruskan `roles` ke `createMsaAccess`.
- `backend/msa-portal-session.mjs`: route `/api/portal/roles` dan `/api/portal/roles/:id` (GET/POST). Query string ditolak (400), method lain 405, body maksimal 8 KiB untuk route ini. Password dihapus dari body di `finally`. Kode `reauth-failed` diteruskan ke klien.
- `backend/msa-access.mjs`: `names`/`category` diekspor. Tautan modul `/msa-roles.html` ("Peran") hanya muncul bila `roles.canManage` lolos (pemeriksaan yang sama dengan endpoint).
- `msa-roles.html`, `msa-roles.js`, `ui/msa-roles.css` (baru):
  - Layar daftar dan editor dengan hash route `#peran/<id>` dan `#peran/baru`.
  - Baris izin adalah `role="switch"` (target ≥48 px, keadaan juga tertulis "Aktif/Nonaktif").
  - Bilah simpan menampilkan "N izin diubah". Dialog meminta alasan + kata sandi dan menyebut dampak untuk N akun, plus catatan delegasi bila `assignments:manage` berubah.
  - Ada bagian riwayat 10 revisi.
  - Target dan isi simpan dibekukan saat dialog dibuka. Dialog tertutup saat hash berubah.
- `admin-server.mjs`: menyajikan `msa-roles.html`, `msa-roles.js`, `ui/msa-roles.css`.
- `msa-session.js`: ikon `key` untuk `/msa-roles.html` dan masuk grup navigasi "Sistem".
- `tests/msa-roles.test.mjs` (baru, 11 test), `tests/emulator/msa-roles.test.mjs` (baru, 1 test HTTP), `tests/ui-state-markup.test.mjs` (+`msa-roles.js`).

## Kontrak yang berubah
- Endpoint baru:
  - `GET /api/portal/roles` → `{roles:[{id,label,kind,builtIn,editable,migration,status,permissionCount,memberCount,memberCountCapped}],catalog:[{code,name,hint,category,selectable}]}`.
  - `GET /api/portal/roles/:roleId` → `{role:{…,description,revision,permissions},memberCount,memberCountCapped,history:[{revision,at,actorName,reason,status,added,removed}]}`.
  - `POST /api/portal/roles/:roleId` body `{label,description,permissions,status,expectedRevision,reason,password}` → `{saved:true,id,revision}`. `expectedRevision:0` = buat baru. Kata sandi salah → 403 `{code:'reauth-failed'}`.
- Koleksi baru: `msaRoleRevisions`. Dokumen baru di `msaAuthorizationEvents`: `role-created|role-updated|role-archived|role-restored` dan `role-change-denied` (id `role-denied-<uid>-<cause>-<menit>`, field `count`). `msaRoles` sekarang juga ditulis oleh editor (`source:'role-editor'`).
- Flag baru `ABC_MSA_ROLES=1` (di atas `ABC_MSA_AUTHZ=1`, `ABC_MSA_AUTHZ_M3=1`, namespace `test-*`).
- Profil portal: modul baru `{href:'/msa-roles.html',label:'Peran'}` di organisasi, hanya untuk Superadmin absolut dengan flag aktif. Flag mati = daftar modul tidak berubah.
- Respons galat portal sekarang juga meneruskan `code:'reauth-failed'` (sebelumnya hanya `organization-revoked`).
- Fungsi `json(req,limit)` di `msa-portal-session.mjs` menerima batas. Bawaan tetap 4096.

## Kebutuhan integrasi
- `sw.js` cache version: tidak (PWA lama sudah dihapus).
- Modul baru di `server.mjs`: tidak. Aset baru terdaftar di `admin-server.mjs`.
- `firestore.rules`: tidak diubah (jalur Admin SDK, pilot namespace saja). Sebelum produksi perlu aturan yang menolak tulis klien ke `msaRoles`, `msaRoleRevisions` dan `msaAuthorizationEvents`.
- Usulan baris indeks `PROJECT_STATUS.md`: "R10 Peran (2026-12-15): daftar peran + editor izin peran khusus dengan ketik ulang kata sandi (K5), revisi dan audit; flag `ABC_MSA_ROLES`; pilot saja."

## Actual verification
- `npm.cmd run check`: 345 file JS/MJS lulus.
- `npm.cmd test`: 460/460 lulus (termasuk `tests/msa-roles.test.mjs` 11/11).
- Emulator (`emulators:exec --only firestore,auth`): `tests/emulator/msa-roles.test.mjs`, `msa-authz-acceptance.test.mjs`, `msa-assignments.test.mjs` → 12/12 lulus (dijalankan lagi setelah perbaikan review).
- Cek browser (Playwright + Chrome, skrip scratch di luar repo, emulator + portal fixture, akun fiktif) lulus:
  - 360 px: daftar, buat peran, sakelar (`aria-checked`, tinggi baris ≥48 px), dialog dengan kata sandi salah (pesan "Kata sandi tidak cocok") lalu benar, riwayat setelah simpan, peran bawaan dengan semua sakelar `disabled`, keadaan ditolak untuk supervisor.
  - Tanpa overflow horizontal di 360/768/1365 px.
  - Tanpa respons ≥400 selain 403 kata sandi salah yang disengaja.
- Tidak diuji: perangkat fisik, browser selain Chrome, screen reader, Firestore produksi.

## Risks and open questions
- Mengubah atau mengarsipkan peran khusus langsung berlaku untuk semua pemegangnya, termasuk delegasi penugasan dari pemegang `assignments:manage` (diuji). Dialog hanya menyebut jumlah akun, belum diff per akun.
- Limiter memakai `msaLoginLimits` bersama login (60/menit global). Simpan peran yang berulang ikut menghabiskan kuota global login, sama seperti `claim` username legacy.
- Jumlah akun = UID unik di grant `active` (maksimum 200, lalu "200+"). Grant yang sudah kedaluwarsa atau beda revisi akun masih ikut dihitung. Sumber Stage 8/9 dan penugasan (misalnya Mentor) tidak dihitung.
- Beda dari mockup: "Mentor 24 akun" tidak ditampilkan (Mentor adalah penugasan, bukan peran). "Berlaku di" (cakupan pemberian) dan tab "Akun" masuk layar 3. Warna/ikon/urutan peran, duplikat, templat, peran dasar "Anggota" dan tombol pulihkan revisi belum dibuat.
- Dedup audit `rate-limited` disimpan di memori proses (per aktor per menit). Kalau pilot berjalan di beberapa proses, tiap proses bisa menulis satu baris per menit. Ini ditandai `shortcut:` di kode.

## Serah terima
- Penulis: Claude (sesi samping R10). Turn selesai setelah commit; tidak di-push.
- Baseline commit: 7d821be. Path tugas: `backend/msa-roles.mjs`, `backend/msa-auth.mjs`, `backend/msa-access.mjs`, `backend/msa-portal-session.mjs`, `admin-server.mjs`, `msa-session.js`, `msa-roles.html`, `msa-roles.js`, `ui/msa-roles.css`, `tests/msa-roles.test.mjs`, `tests/emulator/msa-roles.test.mjs`, `tests/ui-state-markup.test.mjs`, dua dokumen status R10.
- Perubahan lokal tugas lain yang dipertahankan: tidak ada (worktree bersih saat mulai).
- Sisa pekerjaan: layar 3 (pemberian peran per akun), aturan `firestore.rules` sebelum produksi.

## For the reviewer
- Fokus: authorization (gate Superadmin absolut, larangan `system:*`/platform pada peran khusus), urutan K5, audit penolakan, transaction/revisi, UI 360 px.
- Diff: `git show b06216e` (implementasi) dan commit perbaikan re-review sesudahnya.

## Answers to the review
Review rencana (Codex `gpt-6.3-astra`, read): APPROVE WITH CHANGES. Semua temuan dimasukkan ke rencana §12 sebelum implementasi.

Review diff (Codex `gpt-6.3-astra`, read): REJECT. Tidak ditemukan eskalasi `system:*`/platform. Gating profil dan K5 dasar dinilai sesuai.
- R1 BLOCKER, audit penolakan tidak lengkap (429 dan cek ulang di dalam transaction tidak tercatat, `.catch` menelan galat): diterima.
  - 429, `not-superadmin` di dalam transaction, `read-only` dan `identity-changed` kini diaudit.
  - Satu baris per aktor/sebab/menit dengan `count` membatasi jumlah baris.
  - Kegagalan audit dilempar ulang.
  - Diverifikasi di kode dan test (`R10 save denials`, `R10 audit failure is not silent`).
- R2 SHOULD, body limit 8 KiB: diterima. `json(req,8192)` khusus route peran; test emulator 8192 → 400, 8193 → 413.
- R3 SHOULD, dialog memakai `detail`/`draft` global: diterima. Target dan isi dibekukan saat dialog dibuka; dialog tertutup saat hash berubah.
- R4 SHOULD, riwayat gagal setelah revisi ke-200: diterima. Detail membaca 10 dokumen revisi terakhir lewat id `{roleId}-{revision}`, tanpa query; test 12 revisi.
- R5 NIT, `decision.allowed &&`: diterima.
- Coverage tambahan yang diminta: grant Superadmin dicabut setelah re-auth → 403 dan diaudit; pemegang kategori volunteer tetap ditolak `students:private:read` dan `partner-contact:read`. Keduanya diuji.

Re-review diff (Codex `gpt-6.3-astra`, read, atas `b06216e`, diminta pengguna): APPROVE WITH CHANGES. Semua temuan sebelumnya dinyatakan sudah diperbaiki.
- S1 SHOULD, setiap 429 tetap menulis audit: diterima. Audit `rate-limited` hanya ditulis sekali per aktor per menit (dedup di memori proses). Sebab lain baru dicatat setelah limiter, jadi tetap dibatasi 8/menit per aktor. Test: 429 kedua di menit yang sama tidak menambah tulisan audit.
- S2 SHOULD, penolakan ID bawaan/cadangan tidak diaudit: diterima. Urutannya sekarang: bentuk body (400) → limiter → Superadmin → bawaan/cadangan (audit `read-only`, 403) → kata sandi. Test diperbarui.
- S3 SHOULD, respons simpan yang terlambat memindahkan pengguna: diterima. Kalau hash sudah berubah saat respons tiba, UI hanya menampilkan toast dan tetap di layar pengguna.
- Verifikasi setelah perbaikan: `npm.cmd run check` 345 file lulus; `npm.cmd test` 460/460; emulator 12/12; cek UI 360 px lulus.
