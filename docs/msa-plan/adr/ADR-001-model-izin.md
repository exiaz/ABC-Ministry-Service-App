# ADR-001 — Model izin terpadu MSA

Status: **DISETUJUI ARAHNYA oleh pengguna (14 November 2026)**, keputusan K1–K6 di bagian 10. Tinjauan adversarial Codex (1B) selesai 15 November 2026; delapan temuan diterima dan dijawab di **bagian 12** (mengikat). Siap untuk implementasi 1C setelah pengguna menyetujui bagian 12.
Tanggal: 14 November 2026 · Penulis: Claude (orkestrator) · Baseline: `80e60bd`
Acuan: [BRIEF](../BRIEF.md) bagian 3, 11A, 13, 19 · [grand plan](../../status/2026-11-14-claude-grand-plan-msa.md) Fase 1 · [audit](../../status/2026-11-14-claude-audit-brief-msa.md) bagian 2.
Tinjauan berikutnya: tinjauan adversarial Codex (paket 1B), lalu implementasi Codex (1C).

## 1. Konteks

Saat ini ada **lima jalur izin** terpisah, semuanya ditegakkan di server dan diperiksa ulang dalam transaksi:

| # | Jalur | Lokasi | Bentuk |
|---|---|---|---|
| 1 | Admin legacy | `backend/admin-accounts.mjs` | `superadmin`/`pic`; tindakan PIC `pairing:read/issue/revoke`; cakupan sekolah-kelompok-sesi |
| 2 | Akun personal A1 | `backend/msa-accounts.mjs` | Peran tetap `superadmin/admin/pic/volunteer` × cakupan `{organizationId, programId?, eventId?}`; beberapa grant per UID; penjaga Superadmin terakhir |
| 3 | Keanggotaan Stage 8 | `backend/msa-core.mjs` | `owner/manager/viewer` dengan daftar izin beku `coreRoles`; grant platform `organizations:manage` |
| 4 | Grant event Stage 9 | `backend/msa-events.mjs`, `msa-calendar.mjs` | Daftar izin per (organisasi, UID): `events:*` |
| 5 | Mentor dan rangkuman kehadiran | `backend/msa-attendance-summary.mjs`, `defaultMentorAssignments` | Tautan identitas Mentor + penugasan mentor bertanggal efektif per kelompok |

Yang sudah baik dan **dipertahankan**: pemeriksaan per permintaan di dalam transaksi; revisi akun mengikat grant sehingga sesi lama ditolak setelah perubahan; receipt idempoten; audit dengan alasan; penjaga Superadmin terakhir; keanggotaan organisasi eksplisit; modul portal dihitung server dari izin nyata.

Masalah: peran tertanam di kode (tidak bisa diubah tanpa deploy), tiap modul baru menambah model sendiri, tidak ada masa berlaku, tidak ada penugasan berbasis sumber daya selain mentor, dan tidak ada cara melihat "izin efektif" seseorang.

## 2. Keputusan

### 2.1 Lima konsep, dipisah tegas

| Konsep | Apa | Disimpan sebagai | Siapa mengubah |
|---|---|---|---|
| **Izin** | Satu kemampuan teknis, mis. `events:publish` | **Konstanta di kode** (katalog), tidak di database | Developer (rilis) |
| **Peran** | Paket izin bernama, ID tetap + label yang bisa diganti | Data `msaRoles` | Superadmin (Role Editor) |
| **Pemberian peran** | Akun × peran × cakupan × masa berlaku | Data `msaRoleGrants` | Superadmin |
| **Penugasan** | Tanggung jawab atas satu sumber daya (PIC event, mentor kelompok, kustodian gudang) dengan paket izin tetap per jenis | Data `msaAssignments` (mentor: tetap `defaultMentorAssignments`) | Supervisor dalam cakupannya, atau Superadmin |
| **Pembatasan** | Pengecualian "tidak boleh" untuk satu akun | Data `msaRestrictions` | Superadmin |

Role Editor hanya menyalakan/mematikan izin yang sudah ada di katalog; tidak membuat fitur baru (sesuai brief 3A).

### 2.2 Aturan evaluasi (satu fungsi `authz.can`)

`can(actor, permission, resource) → {allowed, reasons[]}` di dalam transaksi pemanggil:

1. **Prinsipal sah**: akun aktif, identitas terverifikasi, revisi sesi = revisi akun (perilaku `subject()`/`principal()` yang ada).
2. **Kumpulkan sumber izin aktif** milik UID: pemberian peran berstatus aktif, `validFrom ≤ sekarang < validUntil`, peran aktif dan memuat `permission`; ditambah penugasan aktif yang paket izinnya memuat `permission`.
3. **Cocokkan cakupan**: sumber hanya berlaku bila cakupannya **mencakup** `resource` menurut hierarki di 2.3.
4. **Pembatasan menang**: bila ada pembatasan aktif untuk `permission` yang mencakup `resource`, hasilnya tolak.
5. **Tolak secara default**; tidak ada prioritas numerik, tidak ada pewarisan antarperan. Hasil = gabungan (OR) sumber yang cocok, dikurangi pembatasan.
6. `reasons[]` menyebut sumber yang memberi atau menolak (dipakai inspektor Akses efektif, tidak dikirim ke pengguna biasa).

Tidak ada cache izin di sesi. Karena semua dibaca ulang per permintaan, pencabutan berlaku pada permintaan berikutnya tanpa deploy (skenario 4).

### 2.3 Cakupan

```
platform                       (hanya untuk izin system:*)
organization
 ├─ program
 │   └─ event
 ├─ location  (gedung → lantai → ruang → rak; Fase 3)
 └─ group     (sekolah+kelompok legacy, lewat sumber legacy organisasi)
resource      (satu ID spesifik; dipakai penugasan)
```

- Cakupan organisasi mencakup semua turunannya **di organisasi itu saja**. Tidak ada cakupan lintas organisasi; akses ke ABC dan Yayasan = dua pemberian terpisah (skenario 5).
- **Superadmin bersifat absolut (keputusan K1):** pemberian `platform-superadmin` pada cakupan platform mencakup semua izin di semua organisasi dan sumber daya, termasuk data privat anak dan keuangan. Kompensasinya: setiap tindakan Superadmin tetap melalui `can`, tercatat di audit, dan perubahan berhak tinggi memerlukan ketik ulang kata sandi (2.8). Pembatasan (`msaRestrictions`) tidak berlaku untuk Superadmin; menonaktifkan Superadmin dilakukan dengan mencabut perannya (dijaga penjaga Superadmin terakhir).
- Selain Superadmin, cakupan platform hanya untuk izin `system:*`.
- Event baru otomatis berada di bawah organisasi dan programnya; tidak ada pemberian otomatis untuk event baru di luar cakupan yang sudah ada.

### 2.4 Delegasi dan anti-eskalasi

- **Mengelola peran dan pemberian peran** hanya dengan `system:roles:manage` (Superadmin). Peran yang memuat izin `system:*` hanya dapat diberikan pada cakupan platform, dengan ketik ulang kata sandi dan alasan; penjaga Superadmin terakhir tetap berlaku.
- **Supervisor boleh menugaskan mentor (keputusan K2)** dalam cakupannya, tetap bertanggal efektif dan beraudit. Aturan AGENTS.md "perubahan tetap bertanggal efektif yang hanya dikelola admin" perlu diubah saat implementasi menjadi "dikelola admin atau supervisor dalam cakupannya" (tugas integrator, bersama paket 2C).
- **Penugasan** (Assignment Manager): pelaku memerlukan `assignments:manage` pada cakupan yang mencakup sumber daya, **dan** jenis penugasan harus termasuk daftar yang boleh didelegasikan, **dan** paket izin jenis itu harus subset dari izin yang dimiliki pelaku pada cakupan tersebut ("tidak bisa memberi melebihi milik sendiri"). Penugasan wajib punya `validUntil` dengan batas maksimum per jenis.
- Pelaku tidak dapat menugaskan dirinya sendiri untuk jenis yang memperluas haknya, dan tidak dapat mengubah pemberian peran siapa pun.
- Setiap penolakan untuk tindakan berhak tinggi (`system:*`, `assignments:manage`, keuangan, penyesuaian stok) dicatat di audit (skenario 8).

### 2.5 Jenis penugasan awal (di kode)

| Jenis | Sumber daya | Paket izin | Boleh didelegasikan ke supervisor | Batas masa |
|---|---|---|---|---|
| `event-pic` | event | `events:read`, `events:edit` (event itu), `rundown:edit`, `team:read`, `partner-contact:read` (event itu) | Ya | sampai 7 hari setelah tanggal event |
| `mentor` | kelompok legacy | akses absensi kelompok itu (jalur Stage 4–6 yang ada) | Ya, lihat K2 | mengikuti tanggal efektif legacy |
| `event-team` | event | `events:read` (event itu), `rundown:read` | Ya | sampai 7 hari setelah event |
| `inventory-custodian` | lokasi | izin inventaris lokasi itu (Fase 3) | Ya | tanpa batas, wajib ditinjau tahunan |

PIC event **tidak** otomatis mendapat izin komunikasi massal (`invitations:send`), sesuai brief 5.

### 2.6 Pengguna tidak melihat peran teknis

- `GET /api/portal/session` untuk non-Superadmin hanya mengembalikan daftar modul dan penugasan aktif dengan label tugas ("PIC Pelayanan Natal GBI X"), bukan ID peran atau daftar izin. Field `role` yang kini dikirim diganti (paket 1E).
- Katalog izin, daftar peran dan pemberian orang lain hanya dapat dibaca dengan `system:roles:manage` atau `system:access:inspect`.
- Menyembunyikan di UI bukan kontrol; semua tetap ditegakkan oleh `can`.

### 2.7 Role Editor: mekanisme ala Discord dengan modifikasi MSA

Pengalaman Superadmin dibuat mirip pengaturan peran server Discord, tetapi aturan aksesnya mengikuti 2.2–2.4.

| Mekanisme Discord | Di MSA | Modifikasi dan alasan |
|---|---|---|
| Daftar peran di sisi kiri, bisa diurutkan dengan seret | Daftar peran dengan warna dan ikon, bisa diseret | Urutan **hanya tampilan**, tidak memberi kuasa atas peran di bawahnya. Hanya Superadmin yang mengelola peran, jadi hierarki kuasa tidak diperlukan dan lebih mudah diuji |
| Peran `@everyone` sebagai izin dasar | Peran dasar "Anggota" per organisasi, otomatis untuk setiap anggota aktif | Isi awalnya kosong atau minimal (beranda dan tugas sendiri); bisa diubah Superadmin |
| Tab Tampilan / Izin / Kelola Anggota | Tab **Umum** (nama, warna, ikon, deskripsi), **Izin**, **Anggota**, **Riwayat** | Tab Riwayat menampilkan audit perubahan peran itu |
| Izin dikelompokkan per kategori dengan toggle on/off dan pencarian | Kategori: Sistem, Organisasi, Pelayanan, Penugasan, Absensi dan anak, Relawan dan komunikasi, Inventaris, Keuangan | Izin berstatus "rencana" tampil terkunci dengan label "belum tersedia" |
| Override per channel (izinkan / netral / tolak) | **Cakupan** per pemberian (organisasi, program, event, lokasi, kelompok) dan **pembatasan** per akun | Override tidak dipasang pada peran, melainkan pada pemberian, supaya satu peran bisa dipakai di banyak cakupan |
| Satu anggota bisa punya banyak peran | Sama; izin efektif = gabungan | Ditambah masa berlaku per pemberian |
| "Lihat server sebagai peran" | **Pratinjau akses**: pilih akun atau peran, lihat izin efektif, modul yang muncul dan alasan izin yang tidak ada | Baca saja, tidak meniru sesi pengguna (brief 11A) |
| Duplikat peran | Duplikat peran dan **templat peran** (mis. "Pemeriksa gudang", "Bendahara") | Templat adalah peran custom siap pakai, bukan peran sistem |
| Perubahan langsung tersimpan | **Pratinjau dampak** sebelum simpan ("izin baru untuk 12 akun, 1 akun kehilangan akses X"), lalu ketik ulang kata sandi untuk perubahan berhak tinggi | Mencegah salah klik pada peran yang dipakai banyak orang |
| Peran bisa dihapus | Peran **diarsipkan**, tidak dihapus; peran sistem tidak bisa diarsipkan | Riwayat dan audit tetap utuh |

Supervisor tidak melihat Role Editor. Mereka memakai **Assignment Manager** terpisah dengan label tugas ("Tugaskan PIC Pelayanan", "Tugaskan Mentor"), yang hanya menampilkan jenis penugasan yang boleh mereka berikan.

### 2.8 Perubahan berhak tinggi dan pemulihan (keputusan K5)

- **Verifikasi:** ketik ulang kata sandi akun yang sedang masuk, diverifikasi server lewat broker yang ada, berlaku untuk satu perubahan (tidak membuka jendela waktu). Berlaku untuk: perubahan peran dan pemberian peran, pembatasan, pemberian `system:*`, dan tindakan dokumen yang ditandai berhak tinggi (mis. hapus/batalkan, persetujuan keuangan, penyesuaian stok).
- **Log:** setiap perubahan mencatat siapa, kapan, apa (sebelum/sesudah), alasan, dan bahwa verifikasi kata sandi berhasil.
- **Dapat dibalik untuk dokumen (non-sistem):** perubahan pada data operasional (pelayanan, rundown, penugasan, mitra, relawan, inventaris, keuangan) disimpan sebagai revisi; tombol **Pulihkan versi ini** membuat revisi baru yang isinya sama dengan versi lama, tanpa menghapus riwayat. Absensi anak mengikuti aturan koreksi yang sudah ada (versi lama dan jejak dipertahankan).
- **Perubahan sistem** (peran, pemberian, pembatasan) tidak dibalik otomatis; pembaliknya adalah perubahan baru yang juga tercatat, dibantu tampilan Riwayat yang menunjukkan nilai sebelumnya.

## 3. Katalog izin v1

Konvensi mengikuti kode yang ada: `domain:aksi` (titik dua). Kolom "Ada" menunjukkan izin yang sudah ditegakkan hari ini dengan nama lain/sama.

| Izin | Arti | Cakupan | Ada |
|---|---|---|---|
| `system:roles:manage` | Role Editor, pemberian peran, pembatasan | platform | baru |
| `system:accounts:manage` | Registry akun, status akun | platform | `accounts:manage` |
| `system:organizations:manage` | Membuat/mengubah organisasi | platform | `organizations:manage` |
| `system:access:inspect` | Inspektor Akses efektif (baca saja) | platform | baru |
| `system:audit:read` | Membaca audit izin | platform | baru |
| `system:appearance:manage` | Visual Studio/Appearance Editor | platform | Visual Studio |
| `organization:read` | Melihat organisasi | organisasi | ada |
| `programs:read` / `programs:write` | Program | organisasi | ada |
| `memberships:read` / `memberships:manage` | Anggota organisasi | organisasi | ada |
| `events:read` / `events:calendar:read` | Lihat draf+terbit / hanya terbit | organisasi, program, event | ada |
| `events:create` / `events:edit` | Buat / ubah event | organisasi, program, event | ada |
| `events:publish` / `events:cancel` | Terbitkan / batalkan | organisasi, program, event | ada |
| `assignments:manage` | Assignment Manager | organisasi, program | baru |
| `attendance:summary:read` | Dasbor kehadiran | organisasi, group | ada (rangkuman) |
| `students:private:read` | Data privat anak | organisasi, group | aturan AGENTS |
| `devices:pairing:issue` / `:revoke` / `:read` | Kode aktivasi Mentor | group | `pairing:*` |
| `legacy:read` | Adapter legacy baca saja | organisasi | ada |
| `rundown:read` / `rundown:edit` / `rundown:publish` | Rundown (Fase 2F) | event | rencana |
| `partners:read` / `partners:write` / `partner-contact:read` | Direktori mitra (2A) | organisasi | rencana |
| `volunteers:read` / `volunteer-contact:read` / `volunteers:write` | Direktori relawan (2D) | organisasi | rencana |
| `invitations:send` | Undangan relawan (2E) | organisasi, event | rencana |
| `inventory:*`, `finance:*` | Fase 3/4 | organisasi, lokasi | rencana; dirinci saat fasenya |

`events:pic` hari ini (kelayakan menjadi PIC) digantikan oleh penugasan `event-pic`. Izin berstatus "rencana" tidak dapat dipasang ke peran sebelum modulnya ada.

## 4. Peran sistem awal (bisa diganti label, tidak bisa dihapus)

| ID tetap | Label awal | Izin inti | Cakupan wajar |
|---|---|---|---|
| `platform-superadmin` | Superadmin | **semua izin**, semua organisasi (K1) | platform |
| `org-owner` | Pemilik organisasi | organisasi, program, keanggotaan, legacy, `students:private:read` | organisasi |
| `org-manager` | Pengelola | organisasi, program, keanggotaan:read, `students:private:read` | organisasi |
| `org-viewer` | Pembaca | `organization:read`, `programs:read` | organisasi |
| `supervisor` | Supervisor | `events:*` + `assignments:manage` + `attendance:summary:read` + `students:private:read` | organisasi/program |
| `staff` | Staf | `events:read/create/edit`, `partners:read`, `students:private:read` | organisasi/program |
| `leader` | Pemimpin | `events:calendar:read`, rekap/statistik baca, `students:private:read` | organisasi |
| `volunteer` | Volunteer | tanpa izin organisasi; hanya portal pribadi; **tidak** membaca data privat anak | organisasi |
| `legacy-admin-pic` | Admin legacy (PIC) | `devices:pairing:*` pada kelompok | group |

Peran khusus (mis. "Pemeriksa gudang Castle") dibuat Superadmin di Role Editor sebagai peran `custom` dengan ID tetap hasil sistem.

## 5. Matriks izin (brief bagian F)

✓ = boleh dalam cakupannya · ◐ = hanya melalui penugasan pada sumber daya itu · — = tidak

| Tindakan | Volunteer | Staf | Supervisor | Pemimpin | Superadmin (platform) |
|---|---|---|---|---|---|
| Lihat beranda dan tugas sendiri | ✓ | ✓ | ✓ | ✓ | ✓ |
| Lihat jadwal terbit | ◐ | ✓ | ✓ | ✓ | ✓ |
| Buat/ubah draf pelayanan | — | ✓ | ✓ | — | ✓ |
| Terbitkan/batalkan pelayanan | — | — | ✓ | — | ✓ |
| Kelola event sebagai PIC | ◐ | ◐ | ✓ | — | ✓ |
| Tugaskan PIC/mentor/tim | — | — | ✓ | — | ✓ |
| Catat absensi kelompok | ◐ mentor | ◐ mentor | — | — | ✓ |
| Dasbor kehadiran | — | — | ✓ | ✓ | ✓ |
| Data privat anak | — | ✓ | ✓ | ✓ | ✓ |
| Lihat kontak relawan | — | ✓ (rencana) | ✓ | — | ✓ |
| Kirim undangan relawan | — | ✓ bila diberi | ✓ | — | ✓ |
| Kelola peran, pemberian, pembatasan | — | — | — | — | ✓ |
| Inspektor Akses efektif, audit | — | — | — | — | ✓ |
| Pengaturan organisasi | — | — | — | — | ✓ |

Superadmin absolut atas keputusan pengguna (K1); pemisahan kewenangan keuangan diberlakukan antarperan non-Superadmin (mis. Bendahara menyetujui, Staf mengajukan), dirinci pada Fase 4.

## 6. Model data (Firestore, di bawah namespace yang sama)

| Koleksi | Dokumen | Field utama |
|---|---|---|
| `msaRoles/{roleId}` | peran | `id` (tetap), `label`, `description`, `kind: system\|custom`, `permissions[]`, `allowedScopes[]`, `status: active\|archived`, `revision`, `createdBy`, `updatedAt` |
| `msaRoleGrants/{grantId}` | pemberian | `uid`, `roleId`, `scope{type, organizationId?, programId?, eventId?, groupKey?, locationId?}`, `validFrom`, `validUntil?`, `status: active\|revoked`, `accountRevision`, `identityRevision`, `grantedBy`, `reason`, `revision`, `source: role-editor\|migration` |
| `msaAssignments/{assignmentId}` | penugasan | `uid`, `type`, `resource{type, id, organizationId}`, `validFrom`, `validUntil`, `status`, `assignedBy`, `reason`, `revision` |
| `msaRestrictions/{id}` | pembatasan | `uid`, `permission`, `scope`, `validUntil?`, `reason`, `createdBy`, `status` |
| `msaAuthzAudit/{id}` | audit | `actorUid`, `operation`, `target`, `before`, `after`, `decision` (untuk penolakan), `reason`, `at` |
| `msaAuthzReceipts/{hash}` | idempotensi | `fingerprint`, `result` |

- ID grant deterministik dari `(uid, roleId, scope)`; status revoked tidak dihidupkan kembali oleh reaktivasi akun (perilaku A1).
- Semua mutasi memakai `expectedRevision`, `requestId`, alasan wajib dan audit dalam transaksi yang sama (pola `coreMutationInput`).
- Kueri dibatasi (≤200 per UID) dengan galat eksplisit, sesuai pola yang ada; indeks `uid` + `status`.
- Penugasan `mentor` tidak menyalin data: adapter membaca `defaultMentorAssignments` yang bertanggal efektif, sehingga aturan AGENTS (riwayat dan snapshot mentor) tetap utuh.

## 7. Migrasi dari lima jalur (aditif, di balik `ABC_MSA_AUTHZ`)

| Langkah | Isi | Kriteria |
|---|---|---|
| M0 | Modul `backend/msa-authz.mjs`: katalog, peran sistem (seed fiktif), `can`, mutasi peran/pemberian/penugasan/pembatasan, audit | Unit test semua aturan 2.2–2.4 |
| M1 | **Adapter baca**: `can` juga membaca keanggotaan Stage 8, grant event Stage 9 dan grant A1 sebagai sumber virtual (tanpa menulis data baru) | Tes kesetaraan: untuk semua fixture Stage 8/9/A1, keputusan lama = keputusan baru |
| M2 | Modul Stage 8/9 memanggil `can` alih-alih pemeriksaan sendiri | Semua tes emulator Stage 8/9 lulus tanpa perubahan kontrak HTTP |
| M3 | Skrip migrasi tepercaya (emulator `test-*`) menulis pemberian baru dari data lama dengan `source: migration`; data lama menjadi baca saja | Rekonsiliasi jumlah dan keputusan sebelum/sesudah |
| M4 | Inspektor Akses efektif (API baca saja, Superadmin) dan penghapusan `role` dari profil sesi non-Superadmin | Skenario 1–5, 8 lulus |

Jalur admin legacy (1) dan perangkat/absensi Mentor (5) **tidak diubah** pada Fase 1 selain dibaca adapter untuk visibilitas modul. Penggabungan penuh menunggu Production Readiness.

## 8. Skenario penerimaan (brief bagian 19)

| # | Skenario | Bagaimana model ini memenuhinya | Tes |
|---|---|---|---|
| 1 | Staf diberi tugas pemeriksa inventaris | Superadmin membuat peran custom berizin `inventory:*` pada lokasi, memberikannya; modul muncul karena `describe()` memakai `can` | Fase 3 (izin inventaris belum ada); di Fase 1 diuji dengan peran custom berizin `partners:read` |
| 2 | Supervisor menugaskan mentor kelompok | Penugasan `mentor` lewat adapter legacy; supervisor tidak memiliki `system:roles:manage` | Fase 2C |
| 3 | Volunteer PIC satu event | Penugasan `event-pic` dengan `validUntil`; event lain ditolak karena cakupan sumber daya | Fase 1 |
| 4 | Pencabutan | Tidak ada cache; permintaan berikutnya ditolak | Fase 1 |
| 5 | Pemisahan organisasi | Cakupan per organisasi; tidak ada pewarisan lintas organisasi | Fase 1 |
| 6 | Transfer inventaris | Di luar ADR ini (Fase 3) | — |
| 7 | FEFO | Di luar ADR ini (Fase 3) | — |
| 8 | Supervisor mencoba memberi izin global | Ditolak karena `system:*` hanya pada cakupan platform dan aturan subset; penolakan diaudit | Fase 1 |

Tes tambahan: penugasan kedaluwarsa ditolak tepat setelah `validUntil`; pembatasan mengalahkan pemberian; penjaga Superadmin terakhir (termasuk dua pencabutan bersamaan); retry dengan `requestId` sama tidak menggandakan; peran diarsipkan menghentikan semua pemberiannya; label peran diganti tidak memengaruhi keputusan.

## 9. Alternatif yang ditolak

| Alternatif | Alasan ditolak |
|---|---|
| Terus menambah grant per modul | Inilah penyebab lima jalur; Role Editor mustahil |
| Hierarki peran berprioritas ala Discord | Sulit diprediksi dan diuji; brief sendiri meminta model yang lebih sederhana bila lebih aman |
| Firebase custom claims | Basi sampai token diperbarui (melanggar skenario 4), ukuran terbatas |
| Mesin kebijakan eksternal (OPA, Cedar) | Dependensi dan hosting baru; aturan yang dibutuhkan masih kecil |
| Izin disimpan di database (bukan kode) | Superadmin bisa "menciptakan" izin yang tidak ditegakkan kode mana pun |

## 10. Keputusan pengguna (14 November 2026)

- **K1 Superadmin absolut.** Mencakup semua izin dan organisasi, termasuk data anak dan keuangan; tetap diaudit dan memerlukan ketik ulang kata sandi untuk perubahan berhak tinggi. (Menggantikan usulan awal "Superadmin perlu grant organisasi".)
- **K2 Supervisor boleh menugaskan mentor** dalam cakupannya, bertanggal efektif dan beraudit. AGENTS.md diubah saat implementasi 2C.
- **K3 Data privat anak dibaca oleh akun staf ke atas** (staf, supervisor, pemimpin, pengelola/pemilik organisasi, Superadmin), dalam cakupan organisasinya. Volunteer dan Mentor tidak, termasuk lewat ekspor.
- **K4 Pembatasan masuk Fase 1** (setuju usulan; bagian dari M0).
- **K5 Ketik ulang kata sandi** untuk perubahan berhak tinggi, dengan log pelaku; perubahan dokumen non-sistem dapat dipulihkan lewat revisi (2.8).
- **K6 Batas masa disetujui:** `event-pic` berakhir 7 hari setelah event; kustodian ditinjau tahunan.
- **Role Editor mengikuti mekanisme Discord** dengan modifikasi di 2.7.

## 12. Koreksi dari tinjauan adversarial 1B (15 November 2026)

Tinjauan: `docs/reviews/2026-11-15-codex-1b-adr-001.md` (putusan awal NO-GO untuk 1C). Semua delapan temuan diterima; aturan di bawah **mengikat** dan mengalahkan bagian sebelumnya bila bertentangan.

### 12.1 Adapter migrasi tidak boleh memperluas hak
- `events:pic` lama dipetakan ke **kelayakan** `pic-eligible` (bukan izin). PIC yang sudah tercatat pada event lama dipetakan ke penugasan `event-pic` dengan paket **`legacy-read`** (hanya `events:read` event itu), sama dengan perilaku sekarang. Hak edit PIC hanya ada pada penugasan baru setelah peralihan.
- Adapter hanya membaca dokumen lama yang aktif **dan** terikat revisi (aturan `bound()`); grant lama berstatus revoked atau tidak terikat tidak pernah menjadi sumber.
- Setiap koleksi lama punya saklar adapter sendiri; setelah M3 adapter dimatikan per koleksi lalu dihapus. Tes: keputusan lama = baru untuk semua fixture, dan grant tercabut di model lama tetap ditolak di model baru.

### 12.2 Batas waktu delegasi
- `validUntil` penugasan ≤ min(batas jenis, akhir hak `assignments:manage` pemberi pada cakupan itu). Penugasan menyimpan `grantorUid` dan sumber hak pemberi.
- Evaluator memeriksa ulang bahwa hak `assignments:manage` pemberi **masih aktif saat evaluasi**; bila pemberi kehilangan hak, penugasan yang dibuatnya berhenti berlaku (dan tampil "perlu ditugaskan ulang"). Penugasan oleh Superadmin tidak bergantung pada pemberi.
- Delegasi satu tingkat: hak dari penugasan tidak dapat dipakai untuk membuat penugasan lain.

### 12.3 Ikatan revisi dan konsistensi transaksi
- Setiap pemberian, penugasan dan pembatasan menyimpan `accountRevision` dan `identityRevision` saat dibuat; evaluator mewajibkan keduanya sama dengan revisi akun saat ini. Perubahan status akun menaikkan revisi, sehingga suspend lalu reaktivasi **tidak** menghidupkan hak lama; hak harus diberikan ulang.
- `now` diambil sekali per transaksi; kedaluwarsa dibandingkan dengan nilai itu. Mutasi memeriksa otorisasi di awal dan sekali lagi tepat sebelum menulis (pola `mutate` yang ada), di transaksi yang sama.
- Sesi 30 menit bukan mekanisme pencabutan; pencabutan dijamin oleh evaluasi per permintaan ini.
- **Keputusan pengguna 16 November 2026 (R3, paket 1F):** pembatasan (`msaRestrictions`) bersifat *fail-closed* dan **tidak** gugur karena `accountRevision`/`identityRevision` berubah. Pembatasan terikat pada `uid`, `status:'active'` dan masa berlaku (`validFrom`/`validUntil`; nilai waktu rusak tidak melepas pembatasan). Hanya pemberian dan penugasan yang tetap terikat revisi; setelah reaktivasi keduanya harus diberikan ulang, sedangkan pembatasan lama tetap menolak sampai dicabut atau berakhir. Ini mengganti kalimat pertama bagian ini untuk pembatasan saja.

### 12.4 Organisasi dibaca otoritatif
- Evaluator membaca event/program/lokasi dari Firestore di dalam transaksi untuk menentukan organisasi dan leluhurnya; `resource.organizationId` pada penugasan hanya salinan dan harus cocok, bila tidak ditolak.
- Event dan program **tidak dapat dipindah** antarorganisasi; perpindahan dilakukan dengan membuat yang baru.
- Cakupan `group` hanya berlaku untuk tuple lengkap (`schoolId`, `groupId`) yang terdaftar di sumber legacy organisasi (`msaCoreLegacySources`).

### 12.5 Penjaga Superadmin bersama
- Satu dokumen kunci `msaSecurity/superadmins` dibaca dan ditulis oleh **semua** jalur yang dapat mencabut/menonaktifkan Superadmin (A1 dan model baru) selama transisi. Penghitungan memakai sumber aktif dari kedua model, terikat revisi, tidak kedaluwarsa.
- Pemberian `platform-superadmin` tidak boleh memiliki `validUntil`.
- **Keputusan pengguna 16 November 2026 (D2, paket 1F):** Superadmin A1 **tidak** otomatis menjadi `platform-superadmin`. Peralihan hanya lewat skrip migrasi tepercaya (`backend/msa-authz-migrate.mjs`, opsi `superadmins:[uid…]`), eksplisit per UID dan hanya untuk akun yang saat itu Superadmin A1 aktif. Di inspektor, `superadmin:true` dan "Superadmin absolut" hanya berarti pemberian `platform-superadmin` yang valid di model baru; otoritas A1 saja tidak cukup. Pemberian itu tanpa `validUntil` dan mengalahkan semua pembatasan.
- Tes: dua pencabutan bersamaan di dua model, dan pencabutan bersamaan dengan suspend akun.

### 12.6 Verifikasi ketik ulang kata sandi
- `POST` same-origin dengan header portal dan pemeriksaan Origin seperti sesi portal; kata sandi hanya diteruskan ke broker, tidak dicatat, tidak masuk audit, dan dikosongkan dari memori setelah dipakai.
- Keberhasilan menghasilkan token acak **sekali pakai** yang terikat pada (sesi, UID, jenis operasi, sidik jari isi permintaan), berlaku 2 menit, dan dikonsumsi atomik di transaksi mutasi. Token tidak dapat dipakai untuk operasi lain atau isi lain.
- Pembatasan percobaan memakai limiter A1 (per username dan global); audit mencatat berhasil/gagal tanpa kata sandi.

### 12.7 Pemulihan versi
- "Pulihkan" adalah mutasi baru biasa: diotorisasi dengan hak **saat ini** dan divalidasi dengan relasi saat ini (status akun, penugasan aktif, organisasi).
- Pemulihan tidak pernah menyentuh pemberian, penugasan atau pembatasan. Field dokumen yang menunjuk orang (mis. PIC event) dipulihkan sebagai nilai, tetapi tidak memberi hak; penugasan yang dicabut tetap dicabut.

### 12.8 Invarian data privat anak (K3)
- Akun mendapat atribut **kategori** (`volunteer`, `staff`, `supervisor`, `leader`), ditetapkan Superadmin dan beraudit. `students:private:read` (dan ekspor data privat) hanya berlaku bila kategori akun `staff` ke atas, apa pun perannya.
- Peran dasar "Anggota" tidak boleh memuat `students:private:read` atau izin organisasi selain portal pribadi; Role Editor menolak penyimpanan yang melanggar.
- Fixture skenario 1 pada Fase 1 memakai izin yang sudah ditegakkan (mis. `events:read`), bukan izin berstatus rencana.

### Daftar tes tambahan 1C
Pencabutan pemberi delegasi · reaktivasi akun · transaksi bersamaan · kedaluwarsa menjelang commit · upaya perpindahan event/program · tuple legacy tidak lengkap · pencabutan Superadmin silang simultan · replay dan salah-operasi token verifikasi · pemulihan versi setelah pencabutan · penolakan peran dasar/custom berizin data anak untuk kategori volunteer.

## 11. Dampak dan langkah berikutnya

- Paket 1B: tinjauan adversarial Codex atas dokumen ini (eskalasi, pencabutan, lintas organisasi, kondisi balapan).
- Paket 1C: implementasi M0–M2 oleh Codex setelah tinjauan 1B.
- Mockup **M10 Role Editor** (2.7) dapat dibuat lebih awal di sesi Artifact karena mekanismenya sudah ditetapkan; implementasinya tetap Fase 5, sedangkan Pratinjau akses (M4) masuk Fase 1.
- Perubahan aturan AGENTS.md soal mentor (K2) dan privasi data anak (K3: "admin berwenang" menjadi "akun staf ke atas dalam cakupannya") dikerjakan integrator bersama implementasi, bukan sekarang.
- Paket 1D/1E: M4 + mockup M1 (pemilih organisasi, inspektor Akses efektif).
- Dokumen kontrak akun (`MSA_ACCOUNT_ARCHITECTURE.md` bagian A1 dan Stage 8/9) diperbarui oleh pelaksana saat M2, bukan sekarang.
