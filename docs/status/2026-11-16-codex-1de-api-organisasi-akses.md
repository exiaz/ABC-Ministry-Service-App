# 1D/1E — API organisasi dan akses efektif

Agen: Codex, worker `1de-api` · Branch: `agent/1de-api` · Baseline: `46f275785c2d3b42d2d4148676004484950b450d` · Tanggal: 2026-11-16

Status: **PARTIAL / BLOCKED pada wiring aplikasi**. Service dan HTTP dengan stub telah diuji; belum terpasang ke autentikasi aplikasi. Produksi: NO-GO.

**Pembaruan 1de-wire (2026-11-16): wiring sudah IMPLEMENTED / UNIT TESTED; emulator/browser masih NOT VERIFIED.** Status dan blocker wiring di atas merupakan catatan pekerjaan awal. Lihat addendum di akhir untuk hasil terbaru; penerimaan aplikasi tetap menunggu integrator.

## Perubahan

- `backend/msa-access.mjs` (baru): service baca-saja, pencarian username/nama (minimal 2 karakter, maksimal 20 hasil, filter kategori), profil organisasi, label penugasan PIC legacy dan inspektor seluruh 36 izin (24 aktif, 12 planned). Hasil pencarian hanya `uid`, `username`, `displayName`, `category`; tanpa email, telepon atau profil anak. Query pilot dibatasi 200; overflow ditolak 409, bukan dipotong diam-diam.
- Snapshot menggunakan `loadSnapshot` dan `mapLegacy` yang sudah ada, dalam transaksi pemanggil dengan satu nilai waktu per transaksi. Input membership dan grant event tetap terpisah seperti penegakan M2; akses event tetap mensyaratkan `organization:read`. Tidak ada cache, koleksi baru, atau penulisan data.
- Pemeriksaan akun/identitas/revisi memakai `core.authority.subject`; provider diperiksa melalui Auth. Gate inspektor memakai `accounts.authorizeManager` yang sudah ada, lalu bridge virtual khusus `system:access:inspect` dengan revisi akun/identitas aktual. Bridge tidak memberi Superadmin A1 hak Stage 8/9 tambahan.
- `backend/msa-authz.mjs`: ekspor diagnostik kecil `explainSources`, menggunakan evaluator dan predicate cakupan/delegasi yang sama. Isi `evaluate`, katalog dan peran tidak diubah: `system:access:inspect` ternyata sudah aktif dan ada pada `platform-superadmin` sejak baseline.
- `backend/msa-portal-session.mjs`: bentuk profil bersyarat, dua rute baca inspektor, validasi header konteks sebelum dispatch serta kode galat pencabutan.
- `tests/msa-access.test.mjs` (baru): 6 tes dengan transaksi dalam memori dan server HTTP loopback. Isolasi organisasi/penugasan, Superadmin/non-Superadmin, pencabutan tanpa cache, flag/namespace, respons login/sesi, whitelist data pencarian, penolakan HTTP tanpa data target, provider nonaktif, akun suspended, satu transaksi/jam, katalog lengkap, paritas authority Stage 8/9 dan alasan manusia.
- `tests/msa-authz.test.mjs`: 1 tes tambahan untuk izin inspeksi platform yang sudah tersedia. Tes browser/stage3 dan loader tidak perlu diubah untuk pekerjaan ini.

## Kontrak yang berubah

- Flag mati: sesi tetap `{uid,username,role,modules,expiresAt}` seperti sebelumnya.
- Flag `ABC_MSA_AUTHZ=1` **dan** namespace `test-*`: sesi/login menjadi `{uid,username,organizations,modules,expiresAt}`, dengan `role:'superadmin'` hanya untuk Superadmin. Organisasi berisi `{id,name,status,modules:[{href,label}],assignments:[{label,until}]}`; `until` ISO UTC. Non-Superadmin tidak menerima `role`, role ID atau daftar permission. `modules` global dihitung dengan probe lama tanpa perubahan. Modul organisasi sekarang meliputi core/events sesuai hasil evaluator dan inspektor bagi Superadmin; modul pengelolaan global tetap di `modules` global.
- `GET /api/portal/access/accounts?q=...&category=...` → `{accounts:[{uid,username,displayName,category}]}`.
- `GET /api/portal/access/accounts/:uid/organizations/:orgId` → `{account,organization:{id,name},superadmin,complete:true,permissions:[{code,name,category,decision,reasons:[{kind,text}]}]}`. `complete` berarti seluruh katalog, bukan klaim implementasi koleksi M3. Akun tidak aktif dapat diperiksa dan seluruh keputusan ditolak. Akun/organisasi tidak ditemukan: 404 setelah gate inspektor.
- Klien mengirim **header `X-MSA-Organization: <id>`** pada permintaan dispatch. Header opsional untuk kompatibilitas klien lama. ID diperiksa terhadap daftar terkini; bukan sumber izin dan tidak mengganti pemeriksaan otorisasi modul/rute tujuan. Cabutan → HTTP 403 `{error:'Akses ke organisasi ini berakhir.',code:'organization-revoked'}`. Penolakan non-Superadmin pada endpoint inspektor tidak membawa data akun/organisasi/izin.
- Semua data organisasi berasal dari `msaCoreOrganizations`; tidak menyatukan registry A1 `msaOrganizations` secara spekulatif. `assignments` hanya PIC event legacy yang lolos adapter dan evaluasi pada resource event otoritatif, di organisasi yang ditampilkan.
- Alasan restricted/expired/revision/delegation/category/planned tersedia di formatter dan diuji dengan fixture evaluator; API saat ini memuat sumber legacy M2 saja. Koleksi restriction/grant/assignment model baru belum dibaca karena M3 belum dipasang.

## Kebutuhan integrasi

**Blocker wajib diselesaikan sebelum mengaktifkan flag di portal:** `createPortalSessions(authentication)` tidak memiliki `db`, `root`, `auth` atau closure validator. Semua itu tersedia di `backend/msa-auth.mjs`, yang tidak termasuk izin tulis worker. `admin-server.mjs` juga hanya menerima objek autentikasi, sehingga penambahan registrasi di sana saja tidak cukup. Permintaan perluasan lingkup kecil telah diajukan melalui pertanyaan asinkron; belum ada jawaban saat laporan ini ditulis. Tidak mengubah file di luar lingkup untuk memaksakan pemasangan.

Integrator yang diberi izin perlu mengimpor factory dan memasangnya setelah `api.core`/`api.events` terbentuk, memakai dependency yang sudah tersedia:

```js
import {createMsaAccess} from './msa-access.mjs';
// Inside createMsaAuthentication, after core/events initialization:
if(api.core&&process.env.ABC_MSA_AUTHZ==='1'&&root.id.startsWith('test-'))
  api.access=createMsaAccess({db,root,auth,core:api.core,accounts,assertLocal,now,events:!!api.events,calendar:!!api.calendar});
```

Snippet ini **belum diterapkan atau diuji** lewat entrypoint autentikasi nyata; integrator harus memeriksa import cycle dan menjalankan ulang tes. Tanpa wiring, login/sesi portal dengan AUTHZ=1 menolak tertutup 503 `Konteks organisasi belum tersedia.`; flag mati tetap memakai jalur lama. Ini bukan hasil yang siap diterima untuk 1D/1E penuh.

- UI M1: `msa-session.js` dan `msa-portal.js` perlu memakai `organizations`, mengirim header konteks, menangani `organization-revoked`, dan tidak mengandalkan `profile.role` bagi non-Superadmin. Tidak mengubah klien Admin `msa-accounts.js`/`msa-devices.js`.
- Halaman `/msa-access.html` belum ada (tugas UI); modul inspektor organisasi menyiapkan href tersebut. Integrator UI perlu mendaftarkan aset baru dan cache bila diperlukan. Worker ini tidak mengubah `server.mjs`, `admin-server.mjs`, `sw.js`, package.json atau konfigurasi agen.
- Batas transisi penting: `superadmin:true` mencerminkan authority pengelola A1/legacy. Keputusan Stage 8/9 tetap memakai sumber eksplisit M2; **bukan** seluruh izin otomatis allowed. UI belum boleh mengklaim "Superadmin absolut; pembatasan tidak berlaku" berdasarkan field itu saja. Penyelarasan Superadmin absolut memerlukan pemasangan authority model baru di luar tugas ini; planned tetap denied.
- Usulan indeks PROJECT_STATUS: service 1D/1E dan tes stub/HTTP tersedia, integrasi autentikasi dan penerimaan emulator masih BLOCKED. Jangan mencatatnya sebagai fitur aplikasi yang telah berfungsi.

## Verifikasi aktual

| Perintah | AUTHZ | Hasil |
|---|---|---|
| `node --test tests/msa-authz.test.mjs tests/msa-authz-store.test.mjs tests/msa-access.test.mjs` | tidak disetel | 41/41 lulus, 0 gagal/skip, exit 0 pada rerun terakhir |
| Perintah unit yang sama | `1` | 41/41 lulus, 0 gagal/skip, exit 0; dijalankan sebelum penambahan assertion provider terakhir, yang kemudian tercakup run unit tanpa flag dan full suite flag 1 |
| `npm.cmd run check` | tidak disetel | 264 JS/MJS lulus sintaks/import, exit 0 |
| `npm.cmd run check` | `1` | 264 JS/MJS lulus sintaks/import, exit 0 |
| `npm.cmd test` | tidak disetel | 367 tes: 361 lulus, 6 gagal, exit 1; run sebelum tes HTTP keenam ditambahkan |
| `npm.cmd test` | `1` | rerun terakhir 368 tes: 361 lulus, 7 gagal, exit 1; run sebelumnya gagal 6 tes |
| `npm.cmd run test:stage8` | tidak disetel | gagal prasyarat dependensi, 0 tes emulator, runner exit 1 |
| `npm.cmd run test:stage9a` | tidak disetel | sama |
| `npm.cmd run test:stage9b1` | tidak disetel | sama |
| `npm.cmd run test:stage9b2` | tidak disetel | sama |
| `npm.cmd run test:stage8` | `1` | gagal prasyarat dependensi, 0 tes emulator, runner exit 1 |
| `npm.cmd run test:stage9a` | `1` | sama |
| `npm.cmd run test:stage9b1` | `1` | sama |
| `npm.cmd run test:stage9b2` | `1` | sama |
| `git diff --check -- <berkas tracked tugas>` | — | lulus; berkas baru juga diperiksa whitespace secara terpisah sebelum serah terima |

Delapan run Stage menampilkan `Dependensi proyek belum lengkap. Minta operator menjalankan npm.cmd ci di folder proyek, lalu coba lagi.` `node_modules` tidak ada. Tidak memasang dependensi atau mengambilnya dari workspace lain; Java/Chrome/cache emulator belum diverifikasi lewat runner. Run Stage digabung dalam satu shell, tetapi setiap proses runner melaporkan FAIL; exit shell keseluruhan mengikuti perintah unit terakhir yang lulus.

Kegagalan full suite, tanpa mengubah tes di luar lingkup:

- `tests/collab-guard.test.mjs:28,51,62`: keluaran/keputusan hook berbeda di lingkungan worker terdelegasi (mengandung pesan worker, bukan `Workspace bersama: OK`; satu baca mendapat deny).
- `tests/local-demo.test.mjs:32` dan `tests/stage3-launcher.test.mjs:66`: pemeriksaan berhenti pada dependensi, sebelum pesan port/JDK yang diharapkan assertion.
- `tests/workspace-lock.test.mjs:122`: lifecycle native menerima keluaran worker atau akses direktori temporary ditolak.
- Tambahan pada rerun flag 1: `tests/local-msa-setup.test.mjs:36` (`Actual Windows native password dialog...`) gagal; tes yang sama lulus pada run sebelumnya. Belum didiagnosis, tidak mengklaim regresi produk atau pasti baseline.

Semua tes access/authz dalam full suite lulus. Tidak menjalankan checkout baseline terpisah. Unit HTTP memakai stub autentikasi dan store memori; bukan bukti Firestore/browser nyata. Skill Karpathy dibaca; skill Codebase Memory tidak dapat dibaca karena permission. Coverage/search indeks tersedia best-effort, lalu sumber aktual dibaca. `rg` tidak tersedia; pencarian memakai PowerShell. Pencarian registry memori tidak menemukan catatan authz yang relevan.

## Risiko dan sisa

- **NO-GO penerimaan aplikasi** sampai wiring dan tes emulator/browser berhasil. Flag hidup saat wiring belum ada membuat login/sesi portal 503; jangan mengaktifkannya pada portal pengguna.
- Tidak ada pembacaan koleksi M3, migrasi, mutasi pemberian/peran, step-up, penjaga Superadmin bersama atau pembatasan laju pencarian akun. Batas 200 baris/20 hasil bukan rate limiter.
- Inspektor mengevaluasi resource organisasi; penugasan untuk satu event tidak disajikan seolah-olah memberi izin untuk seluruh organisasi. Detail akses per event/program/lokasi memerlukan resource konkret pada pekerjaan berikutnya.
- Snapshot transaksi menjaga konsistensi dokumen Firestore; pemeriksaan provider tetap API Auth di luar transaksi Firestore sebagaimana pola authority yang tersedia. Pengujian race Firestore nyata belum dilakukan.
- Keputusan flag ganda AUTHZ + `test-*` mengikuti brief; penerapan di luar emulator memerlukan peninjauan pengguna.

## Serah terima

- Worker selesai menyiapkan perubahan dalam lingkup; **integrasi belum selesai**, menunggu izin wiring atau tindakan integrator. Tidak delegasi, commit, merge, push, deploy, instalasi atau perubahan konfigurasi agen.
- Scope hasil: `backend/msa-access.mjs`, `backend/msa-portal-session.mjs`, `backend/msa-authz.mjs`, `tests/msa-access.test.mjs`, `tests/msa-authz.test.mjs`, laporan ini. File baru tidak muncul pada diff tracked; baca isinya juga.
- Perubahan awal yang dipertahankan: `.agents/bin/delegate.mjs`, `.agents/hooks.json`, `.agents/hooks/workspace-lock.mjs`, `.agents/skills/beads/SKILL.md`, `.agents/skills/beads/agents/openai.yaml`, `.agents/skills/no-ai-slop/SKILL.md`, `.agents/skills/no-ai-slop/eval.md`, `.codex/config.toml`.
- Setelah wiring diizinkan/dipasang, integrator menjalankan unit/check/full suite dan delapan perintah Stage di atas, lalu tes browser portal pada kedua flag. Siapkan dependensi sesuai lockfile melalui operator; tidak ada klaim emulator lulus dari worker ini.
- Penerima membaca Kontrak yang berubah, Kebutuhan integrasi, Serah terima, status/diff dan isi terbaru sebelum menulis. Branch/baseline dipertahankan.

## Usulan commit

Summary: `feat(access): add read-only organization and access inspection`

Description:
- Add transactional legacy access inspection and organization profiles.
- Gate portal contracts and cover authorization parity with stub HTTP tests.
- Document pending authentication wiring and blocked emulator validation.

## Addendum 1de-wire — pemasangan autentikasi (2026-11-16)

Worker: Codex `1de-wire`, branch `agent/1de-wire`, baseline `c0989476bca8867ac807f0d95b01ce2b1c990844`. Pengguna memperluas izin ke `backend/msa-auth.mjs`. Root kerja eksplisit: `D:\Work\ABC Ministry Service App\abc-msa-wt\1de-wire`.

### Status dan perubahan terbaru

- **IMPLEMENTED / UNIT TESTED:** `api.access` terpasang setelah inisialisasi core/events/calendar, hanya jika `api.core` tersedia, `ABC_MSA_AUTHZ==='1'` dan `root.id` berawalan `test-`. Flag mati tidak menambah properti `access` dan tidak memuat modul access baru. Flag tetap diperiksa ulang oleh layanan saat dipanggil.
- Snippet impor statis semula terbukti menimbulkan cycle `msa-core → msa-accounts → admin-accounts → admin-auth → msa-auth → msa-access → msa-authz → msa-core`, dengan `ReferenceError: Cannot access 'coreRoles' before initialization`. Wiring final memakai dynamic import saat metode access pertama dipanggil, dengan satu instance layanan per factory autentikasi. Factory autentikasi tetap sinkron. Tidak mengubah evaluator, katalog, keputusan izin, atau modul existing.
- `tests/msa-access.test.mjs`: satu tes entrypoint factory nyata dengan store memori, provider fiktif dan authority akun A1 nyata. Memeriksa profile/search/inspect/context, modul dengan/tanpa events, gate lokal, flag mati, core tidak tersedia, namespace non-test dan recheck setelah flag/namespace berubah. Fixture menambahkan `roles` sesuai kontrak A1.
- Berkas perubahan lanjutan hanya `backend/msa-auth.mjs`, `tests/msa-access.test.mjs`, laporan ini. `backend/msa-access.mjs` dan `backend/msa-portal-session.mjs` tidak perlu diubah. Tidak menambah dependensi atau tes emulator yang belum dapat dijalankan.

### Kontrak yang berubah

Kontrak HTTP/profil yang didokumentasikan sebelumnya kini dapat dijangkau melalui `createMsaAuthentication().access`, bukan hanya layanan yang dipasang manual di stub. Bentuk respons, rute, header, kode `organization-revoked` dan probe modul global tidak berubah dalam lanjutan ini. `superadmin` tetap indikator authority A1/legacy yang ada; keputusan Stage 8/9 tetap bergantung pada sumber M2, dan izin planned tetap denied.

### Verifikasi aktual lanjutan

| Perintah | AUTHZ | Hasil langsung |
|---|---|---|
| `node --test tests/msa-authz.test.mjs tests/msa-authz-store.test.mjs tests/msa-access.test.mjs` | tidak disetel | 42/42 lulus, 0 gagal/skip, exit 0 |
| Perintah unit yang sama | `1` | 42/42 lulus, 0 gagal/skip, exit 0 |
| `npm.cmd run check` | tidak disetel | 264 JS/MJS lulus sintaks/import, exit 0 |
| `npm.cmd run check` | `1` | 264 JS/MJS lulus sintaks/import, exit 0 |
| `node --input-type=module -e "await import('./backend/msa-core.mjs'); console.log('core entry import OK')"` | tidak disetel | lulus, exit 0 |
| Perintah impor terpisah yang sama untuk `backend/msa-auth.mjs` dan `backend/admin-auth.mjs` | tidak disetel | keduanya lulus, masing-masing exit 0 |
| `git diff --check` | — | lulus, exit 0; peringatan konversi LF/CRLF hanya pada perubahan konfigurasi awal |

Run unit pertama memakai snippet statis gagal dua tes: cycle pada entrypoint authz-store dan fixture wiring belum memiliki `roles`. Keduanya diperbaiki; tabel di atas adalah hasil final setelah koreksi, bukan hasil run pertama.

`Test-Path node_modules` menghasilkan `False`. Sesuai instruksi pengguna, tidak memasang/meminjam dependensi dan tidak mengulang delapan runner yang diketahui membutuhkan dependensi. Tidak menjalankan emulator/browser/full suite pada lanjutan ini; kegagalan full suite pada bagian historis belum dievaluasi ulang. Tes unit entrypoint menggunakan store memori, bukan bukti login provider/Firestore nyata. Pembacaan skill Codebase Memory ditolak permission; sumber terkait diperiksa langsung. Karpathy dibaca. Pencarian registry memori tidak menemukan catatan relevan.

### Kebutuhan integrasi

Blocker izin/wiring pada laporan awal telah selesai. Setelah dependensi tersedia melalui operator, integrator perlu menjalankan urutan berikut pada workspace integrasi, masing-masing harus lulus (berhenti dan periksa jika gagal):

```powershell
Remove-Item Env:ABC_MSA_AUTHZ -ErrorAction SilentlyContinue
npm.cmd run test:stage8
npm.cmd run test:stage9a
npm.cmd run test:stage9b1
npm.cmd run test:stage9b2
npm.cmd run test:msa-a2-3
$env:ABC_MSA_AUTHZ='1'
npm.cmd run test:stage8
npm.cmd run test:stage9a
npm.cmd run test:stage9b1
npm.cmd run test:stage9b2
npm.cmd run test:msa-a2-3
Remove-Item Env:ABC_MSA_AUTHZ
```

`test:msa-a2-3` mencakup runner Chrome portal login/navigasi/kedaluwarsa yang ada. Integrator juga perlu membuktikan login/sesi dengan **Stage 8 aktif** (beserta prasyarat A2.2), namespace `test-*`, akun fiktif dan port terisolasi pada kedua flag: `POST /api/portal/login`, simpan cookie HttpOnly, lalu `GET /api/portal/session`, header `X-MSA-Portal: 1` dan Origin lokal sesuai server. Flag mati harus tetap `{uid,username,role,modules,expiresAt}`; flag hidup harus mengembalikan organisasi dan menghilangkan role non-Superadmin. Uji kedua rute inspektor sebagai Superadmin/non-Superadmin dan dispatch dengan organisasi yang dicabut. Ini daftar pemeriksaan integrator, **belum dijalankan** worker.

Kebutuhan UI M1 dan keterbatasan M3/step-up/penjaga bersama/rate limiter tetap seperti laporan awal; tidak menyentuh UI, server, rules atau konfigurasi agen. Aset `/msa-access.html` masih pekerjaan UI terpisah.

### Serah terima

Worker menyelesaikan wiring dan verifikasi unit/check; penerimaan emulator/browser **belum selesai**, produksi tetap NO-GO. Tidak delegasi, commit, merge, push, deploy atau instalasi. Perubahan lokal awal pada `.agents/` dan `.codex/config.toml` dipertahankan, termasuk `collab-guard.mjs` dan `policy.mjs` yang ada saat awal lanjutan. Integrator membaca addendum ini dan diff terbaru sebelum menyunting; tidak perlu memasang ulang snippet statis dari bagian historis.

Usulan commit lanjutan:

Summary: `feat(access): wire gated access service into authentication`

Description:
- Lazily wire the access service after core and event initialization.
- Cover factory wiring and disabled gates with in-memory tests.
- Record import-cycle resolution and pending emulator validation.
