# Spesifikasi Fase 2: pelayanan dan relawan (2A–2E)

Dari: Claude (orkestrator) · Tanggal: 16 November 2026 · Status: **SPESIFIKASI / PLANNED**, bukan izin implementasi; tiap paket tetap butuh persetujuan pengguna dan pilihan worker.
Acuan: `docs/msa-plan/BRIEF.md` §3E (delegasi supervisor), §4 (layanan + mitra + katalog boneka), §5 (relawan + komunikasi); ADR-001 (`adr/ADR-001-model-izin.md`, terutama §2.6, §3, §12); grand plan §4 Fase 2 dan 2H; kamus `schema-sheets-v1.md`; riset H1 (`docs/status/2026-11-14-claude-h1-riset-kelayakan.md`).
Di luar dokumen ini: 2F rundown (spesifikasi: [SPEC-2F-rundown.md](SPEC-2F-rundown.md)), 2G impor riwayat, 2H workbook (sudah dirinci di grand plan).

## 0. Prasyarat dan aturan yang mengikat
- Semua pemeriksaan izin modul baru lewat `msa-authz` (`evaluate` + `loadSnapshot`), bukan pemeriksaan sendiri. Modul baru tidak punya jalur legacy, jadi hanya hidup bila `ABC_MSA_AUTHZ=1` dan `ABC_MSA_AUTHZ_M3=1` (namespace `test-*`) sampai Production Readiness.
- Organisasi dan program memakai `msaCoreOrganizations`/`msaCorePrograms` yang ada; event memakai `msaServiceEvents` (Stage 9) yang **diperluas**, bukan model kedua.
- Pola mutasi yang ada: `expectedRevision`, `requestId` + tanda terima idempoten, alasan wajib untuk perubahan sensitif, audit di transaksi yang sama, otorisasi diperiksa ulang tepat sebelum menulis, kueri ≤200 dengan galat 409.
- Data kontak (mitra dan relawan) adalah data pribadi: hanya dikirim ke klien yang memegang izin `*-contact:read`, tidak masuk log, audit menyimpan fakta perubahan tanpa nilai kontak, ekspor terpisah dan berizin.
- Tidak ada data anak di Fase 2. Jumlah peserta anak/dewasa adalah angka agregat, bukan identitas.
- Teks UI bahasa Indonesia, komponen Pil, mobile-first 360 px, label tugas (bukan nama peran teknis) untuk non-Superadmin (ADR §2.6).

## 1. Perubahan katalog izin (ADR §3)
Diaktifkan bertahap, satu paket satu langkah (status `planned` → `active` di `backend/msa-authz.mjs`):

| Izin | Cakupan | Paket | Catatan |
|---|---|---|---|
| `partners:read` | organization | 2A | Nama mitra, jenis, alamat umum, riwayat pelayanan |
| `partners:write` | organization | 2A | Buat/ubah/arsipkan mitra |
| `partner-contact:read` | organization, event | 2A | Nomor/email kontak mitra; `event-pic` mendapatnya hanya untuk mitra event itu |
| `stories:read`, `stories:write` | organization | 2B | **Baru** di katalog: katalog cerita panggung boneka |
| `team:read` | event | 2B/2C | Keputusan D3: aktif di 2C bersama penugasan tim |
| `assignments:manage` | organization, program | 2C | Sudah aktif; dipakai layar Assignment Manager |
| `volunteers:read` | organization | 2D | Nama, status, minat, riwayat |
| `volunteer-contact:read` | organization | 2D | WhatsApp/email relawan |
| `volunteers:write` | organization | 2D | Ubah profil relawan (bukan akun) |
| `invitations:send` | organization, event | 2E | Membuat undangan dan mencatat status kirim; **tidak** otomatis untuk `event-pic` (brief §5) |
| `partners:kinds:manage` | platform | 2A | Superadmin menambah/mengubah jenis mitra |
| `divisions:manage` | organization, program | 2C | Kategori staf ke atas (keputusan §6) |
| `templates:read`, `templates:write` | organization | 2E | Tulis: kategori staf ke atas |

Peran sistem: `org-manager`, `supervisor`, `staff` mendapat izin baca + tulis yang sesuai; `volunteer` tidak mendapat izin direktori. Kategori `volunteer` tidak pernah mendapat `*-contact:read` atau `invitations:send` (aturan baru serupa §12.8; diuji).

## 2. Model data (Firestore, namespace yang sama)

| Koleksi | Field utama | Paket |
|---|---|---|
| `msaPartners/{partnerId}` | `organizationId`, `name`, `kind: church\|school\|foundation\|community\|other`, `area` (kota/kecamatan), `addressNote?`, `status: active\|archived`, `revision`, `createdBy`, `updatedAt` | 2A |
| `msaPartnerContacts/{contactId}` | `partnerId`, `organizationId`, `name`, `role` (mis. "Gembala", "Kepala sekolah"), `whatsapp?`, `email?`, `primary`, `status`, `revision` | 2A |
| `msaStories/{storyId}` | `organizationId`, `title`, `theme?`, `audience: children\|family\|adult`, `language`, `durationMinutes?`, `format` (panggung boneka/drama/lain), `equipmentNote?`, `status`, `revision` | 2B |
| `msaServiceEvents/{eventId}` (diperluas) | tambahan: `partnerId?`, `partnerContactId?` (rujukan, bukan salinan kontak), `partnerSnapshot{name}` (nama saat event, untuk riwayat), `theme?`, `storyIds[]`, `activityType?`, `targetChildren?`, `targetAdults?`, `childrenServed?`, `adultsServed?` (kosong ≠ nol), `teamSize` (dihitung dari penugasan), `notes?`, `evaluation?`, `followUp?`, `documentationUrl?`, `timeNotes?` | 2B |
| `msaAssignments/{id}` (ADR §6, sudah ada) | jenis baru: `event-team` (sudah ada), `event-division` (`division` teks bebas dari DAFTAR program, mis. "Panggung boneka", "Konsumsi"), `program-pic` (cakupan program) | 2C |
| `msaVolunteers/{uid}` | profil di atas akun A1/A2 yang ada: `uid`, `organizationIds[]`, `displayName`, `status: active\|inactive`, `interests[]`, `skills[]`, `preferredChannel: whatsapp\|email\|none`, `consent{contact:bool, recordedAt, recordedBy, note}`, `revision` | 2D |
| `msaVolunteerContacts/{uid}` | `whatsapp?`, `email?` (dipisah agar izin baca berbeda), `revision` | 2D |
| `msaInvitations/{id}` | `eventId`, `organizationId`, `volunteerUid`, `channel: whatsapp\|email`, `messageStatus: draft\|opened-by-staff\|marked-sent\|failed`, `invitationStatus: pending\|accepted\|declined\|tentative\|expired`, `assignmentId?`, `createdBy`, `history[]` (status, oleh, kapan, catatan), `revision` | 2E |
| `msaMessageTemplates/{id}` | `organizationId`, `kind: invitation\|reminder`, `body` dengan placeholder `{nama}`, `{pelayanan}`, `{tanggal}`, `{jam}`, `{lokasi}`, `{tautanRsvp}`, `status`, `revision` | 2E |

Aturan model:
- ID mitra/cerita/undangan stabil; arsip, bukan hapus. Event lama tetap menunjuk mitra yang diarsipkan.
- `partnerSnapshot.name` disimpan saat event dibuat/diubah agar rekap riwayat tetap benar bila mitra berganti nama; kontak **tidak** di-snapshot.
- Empat status dipisah (brief §5): pesan (`messageStatus`), undangan (`invitationStatus`), penugasan (`msaAssignments.status`), kehadiran aktual (absensi relawan; di luar Fase 2, dicatat sebagai sisa).
- Jumlah tim dihitung dari penugasan aktif `event-team`/`event-division`/`event-pic`, terpisah dari `childrenServed`/`adultsServed`.

## 3. Paket kerja

### 2A Direktori mitra (mockup M2)
- API (di bawah prefiks Stage 9, mis. `/api/stage9c/organizations/:org/partners`): daftar + cari (nama, jenis, area, status), detail + riwayat pelayanan (event yang menunjuk mitra), buat/ubah/arsipkan, kontak CRUD terpisah.
- Respons daftar tanpa kontak; kontak hanya pada rute kontak dengan `partner-contact:read`.
- Deteksi duplikat lunak saat membuat (nama ternormalisasi + area sama → peringatan, bukan blokir).
- UI: halaman `msa-partners.html` (Modul → Ruang kerja).

### 2B Event diperluas + katalog cerita (mockup M2)
- Formulir event Stage 9 mendapat bagian: Mitra (pilih dari direktori, atau "Tanpa mitra"), Kontak mitra (hanya bila berizin), Tema, Cerita panggung boneka (banyak, dari katalog), Jenis kegiatan, Target peserta, dan setelah pelayanan: Peserta anak/dewasa aktual, Evaluasi, Tindak lanjut, Dokumentasi.
- Ukuran tim tampil terpisah dan berasal dari penugasan (2C), tidak diketik.
- Katalog cerita: halaman `msa-stories.html` sederhana (daftar, tambah, arsip).
- Kontrak Stage 9 lama tetap; field baru opsional dan aditif.

### 2C Assignment Manager (mockup M3)
- Layar supervisor `msa-assignments.html`: tab "Pelayanan" (tugaskan PIC pelayanan, tim, divisi per event), "Program" (PIC program), "Mentor" (tugaskan/ganti Mentor kelompok lewat adapter `defaultMentorAssignments` bertanggal efektif; riwayat dan snapshot Mentor tidak disalin, AGENTS.md).
- Label tugas, bukan nama peran: "Tugaskan Mentor", "Tugaskan PIC Pelayanan", "Tambah ke tim".
- Validasi server: §12.2 (`validUntil` ≤ batas jenis dan hak pemberi; delegasi satu tingkat), cakupan subset hak pemberi, penerima harus akun aktif terverifikasi di organisasi itu, alasan wajib, audit. Pemberi tidak pernah melihat katalog peran.
- Status penugasan: Aktif, Berakhir, Dicabut, Perlu ditugaskan ulang (pemberi kehilangan hak).
- Menutup skenario penerimaan 2 (ADR §8).

### 2D Direktori relawan (mockup M4)
- Profil relawan di atas akun yang ada (tidak membuat akun baru; akun tetap lewat alur pendaftaran/tinjauan A1/A2).
- Daftar + filter (status, minat, organisasi), detail dengan riwayat penugasan dan undangan; kontak hanya dengan `volunteer-contact:read`.
- Persetujuan kontak dicatat (siapa, kapan, catatan); relawan tanpa persetujuan tidak dapat diundang lewat kanal itu.
- Relawan sendiri dapat melihat dan mengubah minat/preferensi/persetujuannya di halaman Akun (data dirinya saja).

### 2E Undangan + RSVP manual (mockup M4)
- Alur (brief §5, riset H1: tanpa API pesan berbayar dulu): buka event → pilih relawan (yang setuju dihubungi) → pilih kanal → pratinjau pesan dari template → tombol "Buka WhatsApp" (`https://wa.me/<nomor>?text=`) atau "Buka email" (`mailto:`) di perangkat staf → staf menandai "Sudah dikirim" → relawan menjawab lewat tautan RSVP bertoken (sekali pakai per undangan, tanpa login, hanya Ya/Tidak/Mungkin + catatan) atau staf mencatat jawaban manual.
- Menerima undangan **membuat penugasan `event-team`** (diotorisasi atas nama pengundang, dicek ulang saat itu), bukan sebaliknya.
- Pusat komunikasi minimal: per event, daftar undangan per status + tindak lanjut; pengingat = undangan baru berjenis reminder (tanpa antrean otomatis).
- Tanpa pengiriman otomatis, tanpa otomasi WhatsApp tidak resmi.

## 4. Tes penerimaan Fase 2
- Skenario ADR §8 #2 (supervisor menugaskan mentor) lewat HTTP.
- Izin: volunteer tidak melihat kontak mitra/relawan dan tidak dapat mengundang; PIC event membaca kontak mitra event itu saja; `invitations:send` tidak ikut `event-pic`.
- Undangan: empat status terpisah; token RSVP sekali pakai, kedaluwarsa, tidak membocorkan data lain; menerima → penugasan dibuat dan dicek ulang; menolak → tidak ada penugasan.
- Mitra: arsip tidak memutus event lama; snapshot nama tetap.
- Regresi: Stage 8/9 dan tes browser portal lulus dengan flag mati dan hidup.

## 5. Urutan, worker dan mockup
| # | Paket | Bergantung pada | Mockup | Worker (usulan) |
|---|---|---|---|---|
| 1 | Brief mockup M2, M3, M4 | spesifikasi ini | — | Orkestrator (dokumen ini) → sesi Artifact pengguna |
| 2 | 2A API + UI | M2 dipilih | M2 | backend Codex/Sonnet, UI Sonnet |
| 3 | 2C API + UI | M3 dipilih; dapat paralel dengan 2A (berkas tidak beririsan) | M3 | sama |
| 4 | 2B | 2A | M2 | sama |
| 5 | 2D | — (paralel 2B) | M4 | sama |
| 6 | 2E | 2D, 2C | M4 | sama |

## 6. Keputusan pengguna (16 November 2026)
1. **Mitra per organisasi.** Tiap organisasi punya direktori sendiri; tidak ada pewarisan lintas organisasi.
2. **Jenis mitra** awal: Gereja, Sekolah, Yayasan, Komunitas, Lainnya, **dan dapat ditambah manual oleh Superadmin** di dasbor Superadmin. Model: `msaPartnerKinds/{kindId}` (`label`, `status`, `order`, `revision`) dengan lima jenis bawaan (ID tetap, label dapat diganti, diarsipkan bukan dihapus). Izin `partners:kinds:manage` cakupan platform. `msaPartners.kind` menyimpan `kindId`.
3. **Daftar divisi tim per program dikelola staf ke atas**, rencananya yang bertanda **fulltimer**. Model: tag akun `msaAccounts.tags[]` (mis. `fulltimer`), ditetapkan dan beraudit seperti kategori (§12.8). Izin `divisions:manage` untuk `staff`/`supervisor`/`org-manager`, dengan evaluator mewajibkan kategori `staff` ke atas. Divisi: `msaDivisions/{id}` (`organizationId`, `programId?`, `label`, `order`, `status`, `revision`).
4. RSVP: **menunggu keputusan** (§6a).
5. **Template pesan per organisasi**, mudah dibuat dan diubah staf ke atas: izin `templates:write` (kategori `staff` ke atas), `templates:read` untuk pengirim undangan; editor dengan sisipan placeholder, pratinjau langsung dan riwayat revisi.

### 6a. Pilihan RSVP (perlu keputusan)
| | A. Tautan bertoken tanpa login | B. Wajib masuk portal | C. Hibrid (usulan) |
|---|---|---|---|
| Cara | Tautan unik di pesan WhatsApp langsung menampilkan ringkasan + tombol Bersedia/Tidak bisa/Mungkin | Tautan membuka portal; relawan masuk dulu | Tautan cukup untuk **menjawab**; detail lanjutan (tim, kontak PIC, rundown) hanya setelah masuk |
| Kemudahan relawan | Paling mudah, satu ketukan | Paling berat: perlu username/kata sandi; banyak relawan belum punya akun aktif | Mudah untuk menjawab |
| Kepastian identitas | Lemah: tautan yang diteruskan bisa dipakai orang lain | Kuat | Sedang; jawaban ditandai "via tautan" dan staf dapat mengonfirmasi |
| Data yang terbuka | Nama pelayanan, tanggal, jam, lokasi umum saja | Sesuai izin akun | Sama dengan A sebelum masuk |
| Pengaman | Token acak per undangan, jawaban bisa diubah sampai batas waktu, kedaluwarsa (mis. H-1), dapat dicabut staf, pembatasan laju | Sesi portal biasa | A, ditambah: "Bersedia" membuat penugasan tim tanpa izin baca data sampai relawan masuk |
| Cocok untuk | Relawan baru/jarang | Staf/relawan inti | Campuran |

Usulan: **C**. Jawaban lewat tautan tidak pernah memberi akses data.

**Keputusan RSVP (16 November 2026): C Hibrid.** Tautan bertoken cukup untuk menjawab; jawaban tidak pernah membuka data; detail tim, kontak PIC dan rundown hanya setelah masuk portal.

### 6b. Tag akun ala Discord (keputusan 16 November 2026)
- **Pengelola divisi wajib kategori staf ke atas dan bertag `fulltimer`.** Evaluator memeriksa keduanya untuk `divisions:manage`.
- **Tag adalah data, dikelola seperti peran Discord:** katalog `msaTags/{tagId}` (`label`, `color`, `description`, `status`, `order`, `revision`; ID tetap, diarsipkan bukan dihapus) dan pemasangan `msaAccountTags/{uid_tagId}` (`uid`, `tagId`, `organizationId?`, `assignedBy`, `reason`, `status`, `accountRevision`, `revision`), beraudit.
- **Mendefinisikan jenis tag** (buat/ubah/arsip tag, termasuk `fulltimer`): hanya **dev** (`tags:define`, cakupan platform).
- **Memasang/melepas tag ke akun:** Superadmin/dev dan **supervisor** (`tags:assign`). Supervisor hanya pada akun di organisasi dalam kewenangannya, hanya tag yang ditandai "boleh dipasang supervisor", dan tidak pada dirinya sendiri. Tiap tag punya tingkat pemasangan (`assignableBy: superadmin|manager|supervisor`; keputusan pengguna setelah mockup M3F): `manager` = pengelola organisasi (`org-manager`) dan Superadmin, `supervisor` = juga supervisor.
- Tag tidak memberi izin sendiri; ia hanya syarat tambahan yang dibaca evaluator (seperti kategori §12.8). Layar pengelolaan tag masuk Role Editor Fase 5; sebelum itu cukup halaman sederhana di dasbor Superadmin.
- **"Dev" = Superadmin** (konfirmasi pengguna 16 November 2026): sebutan untuk Superadmin absolut K1 (`platform-superadmin`), yaitu pengguna sendiri. Tidak ada peran `platform-dev` terpisah; `tags:define` dan `partners:kinds:manage` hanya milik `platform-superadmin`.

### 6c. PIC program (keputusan 17 November 2026)
- Paket izin `program-pic`: `programs:read` + `events:read`, `events:create`, `events:edit` dalam program itu; **tanpa** publish/batal dan tanpa `assignments:manage`.
- Batas masa: **maksimal 1 tahun** sejak mulai, juga dibatasi kewenangan pemberi (§12.2); diperpanjang dengan menugaskan ulang. Menggantikan jalan pintas `deadline:'program-end'` di `backend/msa-authz.mjs` (paket Codex berikutnya).

## 7. Pertanyaan awal (dijawab di §6)
1. Jenis mitra: cukup gereja, sekolah, yayasan, komunitas, lainnya?
2. Apakah mitra dibagi per organisasi (ABC dan Yayasan masing-masing punya direktori sendiri) atau satu direktori bersama dengan izin per organisasi? Spesifikasi ini mengusulkan **per organisasi** (tanpa pewarisan lintas organisasi, ADR skenario 5).
3. Divisi tim per program (mis. Panggung boneka, Konsumsi, Dokumentasi): siapa yang mengelola daftarnya, supervisor atau Superadmin?
4. RSVP tanpa login lewat tautan bertoken: boleh, atau relawan wajib masuk portal?
5. Template pesan: satu template per organisasi cukup, atau per program?

## Kontrak yang berubah
Belum ada (dokumen). Usulan aditif: field opsional `msaServiceEvents`, koleksi baru di §2, izin baru `stories:*`.

## Kebutuhan integrasi
Brief mockup M2–M4 di `docs/msa-plan/mockup/`. `PROJECT_STATUS.md` dan grand plan diperbarui integrator setelah pengguna memilih arah.

## Serah terima
Dokumen saja; tidak ada kode diubah.
