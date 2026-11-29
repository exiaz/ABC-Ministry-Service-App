# Stage 2 — Shared state markup untuk Akun, Perangkat, dan Dasbor

Agent: Antigravity (Neon orchestrator; Hydrogen-medium/low workers) · Branch: development · Base: development @ fbda309 · Date: 2026-11-29
Status: IMPLEMENTED · Production: NO-GO

## Summary
Keadaan non-ready (memeriksa sesi, galat, ditolak, memuat, kosong) pada `msa-accounts.js`, `msa-devices.js`, dan `msa-dashboard.js` diperbarui agar memakai pola bersama `.ui-state` (ikon + teks, `.ui-state--error` untuk `role="alert"`, `.ui-spinner` untuk memuat dasbor, dan tautan `ui-btn ui-btn--secondary` menggantikan `a.btn`), disertai penyesuaian CSS terlingkup di `ui/msa-admin.css`. Seluruh teks, `id`, `data-*`, `role`, dan alur data dipertahankan, serta inventaris keadaan seluruh berkas `msa-*.js` aktif dicatat di bawah.

## Changes
- `msa-accounts.js`: mengimpor `uiEsc` dan `uiIcon` dari `./msa-session.js`; menambah helper lokal `stateHtml`; merender cabang non-active (`signed-out` / `invalid|error|expired|logout-error`) dan cabang ditolak (`role !== 'superadmin'`) dengan `.ui-state` + ikon; mengganti `<a class="btn" href="/">` di cabang non-active menjadi `class="ui-btn ui-btn--secondary"`.
- `msa-devices.js`: mengimpor `uiEsc` dan `uiIcon` dari `./msa-session.js`; menambah helper lokal `stateHtml`; merender cabang non-active dengan `.ui-state` + ikon dan mengganti `<a class="btn" href="/">` menjadi `class="ui-btn ui-btn--secondary"`.
- `msa-dashboard.js`: menambah class `ui-state` dan `.ui-spinner` pada `loading()`, serta class `ui-state` / `ui-state--error`, ikon `uiIcon('circle-alert'|'info')`, dan `p.ui-state__text` pada `message()`, sambil mempertahankan `dash-skel`, `dash-state`, `#dash-retry`, `aria-busy`, `role`, dan seluruh teks.
- `ui/msa-admin.css`: menambah margin `.ui-state` pada `:is(body.msa-devices,body.msa-accounts)` dan menyelaraskan `.dash-skel` / `.dash-state` / `.dash-state[role=alert]` agar memakai tata letak dan batas 2 px dari `.ui-state` / `.ui-state--error` tanpa garis ganda.

### Inventaris keadaan non-ready seluruh `msa-*.js` aktif
| Berkas | Keadaan | Elemen & `role` | Coba lagi? | Memakai `.ui-state`? | `file:line` |
|---|---|---|---|---|---|
| `msa-access.js` | Denied | `<div class="ui-state acc-denied" role="alert">` | Tidak | Ya | `msa-access.js:14` |
| `msa-access.js` | Error / Status | `<div class="ui-state ui-state--error" role="alert\|status">` | Opsional | Ya | `msa-access.js:18` |
| `msa-access.js` | Empty (Result) | `<div class="ui-state">` | Tidak | Ya | `msa-access.js:43` |
| `msa-access.js` | Loading / Empty (Orgs/Accounts/Effective) | `[aria-busy="true"]`, `<p class="msa-empty" role="status">` | Tidak | Tidak | `msa-access.js:55,72,92` |
| `msa-accounts.js` | Memeriksa sesi / Error / Expired / Denied | `<div class="ui-state[ ui-state--error]" role="status\|alert">` | Opsional (`data-admin="verify"`) | Ya (diperbarui S2) | `msa-accounts.js:8-15` |
| `msa-assignments.js` | Error / Status / Denied | `<div class="ui-state[ ui-state--error]" role="alert\|status">` | Opsional | Ya | `msa-assignments.js:34,423` |
| `msa-assignments.js` | Loading | `[aria-busy="true"]`, `<span class="ui-skeleton" role="status">` | Tidak | Tidak (skeleton) | `msa-assignments.js:42` |
| `msa-assignments.js` | Empty | `<p class="asg-empty">` | Tidak | Tidak | `msa-assignments.js:72,161,247` |
| `msa-core.js` | Loading / Empty | `[aria-busy="true"]`, teks di `#core-program-list` / `#core-empty` (di luar lingkup S2) | Tidak | Tidak | `msa-core.js:8,16,22` |
| `msa-dashboard.js` | Loading | `<div class="dash-skel ui-state" role="status">` + `.ui-spinner` | Tidak | Ya (diperbarui S2) | `msa-dashboard.js:26` |
| `msa-dashboard.js` | Error / Denied / Empty | `<div class="dash-state ui-state[ ui-state--error]" role="alert\|status">` | Opsional (`#dash-retry`) | Ya (diperbarui S2) | `msa-dashboard.js:27-28` |
| `msa-devices.js` | Memeriksa sesi / Error / Expired | `<div class="ui-state[ ui-state--error]" role="status\|alert">` | Opsional (`data-admin="verify"`) | Ya (diperbarui S2) | `msa-devices.js:11-17` |
| `msa-events.js` | Loading / Empty | `[aria-busy]`, `<div class="ui-state">` | Tidak | Ya | `msa-events.js:71,78,274` |
| `msa-partner-kinds.js` | Denied / Error / Empty | `<div class="ui-state[ ui-state--error\|ptn-denied]" role="alert\|status">` | Opsional | Ya | `msa-partner-kinds.js:23,27,73,78,80` |
| `msa-partners.js` | Denied / Error / Empty | `<div class="ui-state[ ui-state--error\|ptn-denied]" role="alert\|status">` | Opsional | Ya | `msa-partners.js:35,40,148,170` |
| `msa-partners.js` | Loading | `[aria-busy="true"]`, `.ui-skeleton` + `.ui-sr-only[role="status"]` | Tidak | Tidak (skeleton) | `msa-partners.js:37,137,167` |
| `msa-portal.js` | Empty (org/schedule) | `<div class="ui-state portal-empty">` / `<p class="msa-empty">` | Tidak | Ya / Tidak | `msa-portal.js:29,58,60` |
| `msa-rundown.js` | Loading / Denied / Error | `[aria-busy="true"]`, `<div class="ui-state[ ui-state--error\|ptn-denied]" role="alert\|status">` | Opsional | Ya | `msa-rundown.js:37,68,168` |
| `msa-rundown-field.js` | Loading / Denied / Error | `[aria-busy="true"]`, `<div class="ui-state[ ui-state--error\|ptn-denied]" role="alert\|status">` | Opsional | Ya | `msa-rundown-field.js:16,21,171` |
| `msa-stories.js` | Loading / Denied / Error | `[aria-busy="true"]`, `<div class="ui-state[ ui-state--error\|ptn-denied]" role="alert\|status">` | Opsional | Ya | `msa-stories.js:27,31,104,110,112` |
| `msa-users.js` | Loading / Error | `[aria-busy="true"]`, teks di `#msa-list` / `#feedback` (di luar lingkup S2) | Tidak | Tidak | `msa-users.js:36` |

## Kontrak yang berubah (mandatory, for other agents)
none (penambahan class `.ui-state` / `.ui-state--error`, ikon, `.ui-spinner`, dan penggantian `a.btn` → `a.ui-btn.ui-btn--secondary` pada cabang non-active; seluruh teks, `id`, `data-*`, `role`, dan rute tetap).

## Kebutuhan integrasi (for the integrator)
- `sw.js` cache version: bump (`msa-accounts.js`, `msa-devices.js`, `msa-dashboard.js`, `ui/msa-admin.css` berubah)
- New modules in `server.mjs`: no
- Proposed `PROJECT_STATUS.md` index line: `- **UI Stage 2 (state markup):** keadaan non-ready pada msa-accounts, msa-devices, dan msa-dashboard memakai .ui-state + ikon/spinner dengan teks dan hook tetap; inventaris seluruh msa-*.js dicatat ([laporan](docs/status/2026-11-29-antigravity-s2-state-markup.md)).`

## Actual verification
- `git diff --check`: PASS (0 error)
- `npm.cmd run check`: PASS (286 berkas JS/MJS)
- `npm.cmd test`: PASS 410/410 (0 gagal)
- `node --test tests/emulator/msa-worst-data-ui.mjs`: PASS 1/1
- `node tests/msa-portal-browser.mjs`: PASS 1/1 (666,58 dtk; mencakup `/msa-accounts.html`, `/msa-devices.html`, `/msa-dashboard.html` 403/500)
- Probe Playwright inline (`node --input-type=module`, tanpa berkas sementara di repo, tangkapan layar di `.emulator-data/s2-state-markup/`) pada `360×800` dan `1365×900` (12 run):
  - `msa-accounts.html`: state tunggu (`Memeriksa sesi MSA…`), sesi berakhir (`401` `/api/admin/session` → `.ui-state.ui-state--error[role="alert"]`, ikon + tautan `a.ui-btn.ui-btn--secondary` ≥48 px), dan ditolak (`role: 'pic'` → `.ui-state[role="status"]`) lulus tanpa overflow dan tanpa `pageerror`.
  - `msa-devices.html`: sesi berakhir (`401` `/api/admin/session` → `.ui-state.ui-state--error[role="alert"]`, ikon + tautan ≥48 px) lulus tanpa overflow.
  - `msa-dashboard.html`: memuat (`.dash-skel.ui-state` + `.ui-spinner` + `aria-busy="true"`), kosong (`Belum ada absensi pada periode ini`), ditolak `403` (`.dash-state.ui-state.ui-state--error[role="alert"]`), dan galat `500` (`#dash-retry` ≥48 px) lulus tanpa overflow.
- Not tested: perangkat fisik, Safari/iOS, screen reader, Firebase produksi, cache PWA.

## Risks and open questions
- `msa-users.js` dan `msa-core.js` belum memakai `.ui-state` untuk pesan status/kosong di `#msa-list` / `#feedback`; sengaja di luar lingkup Stage 2 karena `tests/msa-portal-browser.mjs` menunggu teks dan `childElementCount` pada `#msa-list` (untuk tahap lanjutan terpisah).

## Serah terima
- Task author and turn status: Antigravity (Stage 2 selesai; berhenti dan menunggu konfirmasi "go" dari pengguna untuk Stage 3).
- Baseline commit: `fbda309`; task scope/paths: `msa-accounts.js`, `msa-devices.js`, `msa-dashboard.js`, `ui/msa-admin.css`, `docs/status/2026-11-29-antigravity-s2-state-markup.md`.
- Local changes of other tasks that are kept: perubahan Stage 1 (`msa-shell.css`, `ui/msa-rundown.css`, `ui/msa-admin.css`, `docs/ui-overhaul/BRIEF.md`, `docs/status/2026-11-29-antigravity-s1-focus-halo.md`).
- Remaining work, cross-area needs, or unresolved conflicts: Stage 3 dan Stage 4 menunggu "go" pengguna; `sw.js` cache bump oleh integrator.
- The receiving agent reads the status, the diff and the latest file content again, as `AGENTS.md` requires, before it starts to write.

## Commit proposal
Summary: Adopt shared .ui-state markup for non-ready states in accounts, devices, and dashboard
Description:
- Use local stateHtml helper with uiEsc/uiIcon in msa-accounts.js and msa-devices.js for non-active and denied states, replacing legacy a.btn with ui-btn ui-btn--secondary.
- Add .ui-state, .ui-state--error, icon, and .ui-spinner markup to msa-dashboard.js loading/message states while preserving dash-skel, dash-state, #dash-retry, roles, and texts.
- Align .dash-skel/.dash-state and :is(body.msa-devices,body.msa-accounts) .ui-state spacing in ui/msa-admin.css.
- Add Stage 2 status report and full msa-*.js state inventory in docs/status/2026-11-29-antigravity-s2-state-markup.md.
