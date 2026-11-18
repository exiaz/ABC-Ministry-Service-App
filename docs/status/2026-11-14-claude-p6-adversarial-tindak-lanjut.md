# P6: tindak lanjut tinjauan adversarial rangkuman kehadiran (Claude)

Agen: Claude (orkestrator); peninjau Codex Sol read-only (`delegate.mjs --to codex --mode read`, tugas `codex-p6-adv`, 206 detik, tanpa perubahan berkas; transkrip `.git/msa-coord/reports/codex-p6-adv.log`) · Branch: development · Basis: ce14779 · Tanggal: 2026-11-14
Status: temuan diverifikasi dan diperbaiki; belum di-commit pada saat laporan ditulis. Produksi: NO-GO

## Hasil tinjauan
Tidak ditemukan bypass peran atau kebocoran data pribadi. Dua temuan, keduanya "terbukti di kode, belum direproduksi" menurut peninjau; saya memverifikasi keduanya di kode.

| # | Temuan (severity peninjau) | Keputusan | Tindakan |
|---|---|---|---|
| 1 | Sedang: batch dibaca untuk seluruh sekolah lalu disaring di memori; volume kelompok lain memengaruhi respons/biaya (`msa-attendance-summary.mjs:93-103`); tanpa pembatasan laju | **Diterima, diperbaiki** (volume). Pembatasan laju **ditunda** | Kueri batch kini per kelompok terpilih: `where schoolId == … and groupId == g and serviceSessionId in (kunjungan yang memuat g)`; hanya batch kelompok berizin yang dibaca. Pembatasan laju/konkurensi tidak ada di endpoint mana pun di proyek ini; perlu keputusan lintas endpoint, bukan perbaikan lokal |
| 2 | Rendah: `notice` "Pilih sekolah" dikembalikan sebelum `groupId` diperiksa terhadap cakupan (`:79-82`), bertentangan dengan aturan 403 P6a | **Diterima, diperbaiki** | Untuk Mentor/PIC, `groupId` di luar gabungan cakupan kini 403 sebelum `notice`. Tidak terbukti membocorkan keberadaan kelompok (peninjau), hanya inkonsistensi kontrak |

Skenario 1-10 lain diperiksa peninjau tanpa masalah (eskalasi peran, Mentor, PIC, race, kebocoran data, portal, XSS klien, enumerasi sekolah), seluruhnya kesimpulan dari kode, bukan hasil tes runtime.

## Perubahan
- `backend/msa-attendance-summary.mjs`: loop batch per kelompok; pemeriksaan cakupan `groupId` sebelum `notice`.
- `tests/msa-attendance-summary.test.mjs`: tes regresi baru (46 tes): setiap kueri `sessions` harus memuat filter `groupId` kelompok berizin, batch kelompok lain tidak ikut; `groupId` di luar cakupan tanpa `schoolId` → 403; `groupId` berizin → `notice`. Kontrak respons tidak berubah.

## Verifikasi aktual
`node tests/check.mjs` 254 berkas lulus; `git diff --check` lulus; `npm.cmd test` **323/323**; `node tests/stage3.mjs --stage9b2` PASS. Tes regresi belum diuji dengan "mutation" (menjalankannya terhadap kode lama untuk memastikan gagal); alasannya logika kueri lama jelas tidak memuat filter `groupId`.

## Cakupan tes yang masih kurang (disebut peninjau, DITUNDA)
Tengah malam WIB; perubahan dokumen kelompok/sekolah bersamaan di tengah transaksi; sesi kedaluwarsa pada dispatch; beban transaksi Firestore nyata. Fixture tidak meniru isolasi transaksi (`tests/msa-attendance-summary.test.mjs:13-14`). Query baru (`schoolId` + `groupId` + `serviceSessionId in`) kemungkinan butuh indeks komposit di Firestore produksi; belum diuji.

## Kebutuhan integrasi dan serah terima
Tidak ada perubahan `firestore.rules`, UI, atau kontrak respons. Pembatasan laju endpoint (lintas endpoint) perlu keputusan pengguna/Codex. Tidak ada push/merge/deploy.

## Usulan commit
Summary: `fix(attendance): batasi pembacaan batch ke kelompok berizin dan periksa cakupan sebelum notice`
Description: menindaklanjuti tinjauan adversarial: kueri batch per kelompok terpilih agar volume kelompok lain tidak memengaruhi respons atau biaya; groupId di luar cakupan kini 403 sebelum notice pilih sekolah. Satu tes regresi baru.
