# 1C — Implementasi inti `msa-authz` (brief untuk Codex)

Dari: Claude (orkestrator) · Untuk: Codex (write, bridge) · Baseline: `2748f4a` · Tanggal: 15 November 2026
Acuan mengikat: `docs/msa-plan/adr/ADR-001-model-izin.md`, **terutama bagian 12** (mengalahkan bagian lain bila bertentangan).

## Lingkup tahap ini (M0 inti + M1 pemetaan, tanpa perubahan perilaku aplikasi)
Bangun inti evaluator sebagai modul **murni** (tanpa Firestore, tanpa HTTP) supaya semua aturan ADR bisa diuji cepat dan tuntas. Pemuat Firestore, pemasangan ke Stage 8/9 (M2) dan inspektor (M4) adalah tahap berikutnya.

### Berkas yang boleh ditulis (scope bridge; jangan sentuh yang lain)
- `backend/msa-authz.mjs` (baru)
- `tests/msa-authz.test.mjs` (baru)
- `tests/fixtures/msa-authz.mjs` (baru, data fiktif)
- `docs/status/2026-11-15-codex-1c-msa-authz.md` (baru, laporan)

### Isi `backend/msa-authz.mjs`
1. **Katalog izin** (ADR §3) sebagai konstanta beku, dengan status `active|planned`; izin `planned` tidak boleh dipasang ke peran.
2. **Peran sistem** (ADR §4) sebagai konstanta; validator peran custom: ID tetap `^[a-z][a-z0-9-]{2,47}$`, label bebas, izin ⊆ katalog aktif, `allowedScopes`, status `active|archived`; tolak peran dasar "Anggota" yang memuat izin selain portal pribadi (§12.8).
3. **Jenis penugasan** (ADR §2.5) dengan paket izin, boleh-didelegasikan, batas masa; paket `legacy-read` untuk PIC hasil migrasi (§12.1).
4. **`evaluate(input) → {allowed, reasons[]}`** murni. `input`: `actor` (uid, `accountRevision`, `identityRevision`, `category`, status aktif), `permission`, `resource` (tipe, id, rantai leluhur yang **sudah dibaca otoritatif** oleh pemanggil: organisasi/program/event/lokasi/group), `now`, daftar `grants`, `assignments`, `restrictions`, peran yang dirujuk, dan hak pemberi untuk penugasan terdelegasi. Aturan: §2.2 langkah 1–6, Superadmin absolut (§2.3, K1) tetapi tetap mewajibkan prinsipal sah, ikatan revisi (§12.3), kedaluwarsa terhadap `now`, cakupan dan leluhur (§12.4: `resource.organizationId` salinan harus cocok rantai), tuple group lengkap, pembatasan menang kecuali untuk Superadmin, delegasi satu tingkat dan pemberi harus masih berhak (§12.2), `students:private:read` hanya kategori `staff` ke atas (§12.8).
5. **Validator mutasi murni**: `checkGrantChange`, `checkAssignment` (aturan subset + batas waktu min(jenis, hak pemberi) + tidak untuk diri sendiri bila memperluas hak + satu tingkat), `checkSuperadminGuard(activeSources, change)` yang menghitung sumber aktif dari model lama dan baru (§12.5; Superadmin tanpa `validUntil`), `checkRestore(currentAuth, document)` yang menolak pemulihan yang menyentuh pemberian/penugasan/pembatasan (§12.7).
6. **Pemetaan M1 murni** dari bentuk data lama ke sumber virtual: keanggotaan Stage 8 (`coreRoles`), grant event Stage 9, grant A1 (`roles[]`), PIC event lama. Hanya dokumen aktif dan terikat revisi; `events:pic` → kelayakan, bukan izin; PIC lama → `event-pic` paket `legacy-read` (§12.1).
7. **Step-up (§12.6)**: fungsi murni untuk membuat sidik jari operasi dan memvalidasi token (terikat sesi, UID, operasi, sidik jari, kedaluwarsa 2 menit, sekali pakai lewat penanda yang diberikan pemanggil). Tidak menyimpan atau menerima kata sandi.

### Tes `tests/msa-authz.test.mjs` (node:test, data fiktif)
Wajib mencakup setiap baris "Daftar tes tambahan 1C" di ADR §12 dan skenario §8 yang relevan Fase 1 (3, 4, 5, 8; skenario 1 memakai `events:read`), plus: tolak default, gabungan banyak peran, peran diarsipkan, label diganti tidak berpengaruh, izin `planned` ditolak di peran, pembatasan menang, kesetaraan pemetaan M1 terhadap perilaku pemeriksaan lama untuk fixture yang mewakili `backend/msa-core.mjs`, `msa-events.mjs`, `msa-accounts.mjs`.

## Aturan
- Ikuti `AGENTS.md`. Tanpa dependensi baru, tanpa perubahan pada modul/route yang ada, tanpa flag yang mengubah perilaku server. Tidak commit/push.
- Gaya kode mengikuti `backend/msa-core.mjs`; pesan galat yang tampil ke pengguna berbahasa Indonesia.
- Hanya data fiktif; tidak ada data anak.
- Jalankan `npm.cmd run check` dan `npm.cmd test`; laporkan hasil apa adanya (jumlah lulus/gagal).

## Laporan
`docs/status/2026-11-15-codex-1c-msa-authz.md` dengan Kontrak yang berubah, Kebutuhan integrasi, Serah terima, daftar fungsi ekspor, pemetaan setiap aturan ADR §12 ke tes, hasil tes aktual, dan keputusan yang menunggu (mis. bentuk data untuk M2).
