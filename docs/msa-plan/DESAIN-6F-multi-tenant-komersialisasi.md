# DESAIN-6F — Arsitektur Multi-Tenant Provisioning, Kesiapan Komersialisasi, dan Audit Celah Production Readiness

Agen: Antigravity (orchestrator) + Codex Astra High (`gpt-6.3-astra`, high, read-only audit) · Branch: development · Tanggal: 2026-12-29  
Acuan: [BRIEF.md §2, §3, §13 & §16](BRIEF.md), [MSA_PRODUCT_VISION.md](../../MSA_PRODUCT_VISION.md), [KEPUTUSAN.md](KEPUTUSAN.md) (`D3`), [AGENTS.md](../../AGENTS.md)  
Status: **RANCANGAN ARSITEKTUR & AUDIT CELAH — BUKAN IZIN IMPLEMENTASI / DEPLOY · Produksi: NO-GO**

---

## 1. Tujuan & Prinsip Batas

Sesuai [BRIEF.md §2](BRIEF.md) (*"Prefer a modular architecture with tenant-ready boundaries rather than implementing a complete multi-tenant SaaS immediately"*):
1. **ABC Movement + Yayasan Anak Bintang Cemerlang** tetap prioritas operasional utama (satu ruang operasional internal dengan pemisahan badan hukum keuangan/sumber dana yang sudah dibangun pada paket O2/O3).
2. **Jangan membangun SaaS billing/self-signup prematur** sebelum gerbang **Production Readiness** lulus untuk pemakaian internal ABC sendiri.
3. Dokumen ini memetakan **celah isolasi dan produksi nyata di kode saat ini** (berbasis `file:line`), **model isolasi & provisioning tenant** untuk fase komersialisasi kelak, pemisahan peran **`tenant-admin` vs `platform-superadmin`**, serta **daftar gerbang Production Readiness** yang wajib lulus sebelum data nyata atau organisasi eksternal mana pun diaktifkan.

---

## 2. Audit Celah Multi-Tenant & Production Readiness pada Kode Aktual

Temuan berikut diverifikasi langsung terhadap repositori saat ini (termasuk audit read-only Codex Astra High pada 19 berkas):

### A. Celah Kesiapan Produksi (Menghalangi Data Nyata ABC Sekalipun)

| # | Celah Nyata | Lokasi Kode | Dampak di Produksi | Solusi Target (Paket Production Readiness) |
|---|---|---|---|---|
| **P1** | **Gerbang namespace `test-*` & flag env global** | 25 berkas `backend/*.mjs` (mis. `backend/msa-auth.mjs` 19 titik, `backend/msa-core.mjs:35`, `backend/msa-portal-session.mjs:46`, `admin-server.mjs:47`) | Semua modul baru (Fase 1–6) menolak jalan di luar `test-*`; `KEPUTUSAN.md` D3 menahan sampai Production Readiness. | Ganti cek `test-*` dengan konfigurasi lingkungan eksplisit (`NODE_ENV` + `ABC_MSA_ENV=production` tervalidasi) + feature flag per tenant/organisasi di Firestore (bukan env global saja). |
| **P2** | **Sesi in-memory lokal proses & cookie HTTP tanpa `Secure`** | `backend/msa-auth.mjs:19, 76`, `backend/msa-portal-session.mjs:11–18`, `backend/msa-roles.mjs:88` | Restart server atau autoscaling multi-instance Cloud Run langsung memutus semua sesi portal (maks. 1.000/proses) dan mereset dedup 429; `Origin` diasumsikan `http://` localhost tanpa TLS & flag `Secure`. | Pindahkan sesi ke penyimpanan persisten (Firestore/Redis dengan TTL) atau signed session cookie berbasis Firebase Auth session cookies + HTTPS/TLS wajib + `Cookie: HttpOnly; Secure; SameSite=Lax/Strict`. |
| **P3** | **Endpoint Firebase Auth Emulator hardcoded HTTP** | `backend/msa-auth.mjs:44, 86` (`http://${config.host}/identitytoolkit...`, `securetoken...`) | Tidak bisa autentikasi ke Firebase Auth produksi. | Gunakan Firebase Auth produksi (client SDK / Identity Platform REST HTTPS resmi + Admin SDK `verifyIdToken(..., true)` + App Check/reCAPTCHA sesuai kebijakan login). |
| **P4** | **Rate limiter login bersifat global satu sistem (60/menit)** | `backend/msa-auth.mjs:36–52` (`msaLoginLimits/global >= 60`) | Satu lonjakan login (mis. Minggu pagi atau *credential stuffing* di 1 tenant) memblokir login **seluruh organisasi lain** di platform. | Pecah rate limit menjadi **per tenant + per canonical username + per subnet/edge WAF (Cloud Armor/Cloudflare)**, bukan satu counter `global`. |
| **P5** | **Composite index & TTL produksi belum diterapkan** | `firestore.indexes.json:2–62` (hanya 3 composite index + 1 TTL `officeAttendanceRaw.expiresAt`), `firestore.rules:1–7` | Query produksi lintas koleksi (`msaRoleGrants`, `msaAssignments`, `msaInvitations`, inventaris/keuangan) rawan gagal `FAILED_PRECONDITION`, dan koordinat mentah absensi kantor tidak otomatis terhapus (K42/K43). | Audit seluruh query Firestore di semua modul `backend/msa-*.mjs`, lengkapi `firestore.indexes.json`, deploy index + TTL ke proyek Firebase staging sebelum uji data nyata; pertahankan `firestore.rules` deny-all untuk klien langsung. |
| **P6** | **Backup, PITR, secret management, & observability belum terpasang** | Launcher masih lokal (`local-demo.mjs`, `local-test-build.mjs`) | Tidak ada pemulihan bencana (*disaster recovery*) teruji, rotasi secret, maupun alert kuota/biaya Blaze. | Aktifkan Firestore Point-in-Time Recovery (PITR) + scheduled export harian ke bucket terpisah (uji restore berkala), Secret Manager, structured logging bebas PII, dan Cloud Billing budget alert. |

### B. Celah Isolasi Multi-Tenant (Wajib Diselesaikan Sebelum Onboarding Organisasi Eksternal)

| # | Celah Isolasi | Lokasi Kode | Risiko Lintas Tenant | Solusi Target |
|---|---|---|---|---|
| **T1** | **Absensi & roster anak (legacy) tidak berkolom `organizationId`/`tenantId`** | `backend/attendance.mjs:63–78`, `backend/roster.mjs:21–40` (`schools`, `groups`, `students`, `serviceSessions`, `sessions` di root namespace) | Dua tenant dalam satu Firestore namespace dapat bertabrakan ID sekolah/kelompok/siswa atau tidak terisolasi secara struktural. | Pindahkan ke jalur berakar tenant (`tenants/{tenantId}/schools/...`) atau wajibkan `tenantId` pada setiap dokumen + indeks + verifikasi scope. |
| **T2** | **Direktori & kontak Volunteer dikunci oleh `uid` global** | `backend/msa-volunteers.mjs:48–66` (`msaVolunteers/{uid}`, `msaVolunteerContacts/{uid}` dengan array `organizationIds`) | Jika satu akun melayani Tenant A dan Tenant B, Tenant B yang mengubah `consent.contact`, `status`, atau nomor WA/email akan **menimpa profil/persetujuan milik Tenant A**. | Pisahkan dokumen profil, persetujuan, dan kontak per pasangan `(tenantId, uid)` di `tenants/{tenantId}/volunteers/{uid}` dan `tenants/{tenantId}/volunteerContacts/{uid}`! |
| **T3** | **Program, Role kustom, Audit, & Receipt berada di koleksi root global** | `backend/msa-core.mjs:33, 98` (`msaCorePrograms/{programId}`), `backend/msa-roles.mjs:210–224, 316` (`msaRoles/{roleId}`), `msaAccounts/{uid}`, `msaUsernames/{canonical}`, koleksi `*Audit` / `*Receipts` root | Dua tenant tidak bisa sama-sama memakai ID program `natal` atau ID peran `bendahara`; pencarian akun di `msa-roles.mjs`/`msa-access.mjs` melihat seluruh akun platform; ekspor/hapus data 1 tenant (*offboarding*) rumit karena tercampur di koleksi root. | Jadikan semua koleksi operasional **subkoleksi di bawah `tenants/{tenantId}/...`** (seperti pola `msaCoreOrganizations/{org}/inventoryItems` di `backend/msa-inventory-items.mjs:38` dan `msaTemplates` di `backend/msa-templates.mjs:59`!). Pisahkan `msaAccounts` identitas dasar dari keanggotaan tenant. |
| **T4** | **Appearance Editor bersifat satu dokumen global (`global`, maks. 20 org)** | `backend/msa-appearance.mjs:71, 102–103` (`msaAppearanceState/global`) | Satu tenant tidak dapat mengatur tema/merek/widget-nya sendiri tanpa Superadmin platform; batas keras 20 organisasi menghambat skala komersial. | Pindahkan ke `tenants/{tenantId}/appearance/state` (per tenant, dikelola oleh `tenant-admin` dengan validasi kontras WCAG AA server yang sama). |
| **T5** | **Belum ada peran `tenant-admin` terpisah dari `platform-superadmin`** | `backend/msa-roles.mjs:62–72`, `backend/msa-authz.mjs:50, 189` (`system:*` hanya `platform-superadmin`, dan `isSuper()` mem-bypass semua restriction) | Organisasi pelanggan komersial tidak boleh diberi `platform-superadmin`, tetapi tetap perlu mengelola peran khusus, tampilan, templat, dan anggota organisasinya sendiri (`BRIEF.md §3:307`). | Perkenalkan peran **`tenant-admin`** (cakupan `organization`/`tenant`, memegang `tenant:roles:manage`, `tenant:appearance:manage`, `tenant:members:manage`, `tenant:templates:manage`, tanpa akses lintas tenant & tanpa `system:*`). Batasi akses data sensitif tenant oleh operator platform melalui prosedur *break-glass* berbatas waktu + persetujuan tenant + audit log. |
| **T6** | **Feature flags berbasis env proses, bukan per tenant** | `process.env.ABC_MSA_*` di seluruh `backend/msa-*.mjs` | Semua tenant dipaksa memiliki set modul yang identik (tidak bisa paket/tier berbeda atau aktivasi bertahap per organisasi). | Simpan `tenants/{tenantId}.modules` (allowlist modul aktif + kuota per tenant) yang dievaluasi server bersamaan dengan izin pengguna. |

---

## 3. Model Isolasi Multi-Tenant yang Disarankan

Evaluasi dua tingkat isolasi untuk meminimalkan kompleksitas dini tanpa mengorbankan batas data pelanggan:

| Model | Mekanisme Isolasi | Kelebihan | Risiko / Kekurangan | Kapan Dipakai |
|---|---|---|---|---|
| **Tier A — Logical Tenant Subtree (Rekomendasi Awal Komersialisasi)** | Satu proyek Firebase + satu Cloud Run service; **seluruh data operasional tenant berada di bawah `tenants/{tenantId}/...`** (kecuali identitas akun login global & tabel pemetaan tenant); `tenantId` diturunkan dari host/subdomain atau header + diverifikasi keanggotaan di server pada setiap transaksi. | Biaya tetap sangat rendah (satu deployment), pembaruan kode serentak, ekspor/hapus 1 tenant bersih karena satu subtree, cocok untuk puluhan–ratusan gereja/yayasan/sekolah. | Tetap perlu disiplin tinggi pada server-side tenant scoping, rate limit per tenant, dan audit lintas-tenant test otomatis (*regression gate*). | **Tahap awal komersialisasi (1–100+ organisasi kecil/menengah)** setelah celah T1–T6 dan P1–P6 ditutup. |
| **Tier B — Dedicated Firebase Project per Enterprise Tenant** | Proyek Firebase (Firestore + Auth + Storage) terpisah per klien besar, berbagi image container yang sama lewat konfigurasi lingkungan terpisah. | Isolasi data, kunci enkripsi (CMEK), kuota, dan residensi data fisik 100% terpisah; cocok jika klien sekolah/sinode besar mensyaratkan kontrak isolasi penuh. | Biaya & beban operasional DevOps (deploy index/rules/monitoring) bertambah per proyek. | **Hanya jika ada kontrak klien enterprise** yang membiayai overhead operasionalnya. |

---

## 4. Siklus Hidup Tenant Provisioning (Operator-Assisted → Self-Service Bertahap)

Jangan membangun *self-signup* + *payment gateway* otomatis sejak hari pertama. Mulai dengan **Operator-Assisted Provisioning** (teraudit, idempoten, memakai pola `requestId` + `reason` + `confirmed` yang sudah menjadi standar MSA):

```text
1. Intake & Verifikasi Legal Tenant
   (Nama badan hukum/gereja/sekolah, PIC penanggung jawab data/DPO, paket modul, subdomain/slug)
        │
        ▼
2. Provisioning Transaksional (Platform Operator / Superadmin)
   - Buat dokumen tenants/{tenantId} (status: 'provisioning' → 'active', modules[], limits{})
   - Seed peran bawaan tenant + katalog templat awal + appearance default
   - Buat/tautkan akun Tenant Admin pertama (wajib verifikasi identitas & ganti sandi)
   - Catat audit provisioning lengkap
        │
        ▼
3. Aktivasi & Operasional Harian (Tenant Admin Mandiri)
   - Tenant Admin mengelola program, peran kustom tenant, penugasan, tampilan/merek, templat
   - Penegakan kuota server (jumlah akun, event, barang, storage) + alert pemakaian
        │
        ▼
4. Suspend / Export / Offboarding (UU PDP & Kontrak)
   - Suspend: status 'suspended' langsung menolak semua write & sesi aktif tenant (read-only export untuk Tenant Admin selama masa tenggang)
   - Export: paket ekspor JSON/XLSX terotorisasi milik tenant saja
   - Offboarding: hapus subtree tenants/{tenantId}/** & prefix Storage tenants/{tenantId}/** dengan bukti audit penghapusan
```

### Struktur Modul & Paket Komersial (Modular, Sesuai `BRIEF.md §2`)
Alih-alih hardcode paket harga, kendalikan fitur lewat matriks `tenant.modules`:
- **Inti (Core):** Organisasi, Program, Peran & Penugasan, Pelayanan, Kalender, Rundown (Master/Field), Rekap & Ekspor XLSX.
- **Relawan & Komunikasi:** Direktori Mitra, Direktori Relawan, Undangan & RSVP Manual, Pusat Tindak Lanjut, Templat Komunikasi (integrasi resmi WA/Email sebagai *add-on* berbiaya pemakaian nyata sesuai `H1`).
- **Inventaris:** Lokasi Berjenjang, Katalog, Buku Besar Stok, Transfer, Stock Opname, FEFO, Peminjaman, Aset per Unit & QR, Kustodian.
- **Administrasi & Keuangan:** Nota Pembelian, Kas Kecil, Absensi Kantor (Geofence), Laporan Bulanan Pemimpin.
- **Absensi Anak:** Terpisah dan **wajib gerbang kepatuhan UU PDP + persetujuan wali** khusus (lihat [RISET-6D](RISET-6D-foto-anak-privasi.md)).

---

## 5. Daftar Gerbang Production Readiness (Go / No-Go Checklist)

Status produksi MSA tetap **NO-GO** sampai seluruh gerbang berikut berstatus **LULUS & TERVERIFIKASI**:

| Gerbang | Kriteria Lulus Minimal | Status Saat Ini |
|---|---|---|
| **G1 — Kepemilikan Data & Kepatuhan UU PDP** | Penunjukan Pengendali Data & kontak privasi/DPO, kebijakan privasi tertulis, formulir persetujuan orang tua/wali (untuk data anak) & relawan/staf, DPIA untuk data anak & lokasi kantor, SOP kebocoran data ≤3×24 jam. | **BELUM** |
| **G2 — Hosting, TLS & Sesi Persisten** | Deployment HTTPS dengan TLS valid, sesi persisten tahan restart/multi-instance (menutup P2), `Secure` cookie, Firebase Auth produksi (menutup P3), penghapusan ketergantungan emulator lokal & `test-*` gate (menutup P1). | **BELUM** |
| **G3 — Keamanan, Rate Limit & Storage** | Rate limiter per tenant/akun/IP (menutup P4), `firestore.rules` & Storage Rules deny-all klien diverifikasi di proyek staging, sanitasi unggah biner server-side, secret di Secret Manager (tanpa file kredensial di disk/repo). | **BELUM** |
| **G4 — Index, TTL & Backup/Restore Teruji** | Seluruh composite index & TTL (`officeAttendanceRaw.expiresAt`) terpasang di Firestore produksi/staging (menutup P5), PITR + backup terjadwal aktif dan **pernah diuji restore** pada proyek uji terpisah (menutup P6). | **BELUM** |
| **G5 — Verifikasi Perangkat Nyata & Aksesibilitas** | Uji manual di HP Android & iOS (Safari) fisik, uji GPS nyata untuk absensi kantor, uji pembaca layar (TalkBack/VoiceOver), uji cetak/ekspor XLSX di Excel & Google Sheets. | **BELUM** |
| **G6 — Isolasi Multi-Tenant (Khusus Sebelum Komersialisasi)** | Penutupan seluruh celah T1–T6 (`tenants/{tenantId}/...` termasuk absensi anak & relawan/kontak per tenant, `tenant-admin`, appearance & feature flag per tenant) + suite tes isolasi lintas-tenant otomatis 100% lulus. | **BELUM** |

---

## 6. Urutan Eksekusi yang Disarankan (Tanpa Over-Engineering)

1. **Fase Internal ABC (Production Readiness dulu — G1 s.d. G5):** Selesaikan P1–P6 agar ABC Movement & Yayasan bisa memakai MSA secara aman pada data nyata lebih dulu (dengan biaya Firebase rendah, estimasi awal `H1` kisaran US$0–10/bulan pada skala internal — wajib verifikasi ulang harga & aktifkan budget alert sebelum menyalakan Blaze).
2. **Hardening Batas Tenant (T1–T6):** Setelah operasional internal ABC stabil 1–3 bulan dan pola penggunaan nyata terbukti, barulah jalankan migrasi batas subtree `tenants/{tenantId}/...` + `tenant-admin` + feature flags per tenant + tes isolasi lintas-tenant.
3. **Pilot Tenant Eksternal Pertama (Operator-Assisted):** Onboarding 1–3 gereja/yayasan/sekolah mitra secara manual terpandu sebelum mempertimbangkan otomasi *self-signup* atau integrasi pembayaran/billing.

---

## 7. Keputusan Terbuka yang Memerlukan Persetujuan Pengguna

| ID | Pertanyaan Keputusan | Rekomendasi |
|---|---|---|
| **P6F-1** | Menetapkan urutan **Production Readiness internal ABC (G1–G5) terlebih dahulu** sebelum menulis kode multi-tenant komersial (T1–T6)? | **Ya** (hindari kompleksitas SaaS prematur sesuai `BRIEF.md §2`) |
| **P6F-2** | Menyetujui model **Tier A (Logical Tenant Subtree `tenants/{tenantId}/...`)** sebagai target arsitektur komersial awal, dengan Tier B hanya untuk klien enterprise berbayar khusus? | **Ya** |
| **P6F-3** | Menyetujui pemisahan peran **`tenant-admin`** (kelola peran/tampilan/templat/anggota di tenant sendiri) dari **`platform-superadmin`** (kelola provisioning platform, tanpa akses otomatis ke data privat anak milik tenant)? | **Ya** (selaras `BRIEF.md §3:307` & UU PDP) |
