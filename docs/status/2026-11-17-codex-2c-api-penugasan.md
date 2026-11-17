# 2C — API penugasan, divisi dan tag akun

Agen: Codex (worker write, tanpa delegasi) · Branch: `agent/2c-penugasan` · Tanggal: 2026-11-17
Baseline aktual: `aea18c88d7190751883e757cca637825862aa1cb`; brief menyebut `82a9929`.
Status: **PARTIAL / TESTED UNIT** · Produksi: **NO-GO**.

## Ringkasan
API penugasan event, divisi dan tag berjalan melalui evaluator yang ada, di balik `ABC_MSA_AUTHZ=1`, `ABC_MSA_AUTHZ_M3=1`, namespace `test-*`, dan gerbang fondasi Stage 8. Mutasi memeriksa revisi, konfirmasi, alasan, receipt idempoten, audit sebelum/sesudah, relasi otoritatif dan pemeriksaan ulang izin sebelum menulis. Tidak ada UI, dependensi baru, commit, merge atau push.

## Perubahan
- `backend/msa-assignments.mjs`: katalog event/program, pratinjau dampak dan batas, kandidat aman maksimal 20, penugasan PIC/tim/divisi, perubahan periode/divisi, akhiri/cabut, daftar status dan jumlah UID tim aktif. Kueri dibatasi 200 dengan galat 409. Penerima harus aktif, terverifikasi, penyedia Auth aktif dan mempunyai sumber organisasi/program yang valid. Batas event adalah event + 7 hari, dipotong masa sumber langsung pemberi; ID sumber dan UID pemberi disimpan. Hak dari penugasan tidak dapat didelegasikan lagi.
- `backend/msa-tags.mjs`: katalog berwarna palet tetap, tingkat pemasangan `superadmin|manager|supervisor`, mutasi katalog hanya Superadmin, pemasangan/lepas berizin dan terikat revisi akun, larangan diri sendiri/lintas organisasi, seed fulltimer idempoten. Tag tidak memberi izin. Supervisor/pengelola membaca katalog untuk memilih tag; kemampuan mendefinisikan tetap hanya Superadmin.
- `backend/msa-authz.mjs`: paket event-team/event-division mempunyai `team:read`; supervisor/pengelola memegang izin itu agar delegasi subset valid. Divisi mensyaratkan kategori staff/supervisor/leader dan tag fulltimer aktif. Superadmin absolut tetap mengikuti K1; aturan ini tidak membatasi Superadmin. Fixture custom lama tidak lagi menambahkan `team:read` dua kali.
- `backend/msa-authz-store.mjs`: tag aktor dibaca dari `msaAccountTags` dan katalog aktif, dibatasi organisasi, revisi akun dan revisi dokumen. Array tag dari request atau `msaAccounts.tags` tidak dipercaya.
- `backend/msa-route.mjs`, `backend/msa-auth.mjs`: rute dan pemasangan service lazy. Dispatch menggunakan listener Stage 9 yang sudah memanggil `partnersRoute`; tidak mengubah server root.
- `backend/msa-access.mjs`: modul `{href:'/msa-assignments.html',label:'Penugasan'}` pada profil organisasi yang berizin, termasuk supervisor bercakupan program. Profil portal sudah menyertakan modul organisasi ini; `msa-portal-session.mjs` tidak perlu diubah.
- Tes unit/evaluator/store, tes HTTP emulator baru, opsi runner `--assignments`.

## Kontrak yang berubah
Prefiks seluruh endpoint: `/api/stage9a/organizations/:organizationId`.

| Metode dan path | Isi/hasil |
|---|---|
| GET `/assignments/catalog?programId=...` | `programs[{id,name}]`, `events[{id,name,programId,startAt}]`; `programId` opsional, diperlukan untuk supervisor yang hanya memegang cakupan program |
| POST `/assignments/preview` | Isi `{uid,type,resourceId,validFrom?,validUntil?,divisionId?}`; hasil `{validFrom,maxValidUntil,limitText,impact:string[]}`. Penerima/paket tidak valid menghasilkan galat server beserta alasan |
| GET `/assignments/candidates?q=...&resourceType=...&resourceId=...` | `q` minimal 2 karakter; jenis/sumber opsional (default organisasi); `accounts[{uid,displayName,username,accountRevision}]` maksimal 20, hanya penerima yang memenuhi syarat |
| GET `/assignments?resourceType=event|program&resourceId=...` | `assignments` dengan statusLabel Aktif/Berakhir/Dicabut/Perlu ditugaskan ulang; `teamSize` menghitung UID event aktif yang unik. `assignments:manage`, atau `team:read` khusus event itu |
| POST `/assignments/:assignmentId` | Kontrol mutasi + field preview + `status?:active|ended|revoked`; ganti tim/divisi mempertahankan assignment ID. UID dan sumber daya tidak dapat dipindah; penerima/sumber daya baru memakai assignment baru |
| GET `/assignments/mentors` | Kelompok, Mentor tetap dari `defaultMentorAt`, tanggal efektif dan riwayat sumber asli; `canChange:false` |
| POST `/assignments/mentors` | Pemeriksaan izin lalu 503; belum ada adapter mutasi Mentor aman |
| GET `/divisions?programId=...` | Divisi, `canManage`, `notice`; baca oleh pengelola penugasan atau pengelola divisi |
| POST `/divisions/:divisionId` | Kontrol mutasi + `{programId:null|string,label,order,status:active|archived}`; program divisi tidak dapat dipindah |
| GET `/tags` | Katalog tag + `canAssign` per tag + `canDefine`; seed fulltimer jika belum ada |
| POST `/tags/:tagId` | Kontrol mutasi + `{label,color,description?,assignableBy,order,status}`; warna `blue|yellow|black|red|outline` |
| GET `/account-tags/:uid` | `{account:{uid,accountRevision},tags:[{id,tagId,status,accountRevision,revision}]}` |
| POST `/account-tags/:uid/:tagId` | Kontrol mutasi + `{status:active|revoked,accountRevision}`; pemasangan lintas organisasi memakai dokumen berbeda |

Kontrol mutasi tetap `{requestId:UUIDv4,expectedRevision:number,reason:string,confirmed:true}`. Revisi awal 0; sukses `{updated:true,id,revision}`. Parameter duplikat/tidak dikenal ditolak; hapus tidak disediakan. Autentikasi, pemeriksaan Origin dan batas badan JSON mengikuti rute Stage 9 yang ada. Flag mati/service tidak dipasang menghasilkan 503.

Dokumen baru: `msaDivisions`, `msaTags`, `msaAccountTags`, `msaAssignmentReceipts`, `msaAssignmentAudit`; penugasan tetap `msaAssignments` dengan bentuk ADR (ditambah salinan `organizationId`, `scope`, ikatan revisi, sumber pemberi). Daftar membaca `resource.organizationId` agar dokumen ADR tanpa salinan top-level tetap terbaca. Tag akun memakai ID hash `[organizationId,uid,tagId]` agar cakupan organisasi tidak bertabrakan. Audit perubahan memuat sebelum/sesudah; arsip/cabut tidak menghapus riwayat.

## Batas implementasi
1. **Mentor:** `assignments.js` menyediakan mutator model lokal/in-memory, bukan adapter Firestore dengan transaksi dan otorisasi server. Repository backend menyediakan pembacaan. Sesuai pengecualian brief, tidak dibuat jalur kedua atau salinan Mentor. Tes HTTP ADR §8 #2 hanya disiapkan untuk pembacaan dan penolakan aman; skenario sukses supervisor mengganti Mentor **belum tercapai**.
2. **PIC program:** brief tidak menentukan paket izin/batas jenis. Implementasi konservatif memakai `programs:read` saja dan mewajibkan `msaCorePrograms.validUntil` otoritatif; tanpa itu 409. Pemuat/evaluator tidak memberi hak edit event atau mengelola penugasan. Supervisor bawaan masih membutuhkan sumber langsung `programs:read` tambahan agar memenuhi subset. API program lama tidak menulis `validUntil`, sehingga integrator perlu keputusan kebijakan dan penyesuaian lingkup sebelum fitur ini siap dipakai. Pertanyaan keputusan telah diajukan; tidak ada jawaban diterima saat laporan ditulis.

## Verifikasi aktual
- `node --test --test-concurrency=1 tests/msa-assignments.test.mjs tests/msa-authz.test.mjs tests/msa-authz-store.test.mjs tests/msa-partners.test.mjs tests/msa-core.test.mjs tests/msa-events.test.mjs tests/msa-calendar.test.mjs tests/msa-scheduling.test.mjs tests/msa-access.test.mjs tests/msa-authz-migrate.test.mjs`: **90/90 PASS**. Termasuk HTTP listener dengan store fiktif, batas delegasi, subset/tingkat kedua, kandidat tidak memenuhi syarat, pemberi dicabut, batas event, pratinjau server, divisi/tag, stale revision, replay, flag dan profil program.
- `npm.cmd run check`: **278 JS/MJS PASS** (sintaks dan impor lokal).
- `git diff --check` seluruh perubahan terpantau serta pemeriksaan terarah path 2C: PASS. Berkas baru dibaca langsung; belum di-stage.
- `npm.cmd test`: **FAIL**. Kegagalan pada tes hook/koordinasi (`agent-collab`, `collab-hooks`, `workspace-lock`) dan `local-demo` (dependensi belum lengkap). Konfigurasi agen/hook sudah berubah pada baseline worktree dan tidak diperbaiki dalam tugas ini; tidak diklaim seluruh kegagalan sebagai regresi atau bug historis tanpa pembandingan baseline.
- Percobaan `node tests/stage3.mjs` dengan `--assignments`, `--partners`, `--authz`, `--stage8`, `--stage9a`, `--stage9b1`, `--stage9b2`: semuanya **BERHENTI DI PRASYARAT**, pesan dependensi proyek belum lengkap. `node_modules/firebase-admin` dan `node_modules/firebase-tools` tidak tersedia di worktree. Tidak memasang dependensi atau mengubah runner untuk melewati gerbang.
- Tes emulator baru berisi tiga skenario HTTP; **belum dieksekusi pada emulator**. Browser, perangkat fisik dan konkurensi Firestore nyata belum diuji.

## Kebutuhan integrasi (UI 2C)
- UI M3A/M3B/M3D/M3E/M3F menggunakan endpoint di atas; teks dampak/batas diambil dari respons server. Jangan menampilkan mutasi Mentor sebagai tersedia atau menyatakan PIC program siap sebelum kebijakannya diputuskan.
- Semua label status dan jumlah tim datang dari server. Tag/divisi menggunakan halaman Penugasan yang sama; halaman UI belum dibuat dalam tugas ini.
- Tidak mengubah `sw.js`, server root, rules, `package.json`, `PROJECT_STATUS.md` atau konfigurasi agen. Pendaftaran aset halaman/cache menjadi tugas integrator UI saat halaman dibuat.
- Usulan baris status: “2C API event/divisi/tag diuji unit; mutasi Mentor dan kebijakan PIC program belum selesai; emulator terhalang dependensi.”
- Setelah dependensi worktree disediakan oleh operator, jalankan runner di atas dan selesaikan kebijakan PIC program/adapter Mentor. Jangan menyamakan tes HTTP in-memory dengan integrasi emulator.

## Serah terima
- Penulis: Codex worker; hasil diserahkan ke orkestrator/pengguna untuk integrasi, tanpa commit/merge/push atau delegasi.
- Lingkup ditulis: tujuh berkas backend (`msa-assignments`, `msa-tags`, `msa-route`, `msa-auth`, `msa-authz`, `msa-authz-store`, `msa-access`), lima berkas tes (`msa-assignments`, `msa-authz`, `msa-authz-store`, emulator `msa-assignments`, `stage3`) dan laporan ini.
- Perubahan awal dipertahankan: `.agents/bin/delegate.mjs`, `.agents/hooks.json`, `.agents/hooks/{collab-guard,policy,workspace-lock}.mjs`, `.agents/skills/beads/{SKILL.md,agents/openai.yaml}`, `.agents/skills/no-ai-slop/{SKILL.md,eval.md}`, `.codex/config.toml`.
- Tidak ada proses pengujian yang sengaja ditinggalkan; penerima membaca ulang status, diff, berkas baru untracked dan isi terkini sebelum menyunting.

## Usulan commit (setelah peninjauan/integrasi yang disetujui)
Summary: `feat(assignments): add scoped assignment, division and tag APIs`

Description:
- Add revision-bound event assignments, server previews, safe candidates and audits.
- Enforce scoped tag tiers and fulltimer division management through authorization.
- Add focused tests and an assignments emulator runner; document mentor/program gaps.
