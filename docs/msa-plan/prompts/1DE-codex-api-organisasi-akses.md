# 1D/1E: API konteks organisasi dan inspektor "Akses efektif" (brief untuk Codex)

Dari: Claude (orkestrator) · Untuk: Codex Sol (write, worktree lewat `.agents/bin/delegate.mjs`) · Baseline: `46f2757` · Tanggal: 16 November 2026
Acuan mengikat: ADR-001 §2.6, §3 (`system:access:inspect`), §7 baris M4 dan **§12** (mengalahkan bagian lain). Kebutuhan UI: `docs/ui-overhaul/SPEC-M1-organisasi-akses-efektif.md` bagian 5. Laporan 1C-M2: `docs/status/2026-11-15-codex-1c-m2-pasang-authz.md`.

## Tujuan
Menyediakan data yang dibutuhkan layar M1, **hanya baca**, di balik flag yang sudah ada:
- **1E:** sesi portal mengirim organisasi berizin beserta modul dan penugasan aktif per organisasi; `role` tidak lagi dikirim ke non-Superadmin.
- **1D:** endpoint baca-saja Superadmin untuk mencari akun dan menghitung keputusan semua izin aktif katalog di satu organisasi, dengan alasan berbahasa manusia.
Tidak ada penulisan data baru, tidak ada mutasi peran/pemberian, tidak ada perubahan keputusan izin yang sudah diuji.

## Fakta kode saat ini (diverifikasi orkestrator)
- `backend/msa-portal-session.mjs` `describe()` mengembalikan `{uid, username, role, modules, expiresAt}`; `modules` global (probe A1/Stage 8/9), bukan per organisasi. Tidak ada daftar organisasi atau penugasan.
- `backend/msa-authz.mjs` `evaluate()` mengembalikan alasan teknis (`'Pemberian: <id>'`, `'Penugasan: <id>'`, `'Dibatasi: <id>'`, `'Izin belum tersedia.'`, dll.). `permissionCatalog` belum memuat `system:access:inspect`.
- Klien yang membaca `profile.role` dari sesi portal: `msa-session.js:103,105` dan `msa-portal.js:28` (hanya label lewat `msaRoleLabel`, fallback "Akun pelayanan"). `msa-accounts.js`/`msa-devices.js` membaca `client.state.role` dari klien Admin, bukan profil sesi portal; jangan diubah.

## Berkas yang boleh ditulis
- `backend/msa-portal-session.mjs`: hanya `describe()` dan pendaftaran rute baca baru di bawah `/api/portal/`.
- `backend/msa-access.mjs` (baru): pencarian akun + perhitungan akses efektif, memakai `loadSnapshot`/`mapLegacy`/`evaluate` yang ada.
- `backend/msa-authz.mjs`: tambah `system:access:inspect` ke katalog aktif (cakupan `platform`) dan ke `platform-superadmin`; ekspor kecil bila perlu. Jangan ubah keputusan `evaluate()` yang sudah diuji.
- `backend/msa-authz-store.mjs`: hanya bila perlu pemuat baca per organisasi; tanpa cache.
- `tests/msa-access.test.mjs` (baru), `tests/msa-authz.test.mjs` (kasus katalog baru), dan tes emulator/browser yang memeriksa bentuk respons sesi bila assertion lama membaca `role` (ubah bersama, catat lama → baru).
- `docs/status/2026-11-16-codex-1de-api-organisasi-akses.md` (laporan).

Jangan sentuh: UI (`msa-*.html/js/css`, `ui/`), `server.mjs`, `admin-server.mjs` kecuali pendaftaran modul baru memang wajib di sana (catat), `firestore.rules`, `package.json`, `msa-accounts.mjs`, jalur Mentor/perangkat/absensi.

## Isi
1. **Profil sesi (1E)** `GET /api/portal/session` dan respons login:
   - Superadmin: tetap `role:'superadmin'` (UI butuh pil "Melihat sebagai Superadmin").
   - Non-Superadmin: **tanpa** `role`, ID peran, atau daftar izin (ADR §2.6).
   - Tambah `organizations:[{id, name, status:'active'|'inactive', modules:[{href,label}], assignments:[{label, until}]}]`, hanya organisasi tempat akun punya sumber izin aktif (Superadmin: semua organisasi, termasuk nonaktif). `modules` per organisasi memakai probe yang sama dengan sekarang, dievaluasi untuk organisasi itu. `assignments.label` adalah label tugas manusia ("PIC Pelayanan Natal GBI Contoh"), `until` tanggal ISO; hanya penugasan pada organisasi itu (tidak ada penugasan dari organisasi di luar daftar).
   - `modules` tingkat atas dipertahankan apa adanya agar halaman lama tidak berubah.
2. **Konteks per permintaan (1E):** organisasi aktif dikirim klien per permintaan (header atau parameter; pilih salah satu dan dokumentasikan). Server **tidak** mempercayainya sebagai izin: setiap modul tetap mengevaluasi izinnya. Bila organisasi tidak lagi ada di daftar akun, balas 403 dengan kode galat yang dapat dikenali, mis. `{error:'Akses ke organisasi ini berakhir.', code:'organization-revoked'}`.
3. **Inspektor (1D)**, semua butuh `system:access:inspect` (403 tanpa data apa pun bila tidak):
   - `GET /api/portal/access/accounts?q=&category=`: minimal 2 huruf; cari username/nama tampilan; kembalikan `{uid, username, displayName, category}`; batas hasil kecil (mis. 20). Tidak ada email, nomor HP, atau data anak.
   - `GET /api/portal/access/accounts/:uid/organizations/:orgId`: `{account:{uid,username,displayName,category}, organization:{id,name}, superadmin:bool, complete:true, permissions:[{code, name, category, decision:'allowed'|'denied', reasons:[{kind, text}]}]}` untuk **semua izin katalog** (aktif dan planned) agar UI boleh menampilkan "N dari M"; `complete:true` menegaskannya. `kind` ∈ `grant|assignment|legacy|none|restricted|category|expired|revision|delegation|planned|superadmin`. `text` bahasa Indonesia manusia, mis. "Pemberian: Pengelola · organisasi Yayasan Contoh", "Penugasan: PIC Pelayanan Natal · berakhir 22 Des", "Sumber lama: keanggotaan Stage 8", "Kategori akun tidak boleh membaca data privat anak". Nama izin dan kategori (Sistem, Organisasi, Pelayanan, Penugasan, Kehadiran & data anak, Perangkat) disusun server.
   - Keputusan memakai `evaluate()` yang sama dengan penegakan, dalam satu transaksi baca dengan satu `now` (§12.3); tidak ada jalur keputusan kedua.
4. **Flag:** inspektor dan perubahan profil hanya hidup bila `ABC_MSA_AUTHZ==='1'` dan namespace `test-*`; flag mati = respons sesi persis seperti sekarang. Catat bila keputusan ini perlu ditinjau pengguna.

## Tes
- `tests/msa-access.test.mjs` (stub/emulator `test-*`, data fiktif): non-Superadmin tidak menerima `role`; organisasi di luar sumber izin tidak muncul; penugasan hanya untuk organisasinya; Superadmin melihat semua organisasi termasuk nonaktif; 403 `organization-revoked`; inspektor 403 tanpa data untuk non-Superadmin; untuk fixture Stage 8/9, keputusan inspektor = keputusan penegakan; alasan untuk restricted/expired/revision/delegation/planned/category; `complete:true` dan jumlah izin = ukuran katalog.
- Jalankan: `node --test tests/msa-authz.test.mjs tests/msa-authz-store.test.mjs tests/msa-access.test.mjs`, `npm.cmd run check`, `npm.cmd test`, `npm.cmd run test:stage8`, `test:stage9a`, `test:stage9b1`, `test:stage9b2` tanpa flag dan dengan `ABC_MSA_AUTHZ=1`. Bila emulator/Java/Chrome/`node_modules` tidak ada di worktree, laporkan apa adanya dan sebut perintah untuk integrator.

## Aturan
Ikuti `AGENTS.md`. Tanpa dependensi baru, tanpa refaktor di luar lingkup. Pesan galat lama tidak berubah. Hanya data fiktif. Tidak commit/push. Laporan wajib memuat Kontrak yang berubah (bentuk respons sesi lama → baru, rute baru, kode galat), Kebutuhan integrasi (UI M1: `msa-session.js`, `msa-portal.js`), Serah terima, hasil tes aktual per perintah dan per flag, serta sisa (M3 koleksi baru, step-up, penjaga Superadmin, pembatasan laju pencarian akun).
