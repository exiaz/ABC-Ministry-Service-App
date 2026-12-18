# Absensi kantor: tolak di luar radius + deteksi dugaan fake GPS

Agent: Claude · Branch: development · Base: development @ 6c7152d · Date: 2026-12-18
Status: IMPLEMENTED · Production: NO-GO

## Summary
Keputusan user 18 Des 2026: absen kantor tanpa pengecualian sekarang **ditolak** jika tanpa lokasi, titik kantor belum ada, akurasi > 100 m, atau di luar radius (dulu hanya ditandai). Absen di dalam radius yang menunjukkan tanda lokasi palsu tetap tercatat, berstatus `review` dengan flag `suspected-mock`, dan ditampilkan paling atas di antrean Tinjau untuk pemegang `office:attendance:review` (Supervisor, Superadmin, Pengelola). Staf tidak melihat flag dan alasannya.

## Changes
- `backend/msa-office-attendance.mjs`:
  - `evaluateReading` sekarang melempar 422 dengan pesan Indonesia (tidak ada yang ditulis).
  - `mockReasons` baru: `repeated-coordinates` (koordinat sama persis dengan raw mana pun dalam masa retensi), `perfect-accuracy` (akurasi ≤ 1 m), `impossible-travel` (check-in → check-out > 70 m/s).
  - `hideStep`/`forStaff` menghapus flag dan `suspect` dari response, list dan detail (termasuk history) untuk non-reviewer.
  - Policy baru: `mockAccuracyM`, `maxSpeedMps`. `noticeVersion` naik ke `4D-2026-12-18` beserta teks pemberitahuan baru.
- `msa-office.js`:
  - Label flag `dugaan lokasi palsu` beserta alasannya.
  - Banner jumlah dugaan di antrean Tinjau; record dugaan diurutkan paling atas.
  - `resultText` sekarang menangani flags kosong.
  - Teks checkbox tanpa lokasi, pengecualian, dan pencabutan disesuaikan.
- Tes:
  - `tests/msa-office-attendance.test.mjs`: menambah assert nilai policy baru.
  - `tests/emulator/msa-office-attendance.test.mjs`: tolak 422, flag disembunyikan dari staf, `repeated-coordinates`, `impossible-travel`, `perfect-accuracy`.
  - `tests/emulator/msa-office-ui.mjs`: alur tolak, lalu dugaan, lalu antrean supervisor.
  - `tests/emulator/msa-home-summary.test.mjs` dan `tests/emulator/msa-org-reports.test.mjs`: titik di luar radius diganti titik dugaan. Pembuatan site lewat org-manager (sudah ditolak sejak 6c7152d) diganti Supervisor/seed langsung.

## Kontrak yang berubah (mandatory, for other agents)
- `POST office-attendance` (check-in) dan `check-out`: pembacaan di luar radius, tanpa lokasi (tanpa pengecualian), tanpa site, atau akurasi > 100 m sebelumnya 200 + flag (`outside-radius`/`no-location`/`no-site`/`low-accuracy`), sekarang **422** + `error`.
- Flag baru `suspected-mock` dan field `suspect: string[]` pada step `checkIn`/`checkOut`. Keduanya hanya muncul untuk reviewer.
- `OFFICE_POLICY.noticeVersion` `4D-2026-12-14` → `4D-2026-12-18`. Staf akan diminta menyetujui ulang pemberitahuan.
- Teks assertion UI: `di luar radius kantor` / `tanpa lokasi` sebagai hasil rekaman → sekarang pesan error di dialog.

## Kebutuhan integrasi (for the integrator)
- `sw.js` cache version: tidak ada (PWA lama sudah dihapus).
- New modules in `server.mjs`: no.
- Proposed `PROJECT_STATUS.md` index line: Absensi kantor menolak absen di luar radius/tanpa lokasi; dugaan fake GPS ditandai untuk peninjau (18 Des).

## Actual verification
Dijalankan setelah sesi inventory-funding selesai (base `eb88418`):
- `npm.cmd run check`: 356 file lulus.
- `node --test tests/msa-office-attendance.test.mjs`: 1/1.
- `firebase emulators:exec` (memakai fallback TCP `jdk.net.unixdomain.tmpdir`), tes `msa-office-attendance`, `msa-home-summary`, `msa-org-reports`: 6/6.
  - Run pertama gagal 1 karena kesalahan di tes: check-out tambahan menaikkan revisi record `b`. `request-correction` sekarang memakai `meta(3)`.
- `firebase emulators:exec` `tests/emulator/msa-office-ui.mjs` (Chrome, 360/768 px): 1/1.
- Tidak dites: `npm.cmd test` penuh, perangkat fisik dengan aplikasi fake GPS asli, browser selain Chrome.

## Risks and open questions
- Heuristik bukan bukti. Geolocation Wi-Fi di desktop bisa mengulang koordinat yang sama (false positive `repeated-coordinates`). Fake GPS dengan jitter dan akurasi wajar tidak terdeteksi.
- `impossible-travel` hanya bermakna jika ada lebih dari satu titik kantor yang berjauhan, karena kedua pembacaan wajib di dalam radius.
- Staf tetap melihat status `review` tanpa alasan.
- Belum ada notifikasi email/push. Peringatan hanya muncul di dalam aplikasi (antrean Tinjau dan jumlah tugas Beranda yang sudah ada).
- Absen di dalam radius dengan akurasi tinggi bisa gagal di dalam gedung yang sinyalnya buruk.

## Serah terima
- Task author and turn status: Claude, aktif.
- Baseline commit: 6c7152d; scope: file di bagian Changes plus file status ini.
- Local changes of other tasks that are kept: `.claude/launch.json`, `local-auth-pilot.mjs`, `tests/auth-pilot.test.mjs`, `tests/fixtures/msa-calendar.mjs`, `tests/fixtures/msa-core.mjs`, `tests/msa-portal-browser.mjs`, `screenshots/msa-stage9a-*`.
- Remaining work: review lintas provider disarankan (perubahan aturan Absensi). Worktree kosong `.claude/worktrees/office-fakegps-test` (detached di 6c7152d, tanpa perubahan) masih ada.

## For the reviewer
- Requested focus: tidak ada kebocoran `suspect` ke staf (list/detail/history/response), urutan read sebelum write di transaction, dan pesan 422.
- Diff: `git diff 6c7152d -- backend/msa-office-attendance.mjs msa-office.js tests/msa-office-attendance.test.mjs tests/emulator/msa-office-attendance.test.mjs tests/emulator/msa-office-ui.mjs tests/emulator/msa-home-summary.test.mjs tests/emulator/msa-org-reports.test.mjs`

## Answers to the review
Review Codex read-only atas `bd0833c` (task `codex-b43dcc1a`, effort medium, review diff statis). Perbaikan ada di `08c897a`.
- R1 (high): situs berdekatan dengan radius berbeda bisa menolak staf yang ada di dalam radius situs lain. **Accepted.** Sekarang dipilih situs terdekat yang radiusnya memuat titik. Tes overlap ditambahkan. Verified: yes.
- R2 (medium): `limit(20)` situs aktif bisa menolak staf di kantor ke-21. **Deferred.** Shortcut lama yang sudah tercatat; organisasi pilot punya jauh di bawah 20 kantor.
- R3 (medium): `limit(5)` dipasang sebelum longitude dicek. **Accepted.** Diganti dengan dua equality filter (lat dan lng) dan `limit(1)`. Raw yang sudah lewat retensi tetapi belum dihapus TTL tetap dihitung; tercatat sebagai shortcut. Verified: yes.
- R4 (medium): check-out memperpanjang `expiresAt` koordinat check-in. **Deferred.** Perilaku ini sudah ada sebelum commit ini (4D-1), di luar scope.
- Fokus leak, transaction dan bypass: no findings dari Codex.
- Verifikasi setelah perbaikan: `npm.cmd run check` lulus; emulator office-attendance, home-summary, org-reports dan office-ui 7/7.
