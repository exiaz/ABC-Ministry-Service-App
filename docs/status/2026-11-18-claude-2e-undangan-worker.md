# 2E: Undangan + RSVP manual (backend + emulator)

Agen: Claude (worker Sonnet 5.5) · Branch: development · Basis: development @ 7523adb · Tanggal: 2026-11-18
Status: IMPLEMENTED (tes terarah lulus; regresi lihat Verifikasi) · Produksi: NO-GO

## Ringkasan
API berizin untuk undangan per pelayanan + relawan: pratinjau pesan dari template konstanta server, tautan WhatsApp click-to-chat / `mailto:` yang dibuka staf di perangkatnya, status pesan dan RSVP yang dicatat staf. MSA tidak mengirim pesan. Aktif hanya dengan `ABC_MSA_AUTHZ=1`, `ABC_MSA_AUTHZ_M3=1` dan namespace `test-*`.

## Perubahan
- `backend/msa-authz.mjs`: `invitations:send` planned -> active (cakupan `organization,event`); ditambahkan ke `org-manager`, `supervisor`, `staff`; ditambahkan ke aturan kategori staf ke atas (sama dengan `volunteer-contact:read`). Tidak ada di `assignmentTypes`; `templates:*` tidak ada di katalog.
- `backend/msa-invitations.mjs` (baru): `list`, `candidates`, `preview`, `save` (aksi `create|mark-sent|mark-failed|remind|rsvp`), `open`. `invitations:send` dievaluasi pada resource event; izin relawan pada organisasi. Satu dokumen per pelayanan+relawan (ID deterministik), status pesan dan undangan terpisah, `expired` diturunkan saat dibaca, riwayat maks 50, 200 undangan per pelayanan, tanda terima idempoten, audit tanpa nilai kontak/teks/alasan. `open` membangun tautan hanya untuk pemegang `invitations:send`(event)+`volunteer-contact:read`(organisasi) dan hanya bila `consent.contact`; replay membangun ulang tautan dan memeriksa ulang izin/persetujuan.
- `backend/msa-route.mjs`: `invitationsRoute` (dipanggil dari `partnersRoute`). `backend/msa-auth.mjs`: pemasangan `api.invitations`.
- `backend/msa-volunteers.mjs`: hanya `detail`; `invitations:[]` diganti ringkasan baca-saja.
- Tes: `tests/msa-invitations.test.mjs` (5 unit), `tests/emulator/msa-invitations.test.mjs` (1 HTTP), `tests/msa-volunteers.test.mjs` (asersi lama "invitations:send tetap planned (ditolak)" -> baru "aktif untuk Superadmin; templates:* belum ada"), `tests/stage3.mjs` opsi `--invitations`.

## Kontrak yang berubah
- Izin: `invitations:send` aktif; kategori `volunteer` tidak pernah mendapatkannya.
- Rute baru: `GET /api/stage9a/organizations/:org/events/:eventId/invitations` (list), `/candidates`, `/:uid/preview?channel=`; `POST /:uid` (aksi), `POST /:uid/open`.
- Respons: `list` -> `{invitations[{id,volunteerUid,displayName,channel,messageKind,reminderCount,messageStatus,invitationStatus,rsvp,assignment,attendance:'not-recorded',revision,updatedAt}],counts}`; `open` -> `{updated,id,revision,url}` (satu-satunya respons dengan kontak); detail relawan `invitations` kini `[{id,eventId,channel,messageStatus,invitationStatus,updatedAt}]` (bentuk array tetap).
- Koleksi baru: `msaInvitations`, `msaInvitationAudit`, `msaInvitationReceipts`.
- Menyimpang dari SPEC §3 (keputusan orkestrator): pengingat adalah aksi pada undangan yang sama; menerima tidak membuat penugasan; template konstanta server; RSVP dicatat staf.

## Kebutuhan integrasi
- `server.mjs`, `sw.js`, `package.json`: tidak. UI layar B/C M4 dan modul portal: paket terpisah.
- Baris `PROJECT_STATUS.md` yang disarankan: "2E: API undangan manual + RSVP dicatat staf (flag AUTHZ+M3, uji); tautan RSVP relawan, template per organisasi, UI belum."

## Verifikasi aktual
- `node --test tests/msa-invitations.test.mjs`: 5/5; `tests/msa-volunteers.test.mjs`: 5/5; `node --test` authz/access: lulus.
- `node tests/stage3.mjs --invitations`: sintaks/import, unit Stage 1–6 (424/424), emulator 1/1 lulus.
- Regresi `stage3.mjs --volunteers --partners --assignments --program-pic --authz --stage9a --stage8`: semua PASS.
- Belum diuji: Chrome/UI, `npm.cmd test` penuh.

## Risiko dan pertanyaan terbuka
- Brief meminta "staf bercakupan program tanpa izin kontak organisasi dapat `create`"; `create`/`remind` membutuhkan `volunteers:read` (organisasi) sehingga hak bercakupan program ditolak 403. Diuji perilaku nyata: `list` untuk event dalam program itu lolos, event program lain 403.
- Teks pesan adalah usulan orkestrator, belum disetujui pengguna.
- `list` membaca penugasan per undangan (maks 200 kueri kecil) karena kueri bersarang `resource.id` tidak dipakai; cukup untuk pilot.
- Tautan RSVP bertoken relawan (rute publik) dan template per organisasi belum ada.

## Serah terima
- Penulis: worker 2E; giliran kembali ke orkestrator. Baseline 7523adb; path: berkas di Perubahan + laporan.
- Perubahan lokal tugas lain dipertahankan, tidak disentuh.
- Pekerjaan tersisa: UI undangan, tautan RSVP, template per organisasi.

## Untuk peninjau
- Fokus: kontak tidak bocor selain `url` pada `open`; `invitations:send` tidak lewat penugasan; transisi status; isolasi organisasi/event.
- Diff: `git diff 7523adb -- backend tests/stage3.mjs`; berkas baru `backend/msa-invitations.mjs`, dua tes undangan.

## Usulan commit
Summary: feat(invitations): API undangan manual dan RSVP dicatat staf (2E)
Description: invitations:send aktif untuk pengelola, supervisor dan staf (dievaluasi pada event); undangan per pelayanan+relawan dengan status pesan/undangan terpisah, pratinjau template server, tautan wa.me/mailto hanya lewat open dengan persetujuan, audit tanpa kontak; rute, pemasangan, ringkasan di detail relawan, tes unit dan emulator --invitations.
