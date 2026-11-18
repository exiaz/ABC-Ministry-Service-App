# 2E: Undangan + RSVP manual (backend + emulator), brief untuk worker Sonnet 5.5

Dari: Claude (orkestrator) · Untuk: worker Sonnet 5.5 (write, workspace aktif, **boleh shell untuk menjalankan tes**) · Baseline: `7523adb` (2E-akses dan 2DR sudah di-commit) · Tanggal: 18 November 2026
Penugasan lintas area eksplisit dari pengguna: worker Sonnet mengerjakan backend paket ini. UI (layar B/C M4) adalah paket terpisah.
Acuan mengikat: `AGENTS.md`; `docs/msa-plan/BRIEF.md` §5 (Staff-Initiated Invitations); grand plan `docs/status/2026-11-14-claude-grand-plan-msa.md` baris 2E; `docs/msa-plan/SPEC-fase2.md` §0, §1 (baris `invitations:send`), §2 (`msaInvitations`), §3 2E, §4, §6a; mockup `docs/msa-plan/mockup/M4-relawan-undangan.md` layar B–C; laporan 2DR `docs/status/2026-11-18-claude-2dr-worker.md`; pola kode `backend/msa-volunteers.mjs`, `backend/msa-partners.mjs` (`access` dengan `eventId`), `backend/msa-route.mjs` (`volunteersRoute`).

## Masalah
Staf sudah punya direktori relawan dengan kontak terpisah dan persetujuan dihubungi (2DR), tetapi belum ada cara mencatat siapa diundang ke pelayanan mana, apakah pesan sudah dikirim, dan apa jawaban relawan. Tujuan paket: API berizin untuk membuat undangan per pelayanan + relawan, menyusun pratinjau pesan, membuat tautan WhatsApp click-to-chat / `mailto:` yang dibuka staf di perangkatnya sendiri, mencatat status pesan dan jawaban RSVP yang disampaikan relawan kepada staf. MSA **tidak mengirim pesan apa pun** dan tidak memanggil API pengiriman.

## Tujuan (hanya bila `ABC_MSA_AUTHZ==='1'` + `ABC_MSA_AUTHZ_M3==='1'` + namespace `test-*`; tanpa jalur legacy, pola gerbang `api.volunteers.enabled` di `backend/msa-auth.mjs` baris 138–141)

### 1. Katalog izin (`backend/msa-authz.mjs`)
- Pindahkan `invitations:send` dari `planned` ke `active`, cakupan tetap `['organization','event']`.
- Tambahkan ke peran sistem `org-manager`, `supervisor`, `staff`. **Tidak** ke `volunteer`, `leader`, `org-viewer`, dan **tidak** ke `assignmentTypes` mana pun (`event-pic`, `event-team`, `event-division`, `program-pic` tetap seperti sekarang; brief §5: PIC tidak otomatis boleh mengundang).
- Aturan kategori di `evaluate` (baris 163): tambahkan `invitations:send` ke daftar yang mewajibkan kategori `staff|supervisor|leader` (SPEC §1: kategori `volunteer` tidak pernah mendapat `invitations:send`). Jangan ubah aturan lain.
- `templates:read|write` **tidak** ditambahkan ke katalog (lihat keputusan 2).

### 2. Model data (keputusan desain, lihat bagian akhir)
`msaInvitations/{invitationId}`, **satu dokumen per pasangan pelayanan–relawan**. `invitationId = hash('invitation:'+org+':'+eventId+':'+uid).slice(0,40)` (`hash` dari `backend/msa-accounts.mjs`, sha256 hex), sehingga undangan ganda untuk orang yang sama tidak mungkin.
Field:
- `id`, `organizationId`, `eventId`, `volunteerUid`.
- `channel: whatsapp|email` (dipilih per undangan; boleh berbeda dari `preferredChannel`).
- `messageKind: invitation|reminder`, `reminderCount` (bilangan ≥0).
- `messageStatus: draft|opened-by-staff|marked-sent|failed` (status pesan).
- `invitationStatus: pending|accepted|declined|tentative` (status undangan, disimpan). `expired` **tidak disimpan**: diturunkan di respons bila `pending` atau `tentative` dan `now >= event.startAt`.
- `rsvp: null | {answer: accepted|declined|tentative, note (0–300, trim), recordedAt, recordedBy, via:'staff'}`; `recordedAt/By` diisi server.
- `history[]`: maks 50 entri `{action, messageStatus, invitationStatus, by, at, eventRevision}`; entri ke-51 → 409 "Riwayat undangan penuh.". Tanpa teks pesan, catatan, alasan atau kontak.
- `revision`, `createdAt/By`, `updatedAt/By`.
- **Tidak disimpan**: teks pesan, tautan, nomor, email, salinan event. Teks selalu dirender ulang dari template konstanta + event saat ini; `history[].eventRevision` mencatat revisi event saat aksi.
- Status penugasan dan kehadiran **tidak** disimpan di undangan (lihat §4 bentuk respons). Empat status tetap terpisah: pesan, undangan, penugasan (`msaAssignments`), kehadiran (di luar Fase 2).
- `msaInvitationAudit` (per aksi, transaksi yang sama): `{invitationId, eventId, organizationId, volunteerUid, actorUid, at, action, channel, previous:{messageStatus,invitationStatus,revision}|null, next:{messageStatus,invitationStatus,revision}}`. **Tanpa** `reason`, `note`, teks pesan, URL atau kontak (alasan teks bebas bisa menyalin nomor, sama dengan komentar `msa-partners.mjs` baris 50).
- `msaInvitationReceipts` pola `msaVolunteerReceipts`: `doc(hash(actor.uid+':'+requestId))`, `fingerprint` dari `[org,eventId,uid,action,stable(value)]`, `result` **tanpa URL/kontak**.
- Arsip, bukan hapus. Tidak ada aksi hapus.

### 3. Template pesan: konstanta server
Dua template di modul (bahasa Indonesia, data fiktif saat uji), placeholder `{nama}` (profil `displayName`), `{pelayanan}` (`event.name`), `{tanggal}` (mis. "Sabtu, 21 November 2026", `Intl.DateTimeFormat('id-ID',{timeZone:event.timezone,...})`), `{jam}` (`event.startTime` + WIB/WITA/WIT dari `event.timezone`), `{lokasi}` (`event.venue`):
- `invitation`: "Halo {nama}, kami mengundang Anda melayani di {pelayanan} pada {tanggal} pukul {jam} di {lokasi}. Mohon balas pesan ini dengan Bersedia, Tidak bisa, atau Mungkin. Terima kasih."
- `reminder`: "Halo {nama}, pengingat untuk {pelayanan} pada {tanggal} pukul {jam} di {lokasi}. Mohon kabari kami apakah Anda bersedia. Terima kasih."
- Subjek email: "Undangan pelayanan: {pelayanan}" / "Pengingat pelayanan: {pelayanan}".
- `{tautanRsvp}` **tidak** dipakai di paket ini. Respons pratinjau membawa `templateVersion:'server-v1'` agar template per organisasi (`msaMessageTemplates`, `templates:*`) dapat ditambahkan nanti secara aditif.

### 4. Modul baru `backend/msa-invitations.mjs`
`createMsaInvitations({db,root,auth,core,assertLocal,now})`, struktur meniru `createMsaVolunteers`: `enabled()`, `rows()` batas 200 + 409, `access` lewat `loadSnapshot` + `evaluate` (tanpa pemeriksaan izin sendiri), mutasi dengan `coreMutationInput` (requestId, `expectedRevision`, alasan 5–300, `confirmed`), tanda terima idempoten, otorisasi + `actor.check()` diperiksa ulang tepat sebelum menulis, audit di transaksi yang sama.
- **Sumber daya event**: `invitations:send` dievaluasi pada resource event yang dibangun seperti `access(...,{eventId})` di `msa-partners.mjs` baris 26–31 (event dibaca dari `msaServiceEvents`, `organizationId===org`, `programId` dari dokumen tersimpan, program dimuat). Dengan begitu grant staf/supervisor bercakupan program hanya mencakup event dalam programnya. `volunteers:read` dan `volunteer-contact:read` tetap dievaluasi pada resource organisasi (cakupannya hanya `organization`).
- **Syarat event untuk aksi tulis**: ada, `organizationId===org`, `status` `draft` atau `published` (bukan `cancelled`), dan `now < event.startAt`. Selain itu 409 ("Pelayanan sudah dibatalkan atau dimulai.").
- **Syarat relawan** (dari 2DR, dibaca dalam transaksi): `msaVolunteers/{uid}` ada, `organizationIds` memuat `org`, `status==='active'`, `consent.contact===true`. Gagal → 409 "Relawan belum setuju dihubungi atau tidak aktif." (pesan sama untuk semua sebab, tanpa detail).

Fungsi:
- `list(actor,org,eventId)` — `invitations:send` (event). Baris tanpa kontak: `{id,volunteerUid,displayName,channel,messageKind,reminderCount,messageStatus,invitationStatus (dengan expired turunan),rsvp:{answer,note,recordedAt,recordedByReference}|null,assignment:{id,type,status}|null,attendance:'not-recorded',revision,updatedAt}` + `counts` per `invitationStatus`. `assignment` dibaca baca-saja dari `msaAssignments` (`uid` sama, `resource.type==='event'`, `resource.id===eventId`, jenis `event-team|event-division|event-pic`; ambil yang aktif, bila tidak ada yang terbaru). `recordedByReference` = 16 hex `hash(uid)` seperti 2DR. `displayName` dari profil saat ini.
- `candidates(actor,org,eventId)` — `invitations:send` (event) **dan** `volunteers:read`. Semua profil di organisasi (≤200): `{uid,displayName,preferredChannel,eligible,reason,invited}`; `reason` salah satu `consent|inactive|null`, teks Indonesia disusun UI. Tanpa kontak dan tanpa info ada/tidaknya nomor/email.
- `preview(actor,org,eventId,uid,{channel})` — `invitations:send` (event) dan `volunteers:read`. Relawan harus memenuhi syarat relawan. `kind` = `messageKind` undangan bila ada, selain itu `invitation`. Respons `{templateVersion,kind,channel,subject?(email),text,recipient:{uid,displayName}}`. **Tanpa kontak; tidak menulis apa pun.**
- `save(actor,org,eventId,uid,value)` — satu titik mutasi dengan `value.action`:
  - `create` (`expectedRevision:0`, `channel`): syarat event + relawan; >200 undangan di event → 409. Hasil: `draft`/`pending`, `messageKind:'invitation'`.
  - `mark-sent`: hanya dari `opened-by-staff` → `marked-sent`.
  - `mark-failed`: dari `opened-by-staff|marked-sent` → `failed`.
  - `remind` (`channel` opsional): hanya bila `invitationStatus` `pending|tentative` dan `messageStatus` `marked-sent|failed`; set `messageKind:'reminder'`, `messageStatus:'draft'`, `reminderCount+1`. Syarat relawan diperiksa ulang.
  - `rsvp` (`answer`, `note?`): staf mencatat jawaban yang disampaikan relawan; boleh diubah sampai event dimulai; set `invitationStatus=answer`, `rsvp` dengan `via:'staff'`. Tidak mengubah `messageStatus`. **Tidak membuat atau mengubah penugasan.**
  - Transisi lain → 409 "Status undangan tidak mengizinkan aksi ini.". Field yang tidak dipakai aksi → 400. Semua aksi: `invitations:send` (event); `create`/`remind` juga `volunteers:read`.
- `open(actor,org,eventId,uid,value)` — mutasi idempoten (`coreMutationInput`, tanpa field lain). Izin: `invitations:send` (event) **dan** `volunteer-contact:read` (organisasi). Syarat event + relawan diperiksa ulang; `messageStatus` harus `draft|opened-by-staff|failed`; kontak kanal undangan dibaca dari `msaVolunteerContacts/{uid}`; kosong → 409 "Kontak relawan untuk kanal ini belum ada.". Set `messageStatus:'opened-by-staff'`. Respons `{updated,id,revision,url}`:
  - WhatsApp: `https://wa.me/<digits>?text=<encodeURIComponent(text)>`; `<digits>` = nomor tanpa `+`; awalan `0` diganti `62` (default Indonesia); hasil harus `/^[1-9][0-9]{6,19}$/` atau 409.
  - Email: `mailto:<email>?subject=<enc>&body=<enc>` (email sudah divalidasi 2DR).
  - Tanda terima menyimpan hasil **tanpa `url`**. Replay dengan requestId sama: periksa ulang izin, persetujuan dan kontak, lalu bangun ulang `url` dari data saat ini; bila salah satu gagal, replay ikut ditolak.
- `byVolunteer(tx,org,uid)` (internal) untuk 2DR: lihat §6.

### 5. Rute (`backend/msa-route.mjs`)
Fungsi `invitationsRoute` dipanggil dari `partnersRoute` di samping `volunteersRoute` (server.mjs tidak berubah; `partnersRoute` berjalan sebelum `msaRoute`, jadi path event Stage 9A tidak bentrok asal regex hanya mencocokkan sub-path `invitations`):
- `GET  /api/stage9a/organizations/:org/events/:eventId/invitations` → `list`
- `GET  .../invitations/candidates` → `candidates`
- `GET  .../invitations/:uid/preview?channel=whatsapp|email` → `preview`
- `POST .../invitations/:uid` → `save`
- `POST .../invitations/:uid/open` → `open`
Aktor, `requireAdminOrigin`, `filter()` parameter tunggal, `json()` (batas 4096 byte) dan 405 meniru `volunteersRoute`. Pesan galat bahasa Indonesia: "Undangan uji tidak aktif.", "Akses undangan ditolak.", "Parameter undangan tidak valid.", "Data undangan tidak valid.", "Metode undangan tidak diizinkan.".

### 6. Pemasangan dan 2DR
- `backend/msa-auth.mjs`, blok AUTHZ+M3 yang sama: `api.invitations` (import malas, pola baris 138–141) dengan nama `list,candidates,preview,save,open` dan `api.invitations.enabled` (pesan "Undangan uji tidak aktif.").
- `backend/msa-volunteers.mjs`, **hanya `detail`**: ganti `invitations:[]` dengan ringkasan dari `msaInvitations` (`volunteerUid===uid`, `organizationId===org`, ≤200/409): `{id,eventId,channel,messageStatus,invitationStatus (expired turunan),updatedAt}`, urut `updatedAt` turun. Tetap `volunteers:read` saja; tanpa teks/catatan/kontak. Bentuk kontrak (array) tidak berubah.

## Tidak boleh
- Mengirim pesan, memanggil API WhatsApp/Gmail/SMTP, menjadwalkan pengingat otomatis, atau otomasi WhatsApp tidak resmi.
- Mengirim nomor/email di respons selain `url` milik `open`, di tanda terima, audit, `history`, log atau pesan galat.
- Membuat/mengubah penugasan saat RSVP (lihat keputusan 4), mengubah `msaAssignments`, akun, kategori, grant atau profil/kontak relawan.
- Tautan RSVP bertoken / rute publik tanpa login, `{tautanRsvp}`, koleksi `msaMessageTemplates`, izin `templates:*` (paket lanjutan).
- Mengizinkan `event-pic`, `event-team`, `program-pic` atau kategori `volunteer` mengundang.
- Lintas organisasi: event/relawan organisasi B tidak terbaca/terubah lewat organisasi A; event organisasi lain dengan ID sama ditolak.
- UI/halaman, modul portal di `msa-access.mjs`, self-service relawan.

## Berkas yang boleh ditulis
`backend/msa-invitations.mjs` (baru), `backend/msa-route.mjs`, `backend/msa-auth.mjs` (hanya blok pemasangan), `backend/msa-authz.mjs` (hanya katalog `active`/`planned`, daftar izin tiga peran sistem, dan baris aturan kategori 163), `backend/msa-volunteers.mjs` (hanya `detail` + import yang diperlukan), `tests/msa-invitations.test.mjs` (baru, unit dengan Firestore tiruan, pola `tests/msa-volunteers.test.mjs`), `tests/msa-volunteers.test.mjs` (asersi `invitations:send` planned di sekitar baris 122–125 menjadi active + tes ringkasan undangan di `detail`; catat lama → baru), `tests/msa-authz.test.mjs` (hanya bila asersi katalog perlu diperbarui; catat lama → baru), `tests/emulator/msa-invitations.test.mjs` (baru, pola `tests/emulator/msa-volunteers.test.mjs` + `msa-authz-fixture.mjs`), `tests/stage3.mjs` (opsi `--invitations` di samping `--volunteers`, di daftar argumen, filter berkas, label run dan label PASS), laporan `docs/status/2026-11-18-claude-2e-undangan-worker.md`.
Dilarang: `backend/msa-events.mjs`, `msa-calendar.mjs`, `msa-access.mjs`, `msa-assignments.mjs`, `msa-partners.mjs`, `msa-core.mjs`, `msa-authz-store.mjs`, `msa-http.mjs`, `backend/server.mjs`, `admin-server.mjs`, `firestore.rules`, `package.json`, semua UI/`msa-*.html|js|css`, `.agents/`, `AGENTS.md`, `PROJECT_STATUS.md`, fixture emulator lama (buat data di berkas tes baru bila fixture tidak cukup).

**Perubahan lokal yang wajib dipertahankan** (milik tugas lain, belum di-commit): `.agents/hooks/collab-guard.mjs`, `.agents/hooks/policy.mjs`, `AGENTS.md`, `backend/msa-sheet-templates.mjs`, `docs/msa-plan/schema-sheets-v1.md`, `msa-shell.css`, `tests/collab-hooks.test.mjs`, `tests/msa-sheet-templates.test.mjs`, `xlsx.js`, berkas tak terlacak di `docs/status/` dan `mockup ui_ux/`. Jangan reset, stash, checkout atau menimpanya.

## Tes wajib (data fiktif, namespace `test-*`)
Unit (`tests/msa-invitations.test.mjs`) dan emulator HTTP nyata (`tests/emulator/msa-invitations.test.mjs`). Data fiktif: nama "Relawan Uji Satu", nomor `+628123450000` / `08123450001`, email `fiktif@example.test`.
- Alur penuh oleh staf organisasi A: `candidates` → `preview` (placeholder terisi, tanpa kontak) → `create` → `open` (URL `https://wa.me/628123450000?text=...` dan varian `0…`→`62…`; varian email `mailto:`) → `mark-sent` → `rsvp` accepted → ubah ke declined → `remind` ditolak setelah declined; jalur `failed` → `open` ulang → `remind`.
- Empat status terpisah: `rsvp` tidak mengubah `messageStatus`; `mark-sent` tidak mengubah `invitationStatus`; RSVP accepted **tidak** membuat dokumen `msaAssignments`; `assignment` di `list` muncul hanya bila penugasan `event-team` dibuat terpisah (data fixture), `attendance` selalu `not-recorded`; `expired` muncul setelah `startAt` lewat dan aksi tulis lalu 409.
- Privasi: nomor/email fiktif tidak muncul di respons `list`, `candidates`, `preview`, `save`, detail relawan, `msaInvitationAudit`, `msaInvitationReceipts`, maupun `history` (pindai JSON dokumen). Hanya `open` yang membawa `url`.
- Persetujuan: relawan `consent.contact:false` atau `inactive` → `candidates` `eligible:false`, `create`/`open`/`remind` 409; mencabut persetujuan setelah `create` membuat `open` 409; kontak kanal kosong → 409.
- Izin: `staff`/`supervisor`/`org-manager` organisasi A boleh; staf bercakupan program X ditolak untuk event program Y; staf bercakupan program tanpa izin kontak organisasi dapat `create` tetapi `open` 403; kategori `volunteer` dengan peran `org-manager` ditolak `invitations:send` dan `open`; peran `volunteer`, `leader`, `org-viewer` ditolak semua rute; penugasan `event-pic`/`event-team`/`program-pic` tidak memberi akses undangan; organisasi B ditolak; Superadmin absolut boleh.
- Idempotensi: requestId sama → hasil sama (untuk `open`, URL dibangun ulang; tanda terima tanpa URL); sidik berbeda → 409; `expectedRevision` basi → 409; alasan/konfirmasi kosong → 400; `create` kedua untuk pasangan yang sama → 409.
- Event: dibatalkan atau sudah dimulai → aksi tulis 409; event organisasi lain → 403.
- Batas: undangan ke-201 di satu event → 409; `history` ke-51 → 409; parameter ganda/tak dikenal → 400; body >4096 byte → 413; metode lain → 405.
- Gerbang: `ABC_MSA_AUTHZ_M3=0` → 503; flag mati → rute tidak aktif dan tidak ada koleksi undangan tertulis.
- Katalog: `invitations:send` aktif dengan cakupan `organization,event`; tidak ada di `assignmentTypes`; `templates:*` tidak ada di katalog.
Regresi wajib lulus: `--volunteers`, `--partners`, `--assignments`, `--program-pic`, `--authz`, `--stage9a`, `--stage8`, serta `node --test tests/msa-authz.test.mjs tests/msa-authz-store.test.mjs tests/msa-access.test.mjs tests/msa-partners.test.mjs tests/msa-volunteers.test.mjs tests/msa-assignments.test.mjs` (lewati berkas yang tidak ada dan catat).

## Verifikasi dan aturan
- Mulai dengan `git rev-parse --show-toplevel`, `git branch --show-current`, `git status --short`; root harus `D:\Work\ABC Ministry Service App\abc-ministry-service-app`, branch `development`, HEAD `7523adb` atau turunannya. Baca kode nyata sebelum menyunting (`msa-volunteers.mjs`, `msa-partners.mjs` `access`, `msa-route.mjs` `volunteersRoute`, `msa-authz.mjs` baris 15–48 dan 157–175, `msa-auth.mjs` baris 128–145, `msa-events.mjs` `view`/`eventInput`, fixture emulator). Jangan menebak nama fungsi.
- Shell boleh untuk menjalankan tes: `node --check <berkas>`, `node --test tests/msa-invitations.test.mjs`, `node tests/stage3.mjs --invitations` dan opsi regresi di atas (satu opsi per perintah; runner memakai emulator, port dan data sekali pakai sendiri). Jangan menghentikan proses atau memakai port milik pihak lain. Jangan menjalankan `npm install`, perintah Git yang menulis, deploy, atau `bd`.
- Tanpa dependensi baru. Tidak commit, push, merge, atau mengganti branch.
- Teks yang dipakai assertion tes lama hanya diubah bersama tesnya, dengan catatan lama → baru.
- Laporan `docs/status/2026-11-18-claude-2e-undangan-worker.md` (template `docs/status/_TEMPLATE.md`): Perubahan, **Kontrak yang berubah** (izin aktif, aturan kategori, rute dan bentuk respons, isi `invitations` di detail relawan), **Kebutuhan integrasi** (`server.mjs`/`sw.js`/`package.json` seharusnya tidak; usulan baris `PROJECT_STATUS.md`), **Serah terima**, tes yang benar-benar dijalankan dengan hasil, asumsi yang belum terverifikasi, dan usulan Summary/Description commit.

## Keputusan desain yang diambil orkestrator (dapat ditinjau pengguna)
1. **Satu undangan per pelayanan + relawan** (ID deterministik); pengingat adalah aksi `remind` pada undangan yang sama (`messageKind:'reminder'`, `reminderCount`), bukan dokumen baru. Menyimpang dari SPEC §3 ("undangan baru berjenis reminder") agar tidak ada undangan ganda dan status undangan tetap satu per orang.
2. **Template = konstanta server** (`templateVersion:'server-v1'`, jenis `invitation|reminder`). Template per organisasi yang dapat disunting staf (SPEC §6 butir 5, `msaMessageTemplates`, `templates:read|write`) menjadi paket lanjutan; teks tidak disimpan di undangan sehingga penggantian template bersifat aditif.
3. **RSVP dicatat staf** (`via:'staff'`). Tautan RSVP bertoken tanpa login (keputusan §6a: C Hibrid) ditunda ke paket 2E-RSVP tersendiri karena memerlukan rute publik, token sekali pakai, kedaluwarsa dan pembatasan laju; model `rsvp.via` sudah menyiapkannya.
4. **Menerima tidak membuat penugasan** di paket ini, menyimpang dari SPEC §3 baris 85: peran `staff` tidak memegang `assignments:manage`, sehingga penugasan "atas nama pengundang" akan gagal atau melebarkan hak. Penugasan tetap lewat Assignment Manager 2C; daftar undangan menampilkan status penugasan baca-saja (`assignment`), UI dapat menandai "Bersedia, belum ditugaskan".
5. **Kontak hanya lewat `open`**: pratinjau dan semua daftar tanpa kontak; `url` dibuat server hanya untuk pemegang `invitations:send` (event) + `volunteer-contact:read` (organisasi) dan hanya bila `consent.contact===true`; tanda terima, audit dan riwayat tanpa nilai kontak dan tanpa teks bebas.
6. **`invitations:send` aktif untuk `org-manager`, `supervisor`, `staff`**, dievaluasi pada resource event (grant program hanya mencakup event programnya), dengan aturan kategori staf ke atas; tidak pernah lewat penugasan PIC/tim.
7. **Hanya backend + tes unit/emulator**; layar B/C M4 menyusul sebagai paket UI.
