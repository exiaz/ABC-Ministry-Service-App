# 2A API direktori mitra

Agen: Codex, worker write `2a-mitra` · Branch: `agent/2a-mitra` · Tanggal: 2026-11-17.
Status: IMPLEMENTED; unit/transaksi memori dan HTTP lokal TESTED; emulator belum terverifikasi. Produksi: NO-GO.

## Ringkasan

Direktori per organisasi, jenis mitra dan kontak terpisah memakai `loadSnapshot` + `evaluate`. Kedua flag `ABC_MSA_AUTHZ=1`, `ABC_MSA_AUTHZ_M3=1`, namespace `test-*`, serta fondasi Stage 8 wajib aktif. Flag mati menghasilkan 503. Tidak ada UI, field event baru, dependensi baru atau operasi Git mutatif.

## Perubahan

- `backend/msa-partners.mjs`: daftar/filter, hitungan aktif, jumlah/tanggal pelayanan, detail/riwayat, simpan/arsip/aktifkan kembali; kandidat duplikat lunak; jenis bawaan idempoten dan pengelolaan jenis platform; kontak terpisah dan pemilihan kontak utama.
- `backend/msa-authz.mjs`: delapan izin Fase 2 aktif, pembaruan peran sesuai brief, kategori volunteer ditolak membaca kontak sebelum pengecualian Superadmin.
- `backend/msa-auth.mjs`: service dimuat dinamis di balik flag, menghindari siklus import yang sudah dikenal.
- `backend/msa-route.mjs` baru + `backend/server.mjs`: router mitra dipanggil sebelum router Stage 9 lama pada listener yang sama. Memakai prefiks Stage 9A yang sudah diteruskan oleh server admin dan dispatch portal; tidak perlu menyunting `admin-server.mjs`, `msa-http.mjs` atau `msa-portal-session.mjs`.
- `backend/msa-access.mjs`: nama izin inspektor dan modul organisasi `{href:'/msa-partners.html',label:'Mitra'}` hanya bila `partners:read` lolos dan M3 aktif.
- `tests/msa-partners.test.mjs`: delapan tes transaksi memori, HTTP, profil dan pemasangan service.
- `tests/msa-authz.test.mjs`, `tests/msa-authz-store.test.mjs`: aktivasi katalog dan penyesuaian fixture delegasi; assertion tidak dilonggarkan.
- `tests/emulator/msa-partners.test.mjs`: skenario HTTP/portal emulator disiapkan; `tests/stage3.mjs`: opsi `--partners`, tanpa browser suite pada opsi tersebut.

## Kontrak yang berubah

Semua rute berikut baru dan aditif. Prefiks dipilih `/api/stage9a/` agar dapat dipasang melalui berkas yang diizinkan tanpa mengubah whitelist `admin-server.mjs`. Pertanyaan awal mengenai perluasan lingkup `msa-http.mjs` tidak lagi diperlukan.

| Metode dan rute | Isi/hasil |
|---|---|
| GET `/api/stage9a/partner-kinds?organizationId=ORG` | `{kinds:[{id,label,order,status,revision}]}`; menyemai lima bawaan yang belum ada secara transaksional dan beraudit |
| POST `/api/stage9a/partner-kinds/KIND?organizationId=ORG` | metadata mutasi + `label,order,status`; hanya `partners:kinds:manage` pada platform |
| GET `/api/stage9a/organizations/ORG/partners` | filter opsional `q,kind,area,status`; `{activeCount,partners}`; setiap mitra memiliki `serviceCount,lastServiceDate` |
| GET `/api/stage9a/organizations/ORG/partners/PARTNER` | `{partner,history}`; riwayat pelayanan hanya `id,name,startDate,status` |
| POST `/api/stage9a/organizations/ORG/partners/PARTNER` | metadata + `name,kind,area,addressNote?,status` |
| GET `/api/stage9a/organizations/ORG/partners/PARTNER/contacts` | `{contacts}`; membutuhkan `partner-contact:read` |
| GET rute kontak + `?eventId=EVENT` | izin pada event otoritatif yang menunjuk mitra tersebut; mendukung PIC tanpa izin direktori organisasi |
| POST `/api/stage9a/organizations/ORG/partners/PARTNER/contacts/CONTACT` | metadata + `name,role?,whatsapp?,email?,primary,status`; membutuhkan `partners:write` dan `partner-contact:read` |

Metadata mutasi wajib: UUID v4 `requestId`, integer `expectedRevision` (0 untuk buat), `reason` 5–300 karakter, `confirmed:true`. Simpan adalah penggantian field input lengkap, bukan PATCH. Arsip memakai `status:'archived'`, aktifkan kembali memakai `status:'active'`; kontak arsip harus `primary:false`. Jenis dan mitra tidak mempunyai DELETE.

Hasil simpan `{updated:true,id,revision}`; simpan mitra menambah `duplicates:[mitra aman]`, tidak memblokir penyimpanan. `activeCount` menghitung seluruh mitra aktif organisasi, terlepas filter. `lastServiceDate` null tanpa pelayanan. Riwayat menghitung seluruh event yang menunjuk mitra, termasuk event arsip/batal; tidak mengubah event. Field nomor/email hanya keluar lewat rute kontak, bukan daftar/detail/riwayat mitra. Audit kontak menyimpan fakta perubahan/revisi, tanpa nilai kontak maupun alasan bebas; receipt hanya menyimpan fingerprint dan hasil aman. Mengganti kontak utama menaikkan revisi kontak utama lama dan mengauditnya dalam transaksi yang sama.

Koleksi baru: `msaPartners`, `msaPartnerKinds`, `msaPartnerContacts`, `msaPartnerReceipts`, `msaPartnerAudit`. Kueri memakai limit 201, hasil >200 menjadi 409; penambahan mitra/kontak/jenis juga menolak melampaui 200 pada cakupan kuerinya. Konflik revisi dan pemakaian ulang requestId untuk isi berbeda menghasilkan 409. Otorisasi diperiksa ulang pada transaksi yang sama sebelum penulisan; satu nilai waktu per transaksi.

Katalog total **36 → 41**, aktif **24 → 32**, planned **12 → 9**. Tiga izin mitra berpindah planned → active; `team:read` sebelumnya tidak terdaftar menjadi active; empat izin baru: `partners:kinds:manage`, `divisions:manage`, `tags:define`, `tags:assign`. Jumlah izin peran: Superadmin **24 → 32**, org-manager **5 → 10**, supervisor **9 → 14**, staff **4 → 8**. Assertion lama `partners:read` tidak valid → valid; `team:read` undefined → active/event.

## Verifikasi aktual

- `node --test tests/msa-authz.test.mjs tests/msa-authz-store.test.mjs tests/msa-access.test.mjs tests/msa-partners.test.mjs`: hasil terakhir **61/61 lulus**, 0 gagal. Pengulangan terakhir memakai reporter TAP untuk ringkasan yang terukur.
- Mencakup isolasi organisasi, proyeksi tanpa kontak, kategori volunteer termasuk peran Superadmin, akses kontak PIC per event/mitra, audit tanpa nilai kontak, primary demotion, arsip/reaktivasi, jenis bawaan idempoten, hak pengelolaan jenis, duplikat lunak, receipt, revisi basi, 200 diterima/201 ditolak, flag/namespace, otorisasi ulang tanpa partial write, HTTP/405/503, profil organisasi dan service lazy.
- `npm.cmd run check`: **274 berkas JS/MJS lulus**, termasuk pemeriksaan akhir setelah penyempurnaan tes.
- `npm.cmd test`: **GAGAL**, exit 1. Keluaran memperlihatkan kegagalan di tes hook/koordinasi (`agent-hooks`, `collab-hooks`, `workspace-lock`) dengan konteks worker/konflik klaim, serta `local-demo` dan `stage3-launcher` karena dependensi proyek belum lengkap menggantikan pesan prasyarat yang diharapkan. Tidak mengubah hook atau assertion di luar lingkup. Jumlah akhir suite penuh tidak dicatat karena keluaran alat terpotong; tidak diklaim lulus.
- `node tests/stage3.mjs --partners`: berhenti sebelum emulator karena `node_modules` tidak ada / dependensi proyek belum lengkap.
- `node tests/stage3.mjs --stage8`, `--stage9a`, `--stage9b1`, `--stage9b2`: masing-masing dicoba dengan flag default, lalu `ABC_MSA_AUTHZ=1 ABC_MSA_AUTHZ_M3=1`; semua delapan berhenti pada prasyarat dependensi yang sama. Tidak ada hasil emulator/browser yang diklaim.
- `node --check tests/emulator/msa-partners.test.mjs`: lulus sintaks.
- `git diff --check -- backend tests`: lulus; hanya peringatan normalisasi LF/CRLF pada runner. `git diff --check` seluruh worktree juga tidak melaporkan whitespace error.

## Kebutuhan integrasi

- UI 2A memakai rute dan payload tabel di atas; ID mitra/kontak dipilih klien dan stabil. Penyaringan jenis nonaktif untuk pilihan baru dilakukan UI; backend menolak jenis arsip baru tetapi mempertahankan rujukan lama.
- `/msa-partners.html` belum ada: tautan modul memang disediakan untuk paket UI, sehingga tujuan navigasinya belum siap sampai UI diintegrasikan. Tidak mengubah `sw.js` atau daftar aset statis; integrator UI menangani asetnya.
- 2B menulis `msaServiceEvents.partnerId` dan snapshot nama sendiri; direktori sudah membaca relasi tersebut. Tidak ada field event yang diubah paket ini.
- 2C menggunakan izin aktif baru. **Dampak penting:** `event-pic` sekarang mencakup `team:read` dan `partner-contact:read` aktif. Aturan subset delegasi tetap ketat; peran supervisor sistem belum memiliki `team:read` menurut brief ini. Pemberi delegasi PIC membutuhkan sumber `team:read` eksplisit; kategori volunteer tetap tidak boleh mendelegasikan paket kontak. Fixture unit kini memakai peran kustom supervisor + `team:read` eksplisit untuk mempertahankan skenario delegasi sah. Paket 2C perlu memutuskan pemberian izin tim dan menerapkan syarat kategori/fulltimer untuk divisi serta tingkat pemasangan tag; paket ini hanya menyediakan izin tersebut.
- Integrator menjalankan emulator dan regresi setelah dependensi tersedia; tidak memasang dependensi di worker ini. Saran indeks PROJECT_STATUS: “2A API mitra implemented, 61 unit lulus, emulator pending; flag default mati; produksi NO-GO.”

## Serah terima

- Worker selesai; serahkan hasil kepada orkestrator. Tidak commit/merge/push, tidak mengubah konfigurasi agen.
- HEAD aktual **47a30edb272baf01d3fc547cafd1007d915b000d**, berbeda dari baseline brief `8b1cd0c`; branch dan worktree yang diberikan dipertahankan tanpa reset/checkout. Baseline koordinasi juga mencatat 47a30ed.
- Lingkup perubahan: enam berkas backend (`msa-access`, `msa-auth`, `msa-authz`, `msa-partners`, `msa-route`, `server`), dua tes authz, dua tes mitra, runner dan laporan ini. Tidak ada perubahan `msa-events`, `msa-portal-session`, atau `msa-access.test`.
- Perubahan lokal awal `.agents/bin/delegate.mjs`, `.agents/hooks.json`, `.agents/hooks/collab-guard.mjs`, `.agents/hooks/policy.mjs`, `.agents/hooks/workspace-lock.mjs`, skill Beads/No AI Slop dan `.codex/config.toml` dipertahankan. Tidak ikut lingkup 2A.
- Berkas baru untracked yang wajib dibaca saat review: `backend/msa-partners.mjs`, `backend/msa-route.mjs`, `tests/msa-partners.test.mjs`, `tests/emulator/msa-partners.test.mjs`, laporan ini.
- Agen penerima membaca ulang laporan, diff dan isi terbaru sebelum menyunting. Skill codebase-memory tidak dapat dibaca karena izin filesystem; sumber terkait diperiksa langsung, tanpa re-index atau konfigurasi global.

## Usulan commit (tidak dieksekusi)

Summary: `feat(partners): add scoped partner directory and phase two permissions`

Description:
- Add transactional partner kinds, directory and contact APIs with safe projections.
- Activate phase two permissions and expose authorized organization modules.
- Cover tenant isolation, revisions, receipts and privacy; add emulator runner.
