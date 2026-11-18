# 2DR: API direktori relawan (backend + emulator), brief untuk worker Sonnet 5.5

Dari: Claude (orkestrator) · Untuk: worker Sonnet 5.5 (write, workspace aktif, **boleh shell untuk menjalankan tes**) · Baseline: `02edddf` + perubahan 2E yang belum di-commit · Tanggal: 18 November 2026
Penugasan lintas area eksplisit dari pengguna: worker Sonnet mengerjakan backend paket ini. UI (`msa-volunteers.html`) adalah paket terpisah.
Acuan mengikat: `AGENTS.md`; `docs/msa-plan/SPEC-fase2.md` §0, §1, §2 (baris `msaVolunteers`/`msaVolunteerContacts`), §3 2D; ADR-001 §12 (§12.2, §12.8); brief mockup `docs/msa-plan/mockup/M4-relawan-undangan.md` layar A; pola kode 2A `backend/msa-partners.mjs` + `backend/msa-route.mjs`.

## Mengapa bukan "Undangan + RSVP" dulu
Default stage berikutnya adalah 2E Undangan + RSVP, tetapi prasyaratnya belum ada di kode: SPEC §5 menyatakan 2E bergantung pada 2D (direktori relawan) dan 2C. Hasil pemeriksaan kode 18 November 2026:
- Tidak ada koleksi `msaVolunteers`/`msaVolunteerContacts`, tidak ada catatan persetujuan kontak, tidak ada rute relawan (grep `backend/`, `tests/`).
- `volunteers:read`, `volunteer-contact:read`, `volunteers:write` dan `invitations:send` masih di objek `planned` pada `backend/msa-authz.mjs` (baris 28–32), jadi `evaluate` menolak semuanya ("Izin belum tersedia.").
- Undangan memerlukan nomor/email relawan dan persetujuan "boleh dihubungi" (SPEC §3 2D–2E, M4 layar B: relawan tanpa persetujuan tidak dapat dipilih). Tanpa 2D, 2E harus mengarang sumber kontak sendiri.
- Template pesan (`templates:read|write`) bahkan belum ada di katalog.
Paket "2D" di riwayat commit (`309262a`) adalah mutasi Mentor + PIC program, bukan direktori relawan. Karena itu stage terdekat yang layak adalah **2DR: API direktori relawan**. 2E Undangan + RSVP menyusul setelah 2DR lulus.

## Masalah
Staf tidak punya tempat menyimpan profil relawan (minat, keahlian, kanal pilihan, persetujuan dihubungi) dan kontaknya. Akun relawan sudah ada lewat pendaftaran/tinjauan A1/A2 (`msaAccounts`), dan keanggotaan organisasi lewat pemberian peran (`msaRoleGrants`), tetapi belum ada profil pelayanan di atas akun itu. Tujuan paket: API berizin untuk membuat, membaca, mengubah dan menonaktifkan profil relawan per organisasi, dengan kontak terpisah dan hanya untuk kategori staf ke atas.

## Tujuan (hanya bila `ABC_MSA_AUTHZ==='1'` + `ABC_MSA_AUTHZ_M3==='1'` + namespace `test-*`; tanpa jalur legacy, pola gerbang `api.partners.enabled` di `backend/msa-auth.mjs`)
1. **Katalog izin.** Pindahkan `volunteers:read`, `volunteer-contact:read`, `volunteers:write` dari `planned` ke `active` di `backend/msa-authz.mjs` (cakupan `['organization']` tetap). Tambahkan ketiganya ke peran sistem `org-manager`, `supervisor`, `staff` (SPEC §1). `volunteer`, `leader`, `org-viewer` tidak mendapatnya. `invitations:send` **tetap planned**. Aturan kategori untuk `volunteer-contact:read` sudah ada di `evaluate` (baris 163); jangan diubah.
2. **Model data** (keputusan desain, lihat bagian akhir): satu dokumen per pasangan organisasi–akun, ID `coreMembershipId(org,uid)` dari `backend/msa-core.mjs`.
   - `msaVolunteers/{id}`: `id`, `uid`, `organizationId`, `displayName` (salinan `fullName ?? username` akun saat disimpan), `status: active|inactive`, `interests[]` dan `skills[]` (masing-masing ≤20 teks 1–60 karakter, unik setelah trim), `preferredChannel: whatsapp|email|none`, `consent{contact:boolean, recordedAt, recordedBy, note}` (`recordedAt`/`recordedBy` diisi server **hanya ketika `consent.contact` atau `note` berubah**; `note` 0–300 karakter), `revision`, `createdAt/By`, `updatedAt/By`.
   - `msaVolunteerContacts/{id yang sama}`: `uid`, `organizationId`, `whatsapp?` (`/^\+?[0-9]{7,20}$/`), `email?` (pola `saveContact` mitra), `revision`, metadata.
   - `msaVolunteerAudit`, `msaVolunteerReceipts` mengikuti pola `msaPartnerAudit`/`msaPartnerReceipts`. Audit kontak **hanya fakta** (revisi lama/baru, ada/tidaknya WhatsApp/email), tanpa nilai dan tanpa alasan teks bebas (sama dengan komentar di `msa-partners.mjs` baris 50).
   - Arsip, bukan hapus: `status:'inactive'`. ID dan riwayat tetap.
3. **Modul baru `backend/msa-volunteers.mjs`** dengan `createMsaVolunteers({db,root,auth,core,assertLocal,now})`, meniru struktur `createMsaPartners`: `enabled()`, `rows()` dengan batas 200 + galat 409, `access(tx,actor,org,permission,at)` lewat `loadSnapshot` + `evaluate` (tanpa pemeriksaan izin sendiri), `mutate()` dengan `coreMutationInput` (requestId, `expectedRevision`, alasan, `confirmed`), tanda terima idempoten, otorisasi diperiksa ulang tepat sebelum menulis, audit di transaksi yang sama. Fungsi:
   - `list(actor,org,filter)` (`volunteers:read`): filter `q` (nama), `status`, `interest`, `channel`; respons baris tanpa kontak dan tanpa `consent.note`: `{id,uid,displayName,status,interests,skills,preferredChannel,contactAllowed:consent.contact===true,revision,updatedAt}` + `activeCount`.
   - `detail(actor,org,uid)` (`volunteers:read`): profil lengkap termasuk `consent` dan riwayat penugasan baca-saja dari `msaAssignments` (`uid` sama, `resource.organizationId===org`; field `id,type,resource,validFrom,validUntil,status`, tanpa data pemberi). Riwayat undangan belum ada (2E): kirim `invitations: []` agar kontrak stabil.
   - `candidates(actor,org,{q})` (`volunteers:write`): akun yang bisa dibuatkan profil: aktif, identitas terverifikasi, punya sumber aktif di organisasi itu (tiru `target()` di `backend/msa-assignments.mjs`: `core.authority.subject`, `authProvider`, `loadSnapshot`, `hasOrganizationSource`), belum punya profil; maks 20, `q` minimal 2 karakter. Kembalikan `{uid,displayName}` saja.
   - `save(actor,org,uid,value)` (`volunteers:write`): buat/ubah profil. Saat membuat, akun harus lolos syarat `candidates`; saat mengubah status ke `active` lagi, syarat yang sama diperiksa ulang. `uid` dan `organizationId` tidak dapat dipindah.
   - `contact(actor,org,uid)` (`volunteer-contact:read`) dan `saveContact(actor,org,uid,value)` (`volunteers:write` **dan** `volunteer-contact:read`, pola `contact:true` di `mutate` mitra). Profil harus ada di organisasi itu.
4. **Rute** di `backend/msa-route.mjs`: fungsi `volunteersRoute` dipanggil dari `partnersRoute` (seperti `assignmentsRoute` di baris 13), sehingga `backend/server.mjs` tidak berubah. Pola path: `/api/stage9a/organizations/:org/volunteers` (GET daftar), `/volunteers/candidates` (GET), `/volunteers/:uid` (GET detail, POST simpan), `/volunteers/:uid/contact` (GET, POST). Aktor, `requireAdminOrigin`, `filter()` parameter tunggal, `json()` dan 405 meniru `partnersRoute`. Pesan galat bahasa Indonesia ("Direktori relawan uji tidak aktif.", "Akses direktori relawan ditolak.", "Parameter relawan tidak valid.", "Data relawan tidak valid.", "Kontak relawan tidak valid.").
5. **Pemasangan** di `backend/msa-auth.mjs`, di blok `ABC_MSA_AUTHZ`+`ABC_MSA_AUTHZ_M3`+`test-*` yang sudah ada: `api.volunteers` dengan import malas dan `api.volunteers.enabled` (pola baris 134–137).

## Tidak boleh
- Membuat akun baru, mengubah `msaAccounts`, kategori, grant atau penugasan. Profil hanya lapisan di atas akun.
- Mengirim kontak relawan di respons `list`, `detail`, `candidates`, log, audit atau pesan galat. Kontak hanya lewat rute `/contact`.
- Mengaktifkan `invitations:send`, membuat koleksi undangan/template, atau rute RSVP (paket 2E).
- Lintas organisasi: profil organisasi A tidak terbaca/terubah lewat organisasi B; akun tanpa sumber aktif di organisasi itu tidak dapat diprofilkan.
- Halaman/UI, modul portal `/msa-volunteers.html` di `msa-access.mjs` (paket UI), self-service relawan "Preferensi saya" (M4 layar E, paket lanjutan).

## Berkas yang boleh ditulis
`backend/msa-volunteers.mjs` (baru), `backend/msa-route.mjs`, `backend/msa-auth.mjs` (hanya blok pemasangan), `backend/msa-authz.mjs` (hanya katalog `active`/`planned` dan daftar izin tiga peran sistem), `tests/msa-volunteers.test.mjs` (baru, unit dengan Firestore tiruan, pola `tests/msa-partners.test.mjs`), `tests/msa-authz.test.mjs` (hanya bila asersi katalog perlu diperbarui; catat lama → baru), `tests/emulator/msa-volunteers.test.mjs` (baru, pola `tests/emulator/msa-partners.test.mjs` + `msa-authz-fixture.mjs`), `tests/stage3.mjs` (opsi `--volunteers`, pola `--partners`/`--program-pic`), laporan `docs/status/2026-11-18-claude-2dr-worker.md`.
Dilarang: `backend/msa-events.mjs`, `msa-calendar.mjs`, `msa-access.mjs`, `msa-assignments.mjs`, `msa-partners.mjs`, `msa-core.mjs`, `msa-authz-store.mjs`, `backend/server.mjs`, `admin-server.mjs`, `firestore.rules`, `package.json`, semua UI/`msa-*.html|js|css`, `.agents/`, `AGENTS.md`, `PROJECT_STATUS.md`.

**Perubahan lokal yang wajib dipertahankan:** hasil 2E belum di-commit (`backend/msa-access.mjs`, `msa-calendar.mjs`, `msa-events.mjs`, `tests/msa-authz-store.test.mjs`, `tests/stage3.mjs` opsi `--program-pic`, `tests/emulator/msa-program-pic.test.mjs`) dan perubahan tugas lain (`.agents/hooks/*`, `AGENTS.md`, `msa-sheet-templates`, `msa-shell.css`, `xlsx.js`, dll.). Di `tests/stage3.mjs` tambahkan opsi Anda di samping `--program-pic` tanpa menghapusnya. Jangan reset, stash, checkout atau menimpa berkas tersebut.

## Tes wajib (data fiktif, namespace `test-*`)
Unit (`tests/msa-volunteers.test.mjs`) dan emulator HTTP nyata (`tests/emulator/msa-volunteers.test.mjs`):
- Staf/supervisor/pengelola organisasi A: buat, baca, ubah, nonaktifkan, aktifkan ulang profil; idempotensi (requestId sama → hasil sama; sidik berbeda → 409); `expectedRevision` basi → 409; alasan/konfirmasi kosong → 400.
- `candidates`: hanya akun aktif terverifikasi dengan sumber aktif di organisasi A, tanpa profil; akun organisasi B, akun nonaktif/tidak terverifikasi dan akun tanpa grant tidak muncul dan tidak dapat diprofilkan (403).
- Kontak: kategori `staff`/`supervisor` membaca dan menyimpan; kategori `volunteer` dengan peran `org-manager` ditolak (403) membaca **dan** menyimpan; nomor/email fiktif (mis. `+628123450000`, `fiktif@example.test`) tidak muncul di `list`, `detail`, `candidates`, maupun `msaVolunteerAudit`.
- Persetujuan: mengubah `consent.contact` mengisi `recordedAt`/`recordedBy` dari server; nilai klien untuk keduanya ditolak (400); `list` hanya membawa `contactAllowed`.
- Izin: peran `volunteer` dan `org-viewer` ditolak semua rute; organisasi B ditolak; penugasan `program-pic`/`event-pic` tidak memberi akses direktori; Superadmin absolut boleh.
- Riwayat: `detail` menampilkan penugasan akun itu di organisasi A saja; `invitations` berupa array kosong.
- Batas: 201 profil → 409; parameter ganda/tak dikenal → 400; metode lain → 405.
- Gerbang: `ABC_MSA_AUTHZ_M3=0` → 503; flag mati → rute tidak aktif dan tidak ada koleksi relawan tertulis.
- Katalog: `invitations:send` tetap `planned` dan ditolak bahkan untuk Superadmin.
Regresi wajib lulus: `--partners`, `--assignments`, `--program-pic`, `--authz`, `--stage9a`, `--stage8`, serta `node --test tests/msa-authz.test.mjs tests/msa-authz-store.test.mjs tests/msa-access.test.mjs tests/msa-partners.test.mjs`.

## Verifikasi dan aturan
- Mulai dengan `git rev-parse --show-toplevel`, `git branch --show-current`, `git status --short`; root harus `D:\Work\ABC Ministry Service App\abc-ministry-service-app`, branch `development`. Baca kode nyata sebelum menyunting (`msa-partners.mjs`, `msa-route.mjs`, `msa-assignments.mjs` fungsi `target`/`candidates`, `msa-authz.mjs`, `msa-auth.mjs` baris 128–138, fixture emulator). Jangan menebak nama fungsi.
- Shell boleh untuk menjalankan tes: `node --check <berkas>`, `node --test tests/msa-volunteers.test.mjs`, `node tests/stage3.mjs --volunteers` dan opsi regresi di atas (satu opsi per perintah; runner memakai emulator, port dan data sekali pakai sendiri). Jangan menghentikan proses atau memakai port milik pihak lain. Jangan menjalankan `npm install`, perintah Git yang menulis, deploy, atau `bd`.
- Tanpa dependensi baru. Tidak commit, push, merge, atau mengganti branch.
- Teks yang dipakai assertion tes lama hanya diubah bersama tesnya, dengan catatan lama → baru.
- Laporan `docs/status/2026-11-18-claude-2dr-worker.md` (template `docs/status/_TEMPLATE.md`): Perubahan, **Kontrak yang berubah** (izin baru aktif, peran sistem, rute dan bentuk respons), **Kebutuhan integrasi** (`server.mjs`/`sw.js`/`package.json` seharusnya tidak; usulan baris `PROJECT_STATUS.md`), **Serah terima**, tes yang benar-benar dijalankan dengan hasil, asumsi yang belum terverifikasi, dan usulan Summary/Description commit.

## Keputusan desain yang diambil orkestrator (dapat ditinjau pengguna)
1. **2DR sebelum 2E**: undangan butuh kontak dan persetujuan relawan yang belum ada; izin relawan masih planned.
2. **Profil per organisasi** (`coreMembershipId(org,uid)`), menyimpang dari SPEC §2 (`msaVolunteers/{uid}` + `organizationIds[]`): mengikuti keputusan "mitra per organisasi" dan ADR skenario 5 (tanpa pewarisan lintas organisasi), dan mencegah staf organisasi A menimpa minat/persetujuan yang dicatat organisasi B. Konsekuensi: relawan di dua organisasi punya dua profil dan dua catatan kontak.
3. **Kontak dokumen terpisah dengan izin terpisah** dan audit tanpa nilai, sama dengan mitra 2A.
4. **Persetujuan dicatat staf** (siapa/kapan diisi server); self-service relawan ditunda ke paket lanjutan.
5. **Hanya backend + tes emulator**; halaman `msa-volunteers.html` dan modul portal menyusul sebagai paket UI.
