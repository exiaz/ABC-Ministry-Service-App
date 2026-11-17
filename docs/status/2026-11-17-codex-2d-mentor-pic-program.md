# 2D — Mutasi Mentor dan paket PIC program

Agen: Codex worker write, tanpa delegasi · Branch: `agent/2d-mentor-pic` · Tanggal: 2026-11-17
Baseline aktual: `d88e0abe9a1efe9750bc9c5206cac08fa4eec670`; brief menyebut `ca710a7`.
Status: **PARTIAL / TESTED UNIT** · Produksi: **NO-GO**.

## Ringkasan
Adapter Mentor memakai `setPermanentMentor` dan `setTemporaryMentor` yang sudah ada, tanpa mengubah `assignments.js`. Pembacaan model minimal, pemeriksaan izin, receipt, delta dokumen dan audit berada dalam satu transaksi. Evaluator PIC program sudah mengikuti keputusan §6c. **Pembuatan/perubahan event oleh PIC program melalui HTTP belum selesai:** service event yang harus diubah berada di luar daftar berkas yang diizinkan.

## Perubahan
- `backend/msa-assignments.mjs`: memuat kelompok yang terdaftar pada tuple schoolId+groupId sumber legacy organisasi, Mentor asli, default, override, snapshot dan sesi sekolah yang menyertakan kelompok. Mutator asli menolak tanggal lampau, Mentor di luar direktori dan sesi tidak sesuai. Hanya assignment berubah, snapshot baru dan event mutator baru yang ditulis; tidak menulis absensi, kelompok, Mentor, maupun snapshot lama. Revisi, existingId, requestId dan audit `msaCoreAudit` tanpa nama/kontak ditambahkan; otorisasi diulang sebelum menulis. Semua kueri dibatasi 200, delta maksimal 450 dokumen.
- `backend/msa-route.mjs`: POST/PUT untuk Mentor tetap/pengganti. Endpoint Mentor lama tanpa kelompok kini 400, bukan 503.
- `backend/msa-authz.mjs`: `program-pic` berisi programs:read + events:read/create/edit, batas 365 hari sejak validFrom dan akhir sumber pemberi. Supervisor bawaan memperoleh programs:read; pengelola sudah memilikinya. Turunan hak hanya untuk event pada program dan organisasi yang cocok; rantai program/event otoritatif tetap harus disediakan pemanggil. Hak publish/cancel/assignments tidak ditambahkan. Evaluasi memeriksa hak pemberi pada konteks program dan event, termasuk pembatasan.
- Tes: HTTP memakai store fiktif untuk mutasi Mentor, hash dokumen historis/absensi, replay, revisi, tuple/cross-school, tanggal lampau dan recheck. Tes evaluator/store mencakup paket program, isolasi, batas 365 hari, kedaluwarsa tepat validUntil dan pencabutan pemberi. Tes HTTP emulator Mentor diperbarui menjadi skenario sukses; tes HTTP paket program ditambahkan, belum dieksekusi.
- `backend/msa-authz-store.mjs`, `backend/msa-access.mjs` dan `assignments.js` tidak perlu diubah untuk bagian yang selesai.

## Kontrak yang berubah
Prefiks: `/api/stage9a/organizations/:organizationId/assignments`.

| Metode dan path | Kontrak |
|---|---|
| GET `/mentors` | `canChange:true`, `mentors:[{id,name}]`, kelompok dengan history termasuk revision dan `sessions:[{id,date,override:[{id,mentorId,revision}]}]`; hanya sesi belum lampau/nonlegacy |
| POST/PUT `/mentors/:groupId/permanent` | `{mentorId,effectiveFrom,existingId?,expectedRevision?,requestId,reason,confirmed:true}` |
| POST/PUT `/mentors/:groupId/sessions/:serviceSessionId/temporary` | `{mentorId,existingId?,expectedRevision?,requestId,reason,confirmed:true}` |
| POST `/mentors` | 400: pilih kelompok dan jenis penugasan |

Mutasi sukses `{updated:true,id,revision}`. existingId menunjuk rencana/override yang disunting; expectedRevision opsional memeriksa revisi dokumen itu (dokumen legacy tanpa revisi = 0). Request yang sama mengembalikan hasil tersimpan; penggunaan ulang requestId dengan isi/target berbeda ditolak 409. Konfirmasi, alasan dan UUID tetap mengikuti validator mutasi bersama. Tidak ada model Mentor kedua atau migrasi.

PIC program tidak lagi memerlukan `msaCorePrograms.validUntil`. `impact` dari preview menjadi satu kalimat: “Dapat membaca program, serta membaca, membuat dan mengubah pelayanan di program ini sampai <tanggal>”. `maxValidUntil` = min(validFrom + 365 hari, akhir hak pemberi). `programs:read` mengizinkan cakupan program pada katalog. Evaluator tidak memberikan hak organisasi menyeluruh.

## Verifikasi aktual
- `node --test --test-concurrency=1 tests/msa-assignments.test.mjs tests/msa-authz.test.mjs tests/msa-authz-store.test.mjs tests/msa-access.test.mjs tests/msa-partners.test.mjs`: **74/74 PASS**, termasuk HTTP listener dengan store fiktif; bukan emulator Firestore.
- `npm.cmd run check`: **283 JS/MJS PASS**, sintaks dan impor lokal. Setelah perubahan terakhir: tes terarah 74/74 diulang dan `node --check tests/emulator/msa-assignments.test.mjs` PASS.
- `git diff --check` serta pemeriksaan terarah path tugas: PASS.
- `npm.cmd test`: **FAIL**. Keluaran memperlihatkan kegagalan `agent-collab`, `collab-hooks`, `workspace-lock`, `local-demo` dan `stage3-launcher`; tes hook memuat lingkungan worker serta konflik lingkup/ekspektasi registrasi, sedangkan launcher berhenti karena dependensi belum lengkap. Tidak diperbaiki di tugas ini dan tidak dinyatakan sebagai regresi/historis tanpa perbandingan baseline. Output keseluruhan terpotong; jumlah total tidak diklaim.
- `node tests/stage3.mjs --assignments`, `--partners`, `--authz`: **berhenti pada prasyarat dependensi**.
- `node tests/stage3.mjs --stage8`, `--stage9a`, `--stage9b1`, `--stage9b2`, masing-masing dengan ABC_MSA_AUTHZ/ABC_MSA_AUTHZ_M3 = 0 dan 1: **8 percobaan berhenti pada prasyarat dependensi**.
- `node_modules/firebase-admin` dan `node_modules/firebase-tools` tidak tersedia. Tidak memasang dependensi atau melewati gerbang runner. Tes emulator baru, konkurensi/retry Firestore nyata dan browser belum dijalankan.

## Risiko dan pertanyaan terbuka
1. **Blocker B / HTTP event:** `backend/msa-events.mjs` menjalankan `access(tx,actor,org,action)` pada konteks organisasi sebelum membaca event/program dalam `save`, serta pada list/detail. PIC program hanya mempunyai cakupan program; evaluator benar tidak boleh menganggapnya izin organisasi. Karena file itu tidak termasuk lingkup tulis, tidak disiasati dengan model/event writer kedua atau memperluas izin organisasi. Permintaan perluasan lingkup sudah dikirim melalui pertanyaan asinkron; belum ada jawaban saat laporan ditulis. Perlu meneruskan konteks event/program otoritatif dan memeriksa konteks lama/baru pada perubahan program, serta recheck/receipt/published-edit yang sudah ada. **Skenario PIC membuat/mengubah event via HTTP belum tercapai.**
2. Fungsi Mentor asli memakai jam WIB internal untuk validasi/sinkronisasi, sedangkan adapter mengambil `now` sekali untuk otorisasi/audit. Tidak mengubah perilaku fungsi asli; batas tengah malam belum diuji dan jam injeksi adapter bukan jam injeksi mutator.
3. Batas data pilot 200 bisa menolak pembacaan/mutasi ketika riwayat/sesi sudah banyak; tidak ada pagination atau pemangkasan riwayat.

## Kebutuhan integrasi
- Tab Mentor memakai endpoint kelompok baru, direktori `{id,name}`, sesi mendatang, existingId/revision dan confirmed:true. Pertahankan alasan, konfirmasi dan refresh sesudah sukses.
- Dialog PIC program memakai impact/limitText server dan berhenti mewajibkan akhir program. Jangan menyatakan CRUD event program siap sebelum blocker HTTP diselesaikan.
- Tidak ada aset UI/cache/modul statis baru; `sw.js`, server root, rules, package.json dan PROJECT_STATUS.md tidak diubah.
- Usulan indeks status: “2D mutasi Mentor dan evaluator PIC program diuji unit; emulator terhalang dependensi; service HTTP event scoped PIC memerlukan perluasan lingkup.”

## Serah terima
- Codex menyerahkan hasil kepada orkestrator. Tidak commit/merge/push, delegasi, perubahan konfigurasi agen, UI atau pemasangan dependensi.
- Berkas tugas diubah: tiga backend (`msa-assignments.mjs`, `msa-authz.mjs`, `msa-route.mjs`), empat tes (`msa-assignments.test.mjs`, `msa-authz.test.mjs`, `msa-authz-store.test.mjs`, `emulator/msa-assignments.test.mjs`) dan laporan ini.
- Perubahan awal milik sesi lain dipertahankan: `.agents/bin/delegate.mjs`, `.agents/hooks.json`, `.agents/hooks/{collab-guard,policy,workspace-lock}.mjs`, `.agents/skills/beads/{SKILL.md,agents/openai.yaml}`, `.agents/skills/no-ai-slop/{SKILL.md,eval.md}`, `.codex/config.toml`.
- Skill Karpathy Guidelines dibaca. Skill Codebase Memory tidak dapat diakses (access denied); memakai sumber terarah. `rg` tidak tersedia, memakai PowerShell. Tidak re-index atau mengubah konfigurasi.
- Selanjutnya: persetujuan lingkup service event, implementasi scoped HTTP beserta tes sukses/penolakan, lalu verifikasi emulator dengan dependensi tersedia. Penerima membaca ulang diff dan isi terbaru sebelum menulis.

## Usulan commit
Summary: `feat(assignments): persist mentor changes and scope program PIC rights`

Description:
- Persist mentor mutations atomically through existing assignment functions.
- Bound program PIC permissions by program, annual expiry and grantor rights.
- Add focused coverage and document the scoped event HTTP integration blocker.
