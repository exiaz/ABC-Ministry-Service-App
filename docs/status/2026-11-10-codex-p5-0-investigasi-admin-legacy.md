# P5-0 Investigasi Admin legacy dan kontrak beku (Codex, read-only)

Agen: Codex (lewat `delegate.mjs --to codex --mode read`, 202 detik) · Branch: development · Basis: b9f6b1c + patch P4b lokal belum di-commit · Tanggal: 2026-11-10
Status: LAPORAN (tanpa perubahan kode) · Produksi: NO-GO

Laporan di bawah adalah keluaran Codex apa adanya; worker read-only tidak dapat menyimpan berkas, jadi disimpan orkestrator (Claude). Model/effort Codex mengikuti konfigurasi CLI pengguna dan tidak diverifikasi.

## Verifikasi orkestrator (pemeriksaan acak, bukan menyeluruh)
- `secure-admin.js:1-8` memang tidak mengimpor `data.js`, `reports.js`, atau `birthdays.js`; hanya panel `devices` dan `schedule` yang mengganti isi panel (`secure-admin.js:40-41`).
- `backend/msa-portal-session.mjs:44` memang menambah modul `/username.html` berlabel "Admin, aktivasi & perangkat".
- Tabel kontrak, teks galat, dan kontrak DOM belum diperiksa baris per baris; worker P5-B/P5-C wajib mencocokkannya lagi dengan kode.

## Kontrak yang berubah
Tidak ada.

## Kebutuhan integrasi
- `docs/ui-overhaul/PLAN-migrasi-admin.md` tertinggal: `a1.html` sudah menjadi `msa-users.html`, dan lima dari enam tab dasbor data adalah placeholder.
- **Fase D diputuskan pengguna (10 November 2026): pensiunkan lima tab placeholder; Jadwal dipertahankan lewat P5-C.** Dicatat juga di `docs/ui-overhaul/PLAN-migrasi-admin.md`.

## Serah terima
Codex selesai (read-only). Tidak ada berkas diubah oleh Codex. Emulator/browser tidak dijalankan.

---

## Laporan Codex

**Fakta terverifikasi:** rencana migrasi tertinggal dari implementasi saat ini.

| Tab | Sumber data saat ini | Informasi privat siswa |
|---|---|---|
| Ringkasan | Placeholder | Tidak ditampilkan |
| Riwayat absensi | Placeholder | Tidak ditampilkan |
| Jadwal | `GET /api/admin/pairing-context` dan `/api/admin/service-sessions` | Tidak ditampilkan |
| Data siswa | Placeholder | Tidak ditampilkan |
| Kelompok & mentor | Placeholder | Tidak ditampilkan |
| Ulang tahun | Placeholder | Tidak ditampilkan |

Bukti: [secure-admin.js:39](</D:/Work/ABC Ministry Service App/abc-ministry-service-app/secure-admin.js:39>), `secure-admin.js:41,50`, `admin-calendar.js:14`. Tidak ada impor `data.js`, `reports.js`, atau `birthdays.js` pada `secure-admin.js:1–8`. API Jadwal melewati otorisasi admin di `backend/server.mjs:45–54`, kemudian pemeriksaan tindakan/cakupan di `backend/service-calendar.mjs:20–25`.

**Kontrak B/C yang harus dipertahankan.** Semua path berikut berawalan `/api/admin/`. `Scope={schoolId,groupId,serviceSessionId}`.

| Endpoint/metode | Request → response sukses | Bukti |
|---|---|---|
| `pairing-context` GET | — → `{contexts:[Scope+schoolName,groupName,mentorName,serviceDate]}` | `admin-devices.js:9–16` |
| `devices` GET | — → `{devices:[{deviceId,state,createdAt,expiresAt,revokedAt,grants,lastEvent,accountLinkState?}]}` | `admin-devices.js:18–26` |
| `pairing-codes` POST | `{grants,codeTtlMs:300000,grantTtlMs:3600000,idempotencyKey}` → 201 `{pairingId,code,expiresAt}` | `admin-devices.js:57–65`; `backend/pairing-http.mjs:54–56` |
| `activation-codes` GET/POST | GET → `{codes:[metadata]}`; POST `{grants,idempotencyKey}` → 201 `{codes:[metadata+code]}`. Metadata: `{pairingId,createdAt,expiresAt,state,assignment}`; assignment menambah `mentorId` pada context | `admin-activation.js:5–10,24–31,37` |
| `devices/:id/revoke` POST | `{}` → `{deviceId,state,expiresAt,grants}` | `admin-client.js:47`; `backend/device-pairing.mjs:247–259` |
| `pairing-codes/:hash/revoke` POST | `{}` → `{pairingId,state}` | `admin-client.js:48`; `backend/device-pairing.mjs:235–244` |
| `backup-assignments` GET/POST | GET → `{candidates,assignments}`; POST `{deviceId,grants,reason,idempotencyKey}` → 201 assignment | `backend/backup-assignments.mjs:48,59–83` |
| `backup-assignments/:hash/close` POST | `{status:"ended"\|"revoked",reason}` → assignment dengan status/jejak penutupan | `backend/backup-assignments.mjs:86–93` |
| `accounts` GET/POST | GET → `{accounts:[{uid,email,state,revision,actions,grants,updatedAt}]}`; POST `{email,password,actions,grants}` → 201 `{uid}` | `backend/admin-accounts.mjs:45,60,64,76` |
| `accounts/:uid` POST | `{actions,grants,state,expectedRevision}` → `{updated:true}` | `admin-accounts.js:54`; `backend/admin-accounts.mjs:99` |
| `service-sessions` GET/POST | GET → `{services:[service]}`; POST `{id?,schoolId,date,groupIds,expectedRevision,idempotencyKey}` → `{service,duplicateSubmission}`; service=`{id,schoolId,date,groupIds,revision,canEdit,dateHistory}` | `backend/service-calendar.mjs:14,27,31,42,68` |

Galat server berbentuk `{error}`; duplikasi kode 409 menambah `duplicateSubmission` dan metadata **tanpa kode rahasia** (`backend/server.mjs:102–106`). UI tidak langsung menampilkan `error` server.

| Status | Teks persis pada client (`admin-client.js:21–22`) |
|---|---|
| 401 | “Sesi admin berakhir.” |
| 403 | “Izin Anda tidak mencakup permintaan ini.” |
| 400 | “Periksa email fiktif, kata sandi, tindakan dan cakupan yang dipilih.” |
| 409 | “Data sudah berubah. Muat ulang sebelum mencoba lagi.” |
| 429 | “Terlalu banyak permintaan. Coba lagi nanti.” |
| Lainnya, termasuk 405/413/503 | “Permintaan belum berhasil. Periksa koneksi dan kemungkinan email sudah dipakai.” |

Panel mengganti pesan tersebut: perangkat memakai pesan khusus izin/hasil belum pasti (`admin-devices.js:36–39`); aktivasi memakai “Hasil belum dapat dipastikan. Muat ulang atau ulangi penerbitan dengan permintaan yang sama.” (`admin-activation.js:18`); kalender 409 memakai “Jadwal atau izin sudah berubah. Muat ulang sebelum menyimpan lagi.” (`admin-calendar.js:16`); backup memakai pesan hasil belum pasti (`admin-backup.js:21`). Akun meneruskan pesan client (`admin-accounts.js:7`).

| Kontrak DOM yang dibaca tes | Cakupan tes yang ditemukan |
|---|---|
| `#admin-root[data-phase]`, `#admin-login`, `#admin-email`, `#admin-password`, `data-admin`, `data-admin-tab` | `tests/emulator/admin-login-ui.mjs:43–53` |
| `#admin-devices[data-state]`, `#device-issue-form`, `#device-school`, `#device-visit`, `data-device-field`, `data-device`, `#pairing-code-once`, `data-device-id`, `#admin-device-dialog`, `#device-confirm`, `#device-confirm-cancel` | `tests/emulator/device-management-ui.mjs:32–110`; `tests/admin-devices.test.mjs:13–59` |
| `#admin-activation[data-state]`, `data-activation`, `data-activation-code`, `data-pairing-id` | `tests/emulator/device-management-ui.mjs:35–44`; `tests/activation-ui.test.mjs:12–24` |
| `#admin-backup[data-state]`, `#backup-form`, `#backup-visit`, `#backup-device`, `#backup-reason`, `name=reason`, `data-backup-field`, `data-backup`, `data-backup-id` | `tests/emulator/backup-ui.mjs:23–31`; `tests/backup-ui.test.mjs:13–19` |
| `#admin-accounts`, `#account-form`, `#account-email`, `#account-password`, `#account-scopes`, `#account-feedback`, `#account-actions-error`, names `email/password/action/scope/state`, `data-account`, `data-uid` | `tests/emulator/admin-accounts-ui.mjs:26–42`; pembaca form: `admin-accounts.js:44–54` |
| `#admin-calendar[data-state]`, `#admin-service-form`, `#service-school`, `#service-date`, `data-calendar-field`, `data-calendar`, `data-service-id` | `tests/emulator/admin-accounts-ui.mjs:48`; pembaca: `secure-admin.js:72,80,107` |

**Belum ada padanan langsung di `msa-*`:** penerbitan kode, daftar/pencabutan perangkat legacy, backup, akun PIC legacy, serta jadwal `serviceSessions`. `msa-core` memakai organisasi/program (`msa-core.js:9–14`); `msa-events` memakai model Stage 9 (`msa-events.js:7`), sehingga bukan pengganti otomatis.

**Daftar cutover E:**

| Berkas | Perubahan yang diperlukan setelah B/C disetujui |
|---|---|
| `admin-server.mjs:14–19` | Ganti pemetaan `/`, `/index.html` dan daftar aset legacy dengan halaman/modul tujuan; jangan menghapus API |
| `admin-server.mjs:72,76,89,97` | Tentukan kompatibilitas `/username.html`, ubah pemetaan `admin.html` dan injeksi `data-username-pilot` |
| `admin-server.mjs:98` | Ganti target injeksi tautan recovery sesuai halaman baru |
| `msa-session.js:47,133` | Perbarui ikon dan kelompok navigasi `/username.html` |
| `backend/msa-portal-session.mjs:44` | Ganti modul legacy dengan tujuan B/C; pertahankan pemeriksaan otorisasi |
| Tes | Sesuaikan `admin-login`, `msa-branding`, `msa-portal`, `auth-pilot-browser`, `msa-portal-browser`, serta empat tes browser pada tabel DOM |

`msa-users.html` sudah tersedia (`admin-server.mjs:20`); migrasi A tidak boleh diasumsikan masih memakai `a1.html`.

**Rekomendasi:** pensiunkan lima placeholder; pertahankan Jadwal melalui C. Risiko pensiun: kebutuhan laporan/data siswa tetap belum terpenuhi. Membangun ulang memerlukan API admin berizin dan pengujian privasi baru—bukan migrasi tampilan semata.

**Perubahan/berkas:** tidak ada; empat perubahan lokal tetap dipertahankan.  
**Verifikasi:** inspeksi sumber selesai; tes dan pemeriksaan cakupan indeks ditolak hook `READ_ONLY_WORKER`.

Emulator/browser tidak dijalankan. Kesetaraan fungsi dan keamanan runtime belum terverifikasi.