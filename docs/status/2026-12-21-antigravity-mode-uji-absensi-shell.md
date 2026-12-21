# Pembaruan Mode Uji (Build Test), Absensi Kantor, dan Penyelarasan Shell/Pil

Agent: Antigravity · Branch: development · Base: development @ 64bbbad · Date: 2026-12-21
Status: IMPLEMENTED · Production: NO-GO

## Summary
Menyelesaikan audit dan perbaikan UI/UX menyeluruh pada seluruh 23 halaman aktif `msa-*.html`, menambahkan peluncur Mode Uji (Build Test) terisolasi tanpa ketik sandi dengan dukungan `adb reverse` untuk uji perangkat Android nyata, memperbaiki bug dialog dan alur `Titik kantor` + fitur hapus titik kantor (soft-delete teraudit), serta memindahkan kapsul `#msa-org` dari bagian atas layar dan merapikan proporsi bottom navigation serta komponen pil.

## Changes
- `docs/status/2026-12-19-antigravity-audit-perbaikan-ui-ux.md`, `PRODUCT.md`, `.impeccable/config.json`: dokumentasi audit UI/UX tahap 1–2 (seluruh 23 halaman aktif × 3 viewport + media `print`), `PRODUCT.md` hasil `/impeccable init`, dan `"buildPath": "code"`.
- `Start MSA Test.cmd`, `local-test-build.mjs`, `tests/emulator/msa-test-build.mjs`: peluncur Mode Uji lokal terisolasi (terpisah dari `Start MSA.cmd` dan produksi) dengan emulator port ephemeral, akun fiktif 1-ketuk (Superadmin `momor1n`, Supervisor `supervisor.uji`, Staf `staf.uji`, Mentor `mentor.uji` beserta kode aktivasi perangkat), seed data contoh seluruh modul, CSP `form-action` ke origin portal/mentor, serta `adb reverse` otomatis untuk port `4370`, `4375`, `4376`, `4377`.
- `backend/msa-office-attendance.mjs`: menambahkan `action: 'delete'` pada `saveSite` (soft-delete teraudit dengan izin `office:sites:manage`, `expectedRevision`, idempotency `requestId`, alasan wajib ≥5 huruf, jejak perubahan di subkoleksi `history`, dan tetap menjaga referensi `siteId` pada riwayat absensi lama); `sites.list` menyaring titik berstatus `deleted`.
- `msa-office.js`: menambahkan tombol `Hapus` + dialog konfirmasi beralasan pada kartu `Titik kantor`, tombol pintas `Atur titik kantor` di dialog Check-in saat gagal di luar radius/belum ada titik (khusus akun berizin `office:sites:manage`), keterangan & koordinat pada kartu `Titik kantor`, serta tombol `Lokasi saya` berikon pin berdampingan dengan `Pilih di peta`.
- `msa-session.js`, `msa-shell.css`, `ui/msa-admin.css`, `ui/msa-components.css`, `ui/msa-partners.css`:
  - Memindahkan `#msa-org` dari overlay `position: absolute` di atas konten (yang sebelumnya menembus scrim modal `Kelola`) ke footer rapi di bawah `<main>` dan menghapus `padding-top: 80px/88px` ekstra.
  - Memperbaiki bug spesifisitas `body.ui-admin :is(form,article,fieldset,#detail)` di `ui/msa-admin.css` yang membuat `<form>` di dalam `<dialog>` berubah menjadi kartu abu-abu bersarang dan membuat `.ui-btn--gray` (`Batal`, `Lokasi saya`) tidak terlihat.
  - Memperbaiki teks `Kelola` di bottom nav yang sebelumnya membesar ke `16px` (kini seluruh label nav bawah seragam `11px/14px`), mengecilkan indikator pil aktif ke `44×26` dan tombol `+` tengah ke `48×48` agar tidak saling bertabrakan di `360px`, merapikan lembar `Kelola` mobile (`border-radius: 20px`, disc `36px`), serta menyelaraskan ukuran `.ui-tab`, `.ui-chip`, `.ui-badge`, `.ui-btn` non-primary, dan sticky footer `.ptn-dialog .ui-sheet__actions`.
- Perbaikan audit UI/UX tahap 1–2 sebelumnya: `ui/msa-tokens.css`, `ui/msa-auth.css`, `ui/msa-finance.css`, `ui/msa-roles.css`, `ui/msa-volunteers.css`, `ui/msa-invitations.css`, `ui/msa-recap.css`, `ui/msa-import.css`, `ui/msa-assignments.css`, `ui/msa-inventory.css`, `ui/msa-reports.css`, `ui/msa-rundown.css`, `msa-intake.css`, `msa-visual.css`, `mentor-account.css`, `account-devices.css`, `visual-studio.css`, 20 berkas `msa-*.html` (favicon + loader `.ui-state`/`.ui-spinner`), serta konsistensi dialog/select/loader pada `msa-partners.js`, `msa-roles.js`, `msa-reports.js`, `msa-stories.js`, `msa-partner-kinds.js`, `msa-rundown.js`, `msa-invitations.js`, `msa-import.js`, `msa-finance.js`, `msa-inventory.js`.

## Kontrak yang berubah (mandatory, for other agents)
- Endpoint `POST /api/stage9a/organizations/:org/office-sites/:id` (`backend/msa-office-attendance.mjs`): tambahan aditif `action: 'delete'` dengan `{ requestId, expectedRevision, reason, confirmed: true }`; mengembalikan `{ id, revision, status: 'deleted' }`. Kontrak create/edit sebelumnya tidak berubah.
- `GET /api/stage9a/organizations/:org/office-sites`: menyaring item dengan `status === 'deleted'`.
- Posisi DOM `#msa-org` (`msa-session.js`): `document.body.prepend` (overlay atas) -> `document.body.append` (footer setelah `<main>`); seluruh `id`, class, ARIA, `#msa-org-sheet`, dan mekanisme revoke/placeholder tetap utuh.
- Tidak ada perubahan pada URL halaman, hash route, teks assertion tes lama, `firestore.rules`, autentikasi produksi, atau model data Absensi historis.

## Kebutuhan integrasi (for the integrator)
- `sw.js` cache version: no (tidak ada perubahan service worker).
- New modules in `server.mjs`: no.
- Proposed `PROJECT_STATUS.md` index line: `- 2026-12-21: Audit & perbaikan UI/UX menyeluruh (23 halaman aktif + cetak + shell/pil), Mode Uji lokal 1-ketuk + ADB reverse (`Start MSA Test.cmd`), perbaikan alur & hapus titik kantor teraudit (`docs/status/2026-12-21-antigravity-mode-uji-absensi-shell.md`).`

## Actual verification
- `npm.cmd run check`: **PASS** (361 berkas JS/MJS).
- `npm.cmd test`: **PASS** (470/470, termasuk `tests/ui-tokens.test.mjs`, `tests/ui-state-markup.test.mjs`, `tests/msa-office-attendance.test.mjs`).
- `node tests/pil-browser.mjs`: **PASS** (424 asersi pada 360/390/768/1100/1365/1440 px).
- `node --test tests/msa-portal-focus-browser.mjs`: **PASS** (2/2).
- Smoke browser suites (`tests/msa-volunteers-browser.mjs`, `tests/msa-invitations-browser.mjs`, `tests/msa-recap-browser.mjs`, `tests/msa-import-browser.mjs`): **PASS** (4/4).
- `npx.cmd impeccable detect --json` pada seluruh CSS yang diubah: **0 error** (0 warning pada berkas tahap 2 & perbaikan terbaru; 1 warning false-positive `.ui-timeline` pada `ui/msa-components.css` sesuai `.impeccable/config.json`).
- Uji end-to-end live Chrome `360px` pada Mode Uji (`http://127.0.0.1:4370/`): 4 peran tanpa sandi (`superadmin`, `supervisor`, `staff`, `mentor`) PASS; alur Check-in luar radius -> `Atur titik kantor` -> `Ubah` -> `Lokasi saya` PASS; tambah + hapus titik kantor PASS (`Titik kantor dihapus.`); verifikasi nav bawah (`11px` seragam, `fabOverlap: false`, `orgBelowH1: true`, `overflow: false`).
- Uji nyata perangkat Android via ADB (`BRP_NX1`, wireless ADB reverse `4370/4375/4376/4377`): halaman pilih peran, login, Absensi kantor, dan menu Kelola diverifikasi langsung bersama pengguna.
- Not tested: Safari/iOS, screen reader (NVDA/VoiceOver), suite emulator penuh `node tests/stage3.mjs`, dan `tests/msa-access-browser.mjs` penuh dengan emulator.

## Risks and open questions
- Mode Uji (`Start MSA Test.cmd`) khusus lokal (`127.0.0.1` + emulator fiktif) dan otomatis menolak lingkungan cloud/produksi (`demoEnvironment`).
- Perlu menjalankan `node tests/stage3.mjs` (termasuk `tests/msa-access-browser.mjs` & `tests/emulator/msa-office-ui.mjs`) sebelum integrasi akhir bila diperlukan bukti regresi emulator lengkap.

## Serah terima
- Task author and turn status: selesai di-commit pada branch `development` atas permintaan pengguna.
- Baseline commit: `64bbbad`; task scope/paths: seluruh berkas UI/CSS/HTML/JS audit, `backend/msa-office-attendance.mjs`, `Start MSA Test.cmd`, `local-test-build.mjs`, `tests/emulator/msa-test-build.mjs`, `PRODUCT.md`, `.impeccable/config.json`, `docs/status/2026-12-19-antigravity-audit-perbaikan-ui-ux.md`, `docs/status/2026-12-21-antigravity-mode-uji-absensi-shell.md`.
- Local changes of other tasks that are kept: `.claude/launch.json` dan berkas untracked di `screenshots/` tidak disentuh dan tidak di-stage.
- Remaining work, cross-area needs, or unresolved conflicts: tidak ada; push/merge menunggu persetujuan pengguna.
- The receiving agent reads the status, the diff and the latest file content again, as `AGENTS.md` requires, before it starts to write.

## For the reviewer
- Requested focus: izin `office:sites:manage` dan soft-delete audit trail pada `backend/msa-office-attendance.mjs`, isolasi Mode Uji di `local-test-build.mjs` / `tests/emulator/msa-test-build.mjs`, serta regresi visual `360px` pada `#msa-org`, dialog `ui-admin`, dan bottom navigation.
- Diff: `git show --stat HEAD` pada branch `development`.

## Answers to the review
- Belum ada review tertulis.
