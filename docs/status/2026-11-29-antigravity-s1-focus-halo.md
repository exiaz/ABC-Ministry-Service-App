# Stage 1 — Focus halo audit dan pembaruan baris BRIEF

Agent: Antigravity (Neon orchestrator; Hydrogen-medium/low workers) · Branch: development · Base: development @ fbda309 · Date: 2026-11-29
Status: IMPLEMENTED · Production: NO-GO

## Summary
Dilakukan audit `getComputedStyle` fokus keyboard pada halaman portal aktif (`msa-portal`, `msa-dashboard`, `msa-rundown`, `msa-rundown-field`, `msa-access`, `msa-events`) dan `mentor-account` pada lebar `360×800` dan `1365×900`. Aturan `:focus-visible` di `msa-shell.css`, `ui/msa-rundown.css`, dan `ui/msa-admin.css` diperbarui agar `box-shadow` halo putih 2 px (`var(--surface-100)`) tidak kalah oleh aturan `box-shadow:none` atau `box-shadow` bawaan komponen, serta dua baris usang di `docs/ui-overhaul/BRIEF.md` (baris 140 dan 142) diperbarui sesuai fakta terukur.

## Changes
- `msa-shell.css`: menambah halo putih 2 px pada `#msa-skip:focus-visible` (sambil mempertahankan `--shadow-float`), `body[data-msa-portal] :focus-visible`, `body[data-msa-portal] :is(.ui-card,.ui-stat,.msa-event-card):focus-visible`, `body[data-msa-portal] :is(button,a.btn):not(.ui-btn,.ui-tab,.ui-chip,.calendar-week__day):focus-visible`, dan `#msa-org .msa-org-row[aria-checked="true"]:focus-visible` (mempertahankan garis inset 1 px + halo putih).
- `ui/msa-rundown.css`: menyelaraskan `.rdn-scroll:focus-visible` dari `var(--accent-3-text)` ke `var(--focus-ring)` dan menambah halo `box-shadow:0 0 0 2px var(--surface-100)`.
- `ui/msa-admin.css`: menambah `:focus-visible` halo putih 2 px untuk tombol non-`.ui-btn` di `body.ui-admin` (`0,6,2`) dan tombol pilihan aktif di `body.msa-access` (`0,8,2`, mempertahankan garis inset 1 px + halo putih).
- `docs/ui-overhaul/BRIEF.md`: memperbarui baris 140 (hasil pengukuran Chrome 360×800 dan 1365×900 serta catatan terbuka `mentor-account.html` / `ui/msa-auth.css`) dan baris 142 (`--type-hero` dan `--type-subtitle` sudah ada di `ui/msa-tokens.css:25-26`; perbedaan `--type-body` tetap terbuka).

### Tabel pemindaian fokus & `box-shadow`
| Berkas & baris | Selector | Spesifisitas | Sebelum | Sesudah |
|---|---|---|---|---|
| `msa-shell.css:84` | `#msa-skip:focus-visible` | `(1,1,0)` | `box-shadow: 0 8px 24px rgba(35,31,32,.18)` (tanpa halo) | `box-shadow: 0 0 0 2px var(--surface-100), 0 8px 24px rgba(35,31,32,.18)` |
| `msa-shell.css:179` | `body[data-msa-portal] :focus-visible` | `(0,2,1)` | `outline: 3px solid var(--focus-ring)` (kalah dari `.ui-auth :is(.ui-btn,input,select){box-shadow:none}` `(0,2,0)`) | `outline: 3px solid var(--focus-ring); box-shadow: 0 0 0 2px var(--surface-100)` |
| `msa-shell.css:182` | `body[data-msa-portal] :is(.ui-card,.ui-stat,.msa-event-card):focus-visible` | `(0,3,1)` | Terkalahkan oleh `box-shadow:none` `(0,2,1)` | `box-shadow: 0 0 0 2px var(--surface-100)` |
| `msa-shell.css:183` | `body[data-msa-portal] :is(button,a.btn):not(.ui-btn,.ui-tab,.ui-chip,.calendar-week__day):focus-visible` | `(0,4,2)` | Terkalahkan oleh `box-shadow:none` di baris 11 `(0,3,2)` | `box-shadow: 0 0 0 2px var(--surface-100)` |
| `msa-shell.css:229` | `#msa-org .msa-org-row[aria-checked="true"]:focus-visible` | `(1,3,0)` | Hanya `inset 0 0 0 1px var(--ink)` `(1,2,0)` | `box-shadow: inset 0 0 0 1px var(--ink), 0 0 0 2px var(--surface-100)` |
| `ui/msa-rundown.css:41` | `body.msa-rundown .rdn-scroll:focus-visible` | `(0,3,0)` | `outline: 3px solid var(--accent-3-text); outline-offset: 2px` | `outline: 3px solid var(--focus-ring); outline-offset: 2px; box-shadow: 0 0 0 2px var(--surface-100)` |
| `ui/msa-admin.css:40` | `body.ui-admin.ui-admin.ui-admin :is(button,a.btn):not(.ui-btn,.ui-tab,.ui-chip):focus-visible` | `(0,6,2)` | Terkalahkan oleh `box-shadow:none` di baris 39 `(0,5,2)` | `box-shadow: 0 0 0 2px var(--surface-100)` |
| `ui/msa-admin.css:323` | `body.msa-access.msa-access.ui-admin.ui-admin.ui-admin button:is(.acc-account.is-selected,.acc-org[aria-checked="true"]):focus-visible` | `(0,8,2)` | Hanya `inset 0 0 0 1px var(--ink)` `(0,3,1)` | `box-shadow: inset 0 0 0 1px var(--ink), 0 0 0 2px var(--surface-100)` |

Pemeriksaan kontrol di atas permukaan gelap/merah: pada halaman operasional aktif, `.dash-focus` (`msa-dashboard.js:58`) dan `.msa-org-card` (`msa-portal.js:32`) tidak memiliki kontrol yang dapat menerima fokus; `.ui-panel--dark` dan `.ui-panel--focus` hanya ada di `ui-gallery.html`.

## Kontrak yang berubah (mandatory, for other agents)
none

## Kebutuhan integrasi (for the integrator)
- `sw.js` cache version: bump (aset CSS ter-cache `msa-shell.css`, `ui/msa-rundown.css`, `ui/msa-admin.css` berubah)
- New modules in `server.mjs`: no
- Proposed `PROJECT_STATUS.md` index line: `- **UI Stage 1 (focus halo & BRIEF):** halo fokus putih 2 px dipertahankan pada `:focus-visible` seluruh halaman portal aktif (`360×800`, `1365×900`) dan baris usang `BRIEF.md:140,142` diperbarui; `mentor-account.html` / `ui/msa-auth.css` dicatat terbuka ([laporan](docs/status/2026-11-29-antigravity-s1-focus-halo.md)).`

## Actual verification
- `npm.cmd run check`: PASS (286 berkas JS/MJS)
- `npm.cmd test`: PASS 410/410 (0 gagal)
- `node --test tests/ui-tokens.test.mjs`: PASS 5/5
- `git diff --check`: PASS (0 error)
- `node tests/msa-portal-focus-browser.mjs`: PASS 2/2
- `node tests/stage3.mjs --rundown`: PASS (unit 410/410, 2F HTTP 1/1, 2F Chrome 1/1)
- Probe Playwright inline (`node --input-type=module`, tanpa berkas sementara di repo, `reducedMotion: 'reduce'`, tangkapan layar di `.emulator-data/s1-focus-halo/`) pada `360×800` dan `1365×900`:
  - `msa-portal-authed`: `360×800` overflow:false, checked:7, missing:0; `1365×900` overflow:false, checked:6, missing:0
  - `msa-portal-welcome`: `360×800` overflow:false, checked:4, missing:0; `1365×900` overflow:false, checked:4, missing:0
  - `msa-dashboard`: `360×800` overflow:false, checked:8, missing:0; `1365×900` overflow:false, checked:7, missing:0
  - `msa-rundown`: `360×800` overflow:false, checked:6, missing:0; `1365×900` overflow:false, checked:5, missing:0
  - `msa-rundown-field`: `360×800` overflow:false, checked:7, missing:0; `1365×900` overflow:false, checked:6, missing:0
  - `msa-access`: `360×800` overflow:false, checked:9, missing:0; `1365×900` overflow:false, checked:9, missing:0
  - `msa-events`: `360×800` overflow:false, checked:7, missing:0; `1365×900` overflow:false, checked:6, missing:0
  - `mentor-account` (hanya lapor, di luar lingkup S1): `360×800` & `1365×900` overflow:false, checked:4, missing:4 (`INPUT#account-username.ui-input`, `INPUT#account-password.ui-input`, `BUTTON#account-show-password.ui-btn.ui-btn--text`, `BUTTON.ui-btn.ui-btn--primary.ui-btn--lg.ui-btn--block.primary` kehilangan halo karena `ui/msa-auth.css:191` `box-shadow:none` dan `body.mentor-account` tanpa `.ui-root`)
- Not tested: perangkat fisik, Safari/iOS, screen reader, Firebase produksi, cache PWA.

## Risks and open questions
- **Jalur Mentor (`mentor-account.html` / `ui/msa-auth.css`):** 4 kontrol pada layar masuk Mentor kehilangan halo putih karena `ui/msa-auth.css:191` (`.ui-auth :is(.ui-btn,input,select){box-shadow:none}`) dan `body.mentor-account` tidak memiliki class `.ui-root`. Tidak diubah di S1 sesuai aturan lingkup; perlu keputusan penugasan terpisah.
- **`--type-body` vs D0:** perbedaan `400 16/24` vs D0 Isi `600 16/20` masih terbuka menunggu keputusan pengguna.

## Serah terima
- Task author and turn status: Antigravity (Stage 1 selesai; berhenti dan menunggu konfirmasi "go" dari pengguna untuk Stage 2).
- Baseline commit: `fbda309`; task scope/paths: `msa-shell.css`, `ui/msa-rundown.css`, `ui/msa-admin.css`, `docs/ui-overhaul/BRIEF.md`, `docs/status/2026-11-29-antigravity-s1-focus-halo.md`.
- Local changes of other tasks that are kept: none.
- Remaining work, cross-area needs, or unresolved conflicts: Stage 2–4 dari brief Opus menunggu "go" pengguna; `sw.js` cache bump oleh integrator; perbaikan halo `mentor-account.html`/`ui/msa-auth.css` terbuka untuk penugasan terpisah.
- The receiving agent reads the status, the diff and the latest file content again, as `AGENTS.md` requires, before it starts to write.

## Commit proposal
Summary: Preserve 2px white focus halo across active portal stylesheets and update stale BRIEF rows
Description:
- Add :focus-visible box-shadow halo rules in msa-shell.css, ui/msa-rundown.css, and ui/msa-admin.css so box-shadow:none and inset selection borders no longer strip the white focus halo.
- Align .rdn-scroll:focus-visible outline color to var(--focus-ring).
- Update docs/ui-overhaul/BRIEF.md lines 140 and 142 with verified Chrome 360/1365 focus audit results and existing --type-hero/--type-subtitle tokens.
- Add Stage 1 status report docs/status/2026-11-29-antigravity-s1-focus-halo.md (mentor-account.html halo gap reported as open).
