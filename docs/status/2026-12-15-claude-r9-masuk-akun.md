# R9 — Masuk & akun: gap review and the "Tidak ada tugas" state

Agent: Claude (Opus) · Branch: development · Base: 49f897f (R8) · Date: 2026-12-15
Status: IMPLEMENTED (small; most screens already exist) · Production: NO-GO

## Gap review against `mockup ui_ux/redesign/01-umum.html`
| Mockup screen | Current app | R9 |
| --- | --- | --- |
| 1 Welcome ("Ministry Service App", Masuk + Daftar sebagai Volunteer) | `msa-portal.html` (`#portal-welcome`, done earlier) | — |
| 2 Login (labels above, show password, error above the button) | `#portal-login`, `#portal-show`, `#portal-feedback` | — |
| 3 Choose organization (role per organization) | Organization pill in the shell (`#msa-org`, shows the role) | — |
| 4 Account (roles as they are, device state) | Account menu in the shell; Mentor account page | — |
| 5 Device not active ("Masuk saja belum membuka akses absensi.") | `mentor-account.*` keeps this text and the activation step | — |
| 6 No tasks (clear empty state, one link to the schedule) | The R3 "Perlu tindakan" section was hidden when empty | **Added** |

## Change
- `msa-portal.js` `renderHome()`: when the home summary loads and has no task, show "Perlu tindakan" with the empty state "Tidak ada tugas · Belum ada yang menunggu tindakan Anda." plus a "Lihat jadwal" link to `/msa-events.html`.
  - The link shows only when the active organization has the events module.
  - When the summary call fails or is refused (403/503), nothing shows, as before, so the UI does not imply data the account cannot read.

## Not changed (needs a user decision)
- The Beranda organization card still lists "Modul aktif di organisasi ini" as links, which repeats the Kelola menu. `tests/msa-access-browser.mjs` asserts this text, so removing it is a product decision.

## Kontrak yang berubah
None.

## Actual verification
- `npm.cmd run check`: pass.
- Built-in browser, 360 px, mocked API with fictional data (no tasks, events module active): empty state and "Lihat jadwal" show; no center button (no actions); no overflow.
- `npm.cmd test`: 448/448 pass.
- `tests/msa-portal-browser.mjs` (emulator, 4 widths): 1/1 pass, 685 s.
- `tests/msa-access-browser.mjs` (organization pill, picker, revoked organization, access page): 1/1 pass.

## Serah terima
- Next: R10 (Sistem), size L.
