# 1C — Inti otorisasi MSA dan adapter baca M1

Agen: Codex · Branch: development · Basis: `04a2fb7b5ea94e4bf86a9446b70920babc8e397d` · Tanggal: 2026-11-15
Status: IMPLEMENTED (lingkup inti murni M0 + adapter M1 pada brief 1C) · Produksi: NO-GO

## Ringkasan

Menambahkan evaluator izin tanpa HTTP, akses database, jam internal, cache atau mutasi penyimpanan. Empat berkas baru sesuai `docs/msa-plan/prompts/1C-codex-msa-authz.md`; tidak memasang evaluator ke aplikasi yang berjalan. ADR-001 bagian 12 menjadi acuan, dengan pemetaan konservatif ketika uraian migrasi tidak sama dengan perilaku kode lama.

## Perubahan

- `backend/msa-authz.mjs`: katalog beku active/planned, peran sistem, validator peran custom, metadata empat jenis penugasan, evaluasi cakupan/revisi/pembatasan, validator pemberian/penugasan, penjaga Superadmin, pemeriksaan restore, sidik jari dan pemeriksaan step-up, serta adapter Stage 8/9 dan A1.
- `tests/fixtures/msa-authz.mjs`: snapshot akun, sumber daya, grant dan penugasan fiktif. Bentuk grant Stage 9 mengikuti fixture repositori: body tidak memiliki `id`; ID virtual diturunkan dari kunci dokumen `coreMembershipId(organizationId, uid)`.
- `tests/msa-authz.test.mjs`: 28 tes; pembandingan M1 menjalankan fungsi lama `core.authority.member`, `events.authority.access` dan `accounts.access` dengan transaksi baca dalam memori, bukan menyalin aturan pemeriksaan lama ke assertion.
- Laporan ini: kontrak pemanggil dan serah terima. Tidak ada dependensi, flag server atau perubahan berkas lama.

## Kontrak yang berubah

Tidak ada perubahan kontrak aplikasi: rute, response HTTP, UI, service worker, data tersimpan dan model absensi tetap memakai implementasi lama. Ekspor baru hanya dapat dipakai lewat import modul; belum ada konsumen aplikasi.

### Ekspor

| Ekspor | Kontrak |
|---|---|
| `permissionCatalog` | Peta izin ke `{status, allowedScopes}`, dibekukan rekursif. Wildcard inventory/finance hanya placeholder planned; bukan izin aksi produksi. |
| `systemRoles` | Sembilan peran sistem; label boleh berubah, ID/paket/cakupan sistem dilindungi. Izin planned tidak dimasukkan ke seed peran. |
| `assignmentTypes` | event-pic, event-team, mentor dan inventory-custodian; metadata paket dan batas waktu. |
| `validateRole(role)` | `{allowed, reasons[]}`; ID custom 3–48 karakter, katalog aktif, scope dikenal, status active/archived. `base: true` menandai peran Anggota dan wajib berizin kosong karena izin portal pribadi belum memiliki entri katalog. Pemanggil wajib mempertahankan penanda dasar saat menyunting peran. |
| `evaluate(input)` | Keputusan murni dari snapshot saat ini; tidak memuat atau menyimpan data. |
| `checkGrantChange(input)` | Memeriksa kewenangan `system:roles:manage`, bentuk change dan binding target; bukan transaksi mutasi lengkap. |
| `checkAssignment(input)` | Memeriksa paket aktif, relasi, batas jenis/pemberi, asal kewenangan dan delegasi satu tingkat. |
| `checkSuperadminGuard(activeSources, change)` | Menghitung UID aktif tersisa dari sumber model `a1` dan `new`, termasuk removeSourceIds/deactivateUids yang diajukan. |
| `checkRestore(currentAuth, document)` | Memeriksa izin saat ini dan relasi dokumen, menolak sumber izin termasuk field bersarang. PIC lama hanya nilai, bukan grant. Event terbit tetap membutuhkan izin publikasi. |
| `operationFingerprint(operation, value)` | SHA-256 atas nama operasi dan JSON kanonik; urutan key objek diabaikan, urutan array dipertahankan. Menolak JSON lossy dan field password, termasuk yang bersarang. |
| `checkStepUp(token, request)` | Mengikat sesi, UID, operasi, isi, issuedAt/expiresAt dan penanda consumed eksplisit; maksimal 120.000 ms. Tidak menerbitkan token atau memverifikasi password. |
| `mapLegacy(input)` | Menghasilkan `{grants, assignments, roles, eligibilities, legacyRoles}` dengan saklar koleksi eksplisit; tanpa penulisan atau perubahan input. |
| `evaluateLegacyAccess(input, role)` | Mempertahankan kontrak pemeriksaan peran operasional A1, terpisah dari izin teknis Stage 8/9. Memeriksa registry organisasi/program/event A1 juga untuk sumber Superadmin lama. |

### Bentuk snapshot untuk M2

- Waktu berupa angka epoch milidetik, disediakan sekali oleh transaksi. Tidak menerima tanggal string atau Timestamp Firestore langsung.
- `actor`: uid, status `active`, identityVerified, providerActive, accountRevision, identityRevision, sessionRevision, category dan recoveryLock bila ada. Revisi positif; sessionRevision harus sama dengan accountRevision. Kategori privat hanya `staff`, `supervisor`, `leader`; Superadmin baru tetap absolut. Nama peran `org-owner`/`org-manager` bukan nilai kategori.
- `target` dan akun pada snapshot grantor/penjaga memakai data akun yang sama, tetapi tidak perlu sesi login. Penjaga tidak boleh mensyaratkan Superadmin lain sedang online.
- Semua grant/assignment/restriction baru harus memuat id, uid, status, revision, accountRevision, identityRevision, validFrom dan validUntil bila diperlukan. Revisi penerima harus sama dengan akun terkini.
- `resource` berisi type, id, organizationId dan dokumen leluhur otoritatif: organization; program untuk program/event berprogram; event dengan programId dan startAt; location dengan ancestorIds; atau tuple group namespace/schoolId/groupId beserta legacySource aktif. Event tanpa program memakai programId `null`. Scope group harus lengkap dan terdapat di sumber legacy organisasi.
- `resource.previous` wajib dipasok M2 saat perubahan event/program agar pemeriksaan perpindahan organisasi dapat membandingkan nilai sebelumnya. Modul murni tidak dapat menemukan perpindahan historis bila pemanggil tidak memuat snapshot sebelumnya.
- Scope memakai `type`; organizationId untuk cakupan non-platform, programId/eventId/locationId sesuai jenis; group memakai namespace/schoolId/groupId; resource memakai resourceType/id. Salinan organisasi assignment wajib sama dengan resource otoritatif.
- Assignment menyimpan `authority: superadmin|delegated|legacy`, grantorUid dan grantorSourceIds untuk delegasi. Ini provenance tepercaya yang ditetapkan layanan mutasi, bukan field yang boleh ditentukan browser. `grantors` memuat akun dan sumber hak terkini; hak dari assignment selalu dikeluarkan saat menghitung hak pemberi.
- Validator baru tidak menggantikan validasi request, expectedRevision, requestId, alasan, receipt, audit atau verifikasi step-up. Semua tetap wajib di pemanggil transaksi M2. Penolakan berhak tinggi harus diaudit pemanggil.
- `checkSuperadminGuard` menerima sumber lama yang sudah dinormalisasi dari akun induk A1; revisi embedded grant A1 tidak diciptakan sebagai data tersimpan. Identitas sumber harus unik antar model. Semua jalur pencabutan/suspend wajib membaca dan menulis kunci bersama `msaSecurity/superadmins` serta menghitung ulang pada retry.
- `checkStepUp` membaca token yang telah dicari secara aman oleh pemanggil dan penanda consumed dari penyimpanan. Keputusan allowed tidak mengonsumsi token. Penerbitan acak, broker password, CSRF/Origin/header portal, limiter, redaksi dan konsumsi atomik tetap pekerjaan layanan M2.
- `mapLegacy` menerima memberships/organizations Stage 8, eventGrants Stage 9, accounts/legacyOrganizations A1 serta picEvents. Saklar: memberships, eventGrants, accounts, picEvents dan calendar; semua default mati. Event grants tetap memerlukan membership valid meskipun saklar keluaran membership mati. Adapter A1 harus membawa registry `msaOrganizations`, bukan menganggap registry Stage 8 setara.

## Pemetaan ADR bagian 12 ke tes

| Aturan | Tes aktual dan batas |
|---|---|
| 12.1 Tidak memperluas migrasi | `legacy switches ...`, `legacy PIC eligibility alone ...`, kedua `M1 parity ...`, dan `Stage 9 mapping parity ...`. Aktif/revoked, binding stale, membershipRevision, kunci membership salah, paket read tanpa edit, saklar calendar dan registry A1 diuji. |
| 12.2 Batas dan pencabutan delegasi | `delegation is bounded ...`, `delegation rejects ...`, `superadmin assignment ...`. Paket subset aktif, sumber pemberi tercatat, sumber hilang/revoked/revisi berubah, batas masa, rantai dan penugasan diri yang memperluas hak ditolak. Penugasan Superadmin independen dari pemberi. |
| 12.3 Revisi dan konsistensi | `principal validation ...`, `revocation and reactivation ...`, `time boundaries ...`, `concurrent assignment validation ...`. Snapshot kedua setelah revoke/expiry ditolak; tidak mengklaim transaksi Firestore sudah dipasang. |
| 12.4 Relasi otoritatif | `authoritative ancestry ...`, `legacy group scope ...`, `organization, program, event ...`. Salinan organisasi palsu, leluhur program/event tidak cocok, previous beda organisasi dan tuple legacy tidak lengkap ditolak. Loader transaksi belum dibuat. |
| 12.5 Penjaga bersama | `shared superadmin guard ...`, `serialized snapshot simulation ...`, `grant target, delegation grantor ...`. Kedua model dihitung; expiry/binding stale tidak dihitung; dua rencana pencabutan yang masing-masing lolos ditolak pada snapshot retry setelah pencabutan pertama, juga revoke versus suspend. Kunci penyimpanan bersama belum dibuat. |
| 12.6 Step-up | `step-up fingerprint ...`, `step-up binds ...`. Replay snapshot, operasi/UID/sesi/isi berbeda, masa >2 menit, future-issued dan tepat pada expiry ditolak. HTTP/broker/limiter/konsumsi atomik belum dibuat. |
| 12.7 Restore | `restore uses current permissions ...`. Setelah penugasan dicabut restore ditolak, sumber izin bersarang ditolak, PIC sebagai nilai tidak mengubah assignment, relasi program/organisasi dan kebutuhan publish diperiksa. Penulisan revisi baru belum dibuat. |
| 12.8 Privasi anak | `volunteer/mentor categories ...`, `custom roles validate ...`. Custom role tetap terkena kategori, nama peran tidak menggantikan kategori, Anggota tidak dapat diisi izin organisasi. Role Editor belum dibuat. |

Daftar tambahan 1C seluruhnya memiliki tes keputusan/simulasi di atas. Skenario 1 memakai peran custom `events:read` (`default deny; active roles combine ...`); skenario 3/5 memakai `organization, program, event ...`; skenario 4 memakai `revocation and reactivation ...`; skenario 8 memakai `delegation rejects ...`. Audit skenario 8 tetap tanggung jawab pemanggil karena modul ini tidak menyimpan apa pun.

## Verifikasi aktual

- `node --test tests/msa-authz.test.mjs`: terakhir **28/28 lulus**, 0 gagal/skip.
- `npm.cmd run check`: **260 JS/MJS lulus** pemeriksaan sintaks/import lokal. Proyek tidak memiliki compiler TypeScript/build step.
- `npm.cmd test`: **355/355 lulus**, 0 gagal/skip. Sesudah suite lengkap, kategori privat dipersempit ke tiga nilai ADR; tes khusus 28/28 dijalankan ulang dan lulus. Modul baru belum dipanggil tes aplikasi lama.
- `git diff --check` dan pemeriksaan `git diff --no-index --check -- NUL <berkas>` untuk berkas kode baru: tidak ada galat whitespace; Git memberi peringatan normalisasi LF ke CRLF sesuai konfigurasi workspace.
- Tidak menjalankan emulator Firebase, browser, perangkat fisik atau uji transaksi paralel nyata. Tes kesetaraan memakai authority lama secara langsung dengan stub transaksi baca, bukan emulator.
- Penelusuran memakai indeks codebase-memory dan coverage sumber yang diandalkan; tidak ada masalah tercatat pada path tersebut. Ini sinyal best-effort, dilengkapi pembacaan sumber aktual.

## Risiko dan keputusan yang menunggu M2

1. **PIC lama:** ADR 12.1 menyebut PIC lama mendapat paket legacy-read setara perilaku sekarang. Sumber aktual `msa-events.access`/`msa-calendar.detail` tetap memerlukan grant read tersendiri; pencatatan picMembershipId sendiri tidak memberi read. Adapter hanya membuat legacy-read bila eligibility dan read lama sama-sama aktif. Ini menjaga larangan perluasan hak; melonggarkannya perlu keputusan baru, bukan koreksi diam-diam saat integrasi.
2. **A1:** admin/pic/volunteer lama hanya mempunyai entitlement peran dan cakupan; bukan izin Stage 8/9. Entitlement itu dipertahankan melalui evaluateLegacyAccess. Superadmin A1 lama hanya menghasilkan izin teknis yang jelas sudah setara (`system:accounts:manage`), bukan otomatis platform-superadmin baru. Peralihan ke Superadmin absolut baru harus eksplisit ketika M2/M3 menentukan pemetaan dan menjaga kedua model.
3. **Paket belum tersedia:** rundown, partner-contact, inventaris dan keuangan tetap planned. `team:read` disebut pada paket ADR 2.5 tetapi belum tercantum dalam katalog 3; tidak ditambahkan sebagai izin aktif. Penugasan hanya memberi subset paket yang sudah aktif. Mentor menyimpan metadata/batas efektif, tanpa izin absensi baru; adapter legacy absensi dan penulisan penugasan mentor tetap tahap 2C. Kustodian belum memberi hak inventaris.
4. **Batas murni:** tidak ada klaim perlindungan race, audit persisten, token atomik atau loader otoritatif produksi. M2 wajib menyatukan semua bacaan/validasi/write dalam transaksi, membatasi query sesuai ADR, memakai satu now per transaksi dan melakukan pemeriksaan ulang tepat sebelum write. Pemanggil baru harus memakai schema snapshot di atas dan tidak meneruskan provenance dari request pengguna.
5. Tidak mengubah AGENTS.md, PROJECT_STATUS.md, MASTER_BRIEF.md atau kontrak akun. Perubahan kebijakan operasional dan pemasangan evaluator menunggu paket integrasi yang disetujui pengguna.

## Kebutuhan integrasi

- `sw.js`: tidak perlu naik; tidak ada aset browser baru.
- `server.mjs`: tidak perlu menambah modul statis; modul backend ini belum dihubungkan ke route.
- `PROJECT_STATUS.md`: belum diubah. Baris yang disarankan setelah tinjauan/integrasi: "1C: inti murni M0 dan adapter baca M1 ditambahkan, 28 tes khusus dan 355 tes keseluruhan lulus; belum M2/Firestore, produksi NO-GO."
- Bentuk penyimpanan M2, kunci penjaga bersama, transaksi token, pengikatan provenance, kebijakan peralihan A1 dan perbedaan PIC di atas harus dibaca integrator sebelum pemasangan.

## Serah terima

- Penulis: Codex; implementasi dan verifikasi lingkup empat berkas selesai, siap ditinjau agen yang ditunjuk pengguna. Tidak memulai delegasi/review otomatis.
- Baseline aktual `04a2fb7b5ea94e4bf86a9446b70920babc8e397d`; baseline brief `2748f4a` sudah termasuk di baseline aktual. Branch dipertahankan `development`.
- Empat path lingkup adalah seluruh perubahan lokal tugas; semuanya berkas baru dan belum staged. Tidak ada perubahan lokal tugas lain pada awal pekerjaan. Tidak commit/push/merge/deploy.
- Baca ulang laporan, status, diff dan berkas untracked saat meninjau. Berkas untracked tidak muncul di `git diff` biasa.
- Acuan konteks delegasi: percakapan Claude `e5a73b0f-6cec-48a1-a22e-77b4ce4d6672` dibaca terbatas melalui shared-conversation-history. Instruksi pelaksanaan tetap berasal dari permintaan pengguna saat ini dan brief tersimpan.
- Pekerjaan sesudah ini: tinjauan hasil 1C oleh Claude sesuai alur pengguna; M2 bukan bagian tugas ini.

## Usulan commit

Summary: `feat(authz): add pure MSA authorization core and legacy adapters`

Description:
- Add immutable permission catalogs and scoped authorization decisions.
- Validate delegation, superadmin safeguards, restores and step-up bindings.
- Test ADR invariants and legacy parity with fictional snapshots.

## Jawaban atas tinjauan

15 November 2026 — Codex, worker `codex-1c-fix`; baseline `190bfb8ef65027233835ce78029601abe39ee49e`, branch `agent/codex-1c-fix`. Acuan: tinjauan Claude `docs/reviews/2026-11-15-claude-1c-msa-authz.md` dibaca dari workspace utama, serta ADR-001 §12.6. Bagian terdahulu adalah laporan implementasi awal; hasil perbaikan terbaru ada di bagian ini.

### Keputusan dan perubahan

- **R1 diterima dan diperbaiki.** `operationFingerprint` menolak key yang cocok `/pass(word)?|secret|token/i`, termasuk objek bersarang dan objek di dalam array. Assertion mencakup `newPassword`, `currentPassword`, `passwordConfirm`, `NEWPASSWORD`, `pass`, `clientSecret` dan `accessToken`, masing-masing pada tiga kedalaman/bentuk tersebut. Pemanggil aktual hanya `checkStepUp` dan tes; key operasi sah pada tes (`reason`, `target`, `a`, `b`) tetap diterima. Tidak ada konsumen aplikasi baru.
- **R2 diterima dan diperbaiki pada `evaluate`.** Status izin diperiksa sebelum `isSuper`; seluruh entri planned, termasuk `inventory:*` dan `finance:*`, ditolak juga bagi Superadmin. Izin aktif `events:edit` dan pengecualian Superadmin atas pembatasan tetap lolos. Assertion lama Superadmin + `finance:*`: `true` → `false` melalui loop seluruh izin planned.
- **Catatan bukti R2 restore:** assertion eksplisit memastikan `checkRestore` inventaris/keuangan ditolak bagi Superadmin. Pada baseline, `resourceValid` sudah menolak jenis sumber daya `inventory`/`finance`; klaim tinjauan bahwa restore keduanya sebelumnya lolos tidak terkonfirmasi. Tes ini menjaga penolakan yang sudah ada, sedangkan loop `evaluate` mereproduksi lalu memverifikasi perbaikan bypass planned.
- **R3 ditunda.** Binding revisi pembatasan tetap mengikuti ADR §12.3. Mengubahnya menjadi fail-closed atau menerbitkan ulang pembatasan saat reaktivasi memerlukan keputusan ADR/M2. Risiko pemberian ulang hak tanpa pembatasan lama tetap terbuka; tidak mengubah kode atau ekspektasi tesnya.
- **D1 diterima sebagai perilaku tetap.** PIC lama tetap memerlukan grant read aktif; eligibility/PIC saja tidak menambah hak. Perluasan hak tidak termasuk perbaikan ini.
- **D2 diterima sebagai perilaku tetap.** Superadmin A1 tidak otomatis menjadi `platform-superadmin`; peralihan eksplisit tetap pekerjaan M2/M3.
- **D3 diterima sebagai perilaku tetap.** `team:read` belum aktif karena belum ada dalam katalog izin; menunggu paket/keputusan lanjutan.

### Verifikasi perbaikan

- Sebelum perubahan backend, `node --test tests/msa-authz.test.mjs` dengan assertion regresi: **26 lulus, 2 gagal, 0 skip**. Kegagalan tepat pada key `newPassword` yang diterima dan izin planned Superadmin yang lolos.
- Sesudah perubahan backend, `node --test tests/msa-authz.test.mjs`: **28 lulus, 0 gagal, 0 skip**, exit 0.
- `npm.cmd run check`: **260 JS/MJS lulus** sintaks/import lokal, exit 0.
- `npm.cmd test`: dijalankan dua kali. Run pertama exit 1 dengan kegagalan hook/launcher; keluaran panjang memotong ringkasan jumlah sehingga tidak dipakai sebagai angka akhir. Run kedua dengan filter keluaran: **355 tes, 347 lulus, 8 gagal, 0 cancelled, 0 skip**, exit 1. Semua 28 tes authz lulus pada suite (tidak ada kegagalan authz).
- Delapan kegagalan run kedua: `collab-guard.test.mjs:28,39,51,62`; `local-demo.test.mjs:32`; `local-msa-setup.test.mjs:36`; `stage3-launcher.test.mjs:66`; `workspace-lock.test.mjs:122`. Run pertama memperlihatkan mismatch keluaran hook karena identitas worker terdelegasi serta prasyarat dependensi belum lengkap pada launcher. Run kedua juga gagal pada tes dialog native; penyebab tambahan ini belum diperiksa. Tidak mengklaim seluruh kegagalan baseline atau selesai diperbaiki.
- `git diff --check`: lulus; diff kode ditinjau. Tidak menjalankan emulator Firebase, browser atau integrasi M2. Skill codebase-memory tidak dapat dibaca karena akses ditolak; penelusuran memakai sumber terarah, tanpa re-index/konfigurasi baru. `rg` tidak tersedia; pencarian memakai PowerShell.

### Kontrak yang berubah

Input fingerprint dengan key kata sandi/rahasia/token kini ditolak; `checkStepUp` tetap mengembalikan keputusan gagal melalui penanganan error yang sudah ada. `evaluate` kini menolak izin planned untuk semua aktor. Tidak ada perubahan signature, HTTP, penyimpanan, fixture atau konfigurasi.

### Kebutuhan integrasi

Integrasikan hanya tiga path penugasan. Tidak perlu perubahan `sw.js`, `server.mjs` atau dependensi. Suite lengkap belum hijau; kegagalan hook/launcher/native perlu diverifikasi integrator pada lingkungan yang lengkap sebelum menyatakan regresi keseluruhan lulus. Produksi tetap NO-GO; M2 di luar lingkup.

### Serah terima

Hanya `backend/msa-authz.mjs`, `tests/msa-authz.test.mjs` dan tambahan bagian ini yang disunting. Perubahan lokal konfigurasi agen yang sudah ada dipertahankan. Branch/baseline tetap; tidak commit, merge, push, deploy atau mendelegasikan. Siap diserahkan kepada Claude untuk peninjauan/integrasi sesuai izin pengguna; R3 memerlukan keputusan lanjutan.

Usulan commit perbaikan — Summary: `fix(authz): reject secret fields and planned permissions`

Description:
- Reject password, secret and token keys recursively in operation fingerprints.
- Deny planned permissions before the Superadmin bypass and extend regression tests.
- Record review decisions and verification limits.
