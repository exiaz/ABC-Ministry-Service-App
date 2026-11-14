# P6b2: akses rangkuman Mentor dan PIC

Agen: Codex worker; branch `agent/codex-p6b2-akses`; basis `2e50f2b240419e83d1b38abca65cbc7a0deeb33b`; 2026-11-14.
Status: IMPLEMENTED / unit TESTED; produksi NO-GO.

## Bukti sebelum implementasi
- Actor terpercaya: `backend/msa-portal-session.mjs:26-31`, dispatch `backend/msa-http.mjs:59-64`; A1 memeriksa token/provider dan revisi akun (`backend/msa-auth.mjs:100-114`).
- Penautan dengan bukti: `backend/msa-registration.mjs:178-189`. Pola identitas `backend/msa-mentor-devices.mjs:30-33` mewajibkan akun active/ready, identity verified, tanpa recoveryLock; link active dengan UID, mentorId, revisi dan scope identik. Endpoint menerapkan pemeriksaan tersebut melalui transaksi sendiri; bukan memakai sesi/perangkat absensi sebagai izin dasbor.
- Default bertanggal: `assignments.js:8-10`; server membaca koleksi di `backend/firestore-emulator.mjs:115-130`. Resolver memilih tanggal efektif terbaru <= hari WIB; belum efektif/disabledFrom <= hari ini tidak ikut. Tanggal rusak atau duplikat tanggal terbaru ditolak 403; pergantian dengan tanggal berbeda mengikuti urutan efektif.
- Tuple: `backend/access-control.mjs:4`; grant tervalidasi dan permission ditulis bersama (`backend/admin-accounts.mjs:47-54,74`). `adminPolicy` memeriksa owner, state dan revisi (`backend/admin-accounts.mjs:13-20`).

## Perubahan dan peran
`backend/msa-attendance-summary.mjs:15-60`: satu resolver cakupan; diulang sebelum response (`:65-66,120`). Mentor tertaut AKTIF untuk seluruh riwayat kelompok tetap kini. PIC legacy AKTIF untuk pasangan school/group unik dari grant akun yang seluruh tuplenya masih disetujui permission aktif; dimensi sesi diabaikan setelah validasi. Superadmin tetap penuh. Admin A1/legacy tanpa policy PIC, Volunteer tanpa tautan, Mentor pengganti saja, akun/link dicabut dan scope ambigu tetap 403. Policy server tidak mengenal role legacy `admin`; tidak ditebak.

## Kontrak yang berubah
Endpoint sama: Superadmin saja -> ditambah Mentor/PIC berscope. Lintas sekolah wajib schoolId (400 bila absen); kelompok/sekolah di luar scope 403. PIC latest total <3 menghilangkan excused/absent/unmarked; total/present tetap. Allowlist/trend tetap; tanpa penulisan, pembacaan siswa atau attendanceHistory. Sebelas skenario lama dipertahankan; hanya judul tes peran tanpa tautan diperjelas. Berkas tes: `tests/msa-attendance-summary.test.mjs` (+33 tes).

## Verifikasi aktual
- `node tests/check.mjs`: 253 berkas lulus.
- `node --test tests/msa-attendance-summary.test.mjs`: 44/44.
- `npm.cmd test`: 315/321; enam gagal: `tests/collab-guard.test.mjs:28,51,62`, `tests/workspace-lock.test.mjs:122` (konteks worker/hook); `tests/local-demo.test.mjs:32`, `tests/stage3-launcher.test.mjs:66` (dependensi worktree belum lengkap). Seluruh tes rangkuman lulus.
- `git diff --check`: lulus.

## Kebutuhan integrasi
Tanpa modul baru/server.mjs, cache sw.js, wiring, rules atau dependensi. Integrator memperbarui PROJECT_STATUS dan mengulang suite di workspace utama.

## Serah terima dan risiko
Diserahkan kepada orkestrator; tanpa commit/delegasi. Perubahan awal `.agents/` dan `.codex/config.toml` dipertahankan. Dokumen keputusan dibaca dari workspace utama karena belum tersedia di worktree. Izin pairing kini menjadi izin baca kehadiran historis sesuai keputusan pengguna. Query penugasan menambah biaya; overflow ditolak. Belum diuji emulator/Firestore nyata, indeks produksi, browser atau latensi. Skill codebase-memory tidak terbaca (akses ditolak); sumber diperiksa langsung.

## Usulan commit
Summary: `feat(attendance): scope summaries to linked mentors and legacy PICs`
Description:
- Resolve and recheck attendance scope transactionally.
- Suppress small-cell breakdowns for PICs and cover authorization regressions.
