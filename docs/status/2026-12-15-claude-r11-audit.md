# R11 — Final audit of the redesign overhaul

Agent: Claude (Opus) · Branch: development · Base: 27cfa71 (R10 note) · Date: 2026-12-15
Status: DONE (audit + 2 small fixes) · Production: NO-GO

## Scope
- Component gallery `ui-gallery.html` at 360 px. It covers all `ui-*` components on white, red and black surfaces. Automated in-page checks:
  - horizontal overflow
  - touch targets < 44 px (buttons, links, inputs, tabs)
  - pills that wrap to two lines
  - WCAG AA text contrast
- Scan of active UI files for broken characters (mojibake).
- Full emulator suite: all `tests/emulator/*.test.mjs` (API) and `tests/emulator/*-ui.mjs` (browser at several widths, including the worst-data overflow and ≥48 px row checks).

## Findings and fixes
1. **Text invisible on dark/red surfaces** (`ui/msa-components.css`).
   - `.ui-state`, `.ui-student-row` and `.ui-savebar` have their own light background but took the text color from the parent.
   - Inside a black or red container the text was white on white/yellow (contrast 1.0–1.2).
   - Fix: `color:var(--ink)` on those three rules. No page overrides their background with a dark color (checked by grep).
2. **Broken middle dot in the gallery** (`ui-gallery.html`). "Offline ? 3 menunggu" in 3 places became "Offline · 3 menunggu".

No finding:
- Overflow: 0.
- Touch targets below 44 px: 0.
- Wrapped pills: 0.
- After fix 1, contrast failures: 0.
- Excluded as false positives: the FAB label (font-size 0, icon only) and the donut value (white on the ink inner circle; the script cannot read the gradient).

## Not covered
- Logged-in pages were not scanned with the contrast script. They need a session. The emulator UI suites cover their overflow and row heights only.
- Not done: a manual screen-reader pass, and a real phone check.

## Kontrak yang berubah
None.

## Actual verification
- `npm.cmd run check`: pass (341 files).
- `npm.cmd test`: 448/448 pass.
- Gallery scan at 360 px after the fixes: overflow 0, targets < 44 px 0, wrapped pills 0, contrast failures 0.
- Full emulator suite (all `*.test.mjs` + `*-ui.mjs`, one emulator session): 237/241 pass in my first run.
  - The 4 failures came from missing runner environment, not from code. `provision-demo.test.mjs` needs `ABC_FIRESTORE_NAMESPACE`; the A2.4C export-seal test needs `ABC_STAGE3_TEST_PORTS`. `tests/stage3.mjs` sets both.
  - Rerun of those 2 files with both variables: 8/8 pass.
- I deleted the test artifacts (`screenshots/`, `mentor-session-profile/`, `mentor-*.png`) after the run.

## Overhaul summary (R0–R11)
- R0–R9: implemented and committed (see each `2026-12-15-claude-r*.md`).
- R10: deferred by the user. The roles editor is a separate backend package with a security review.
- Open follow-ups:
  - Codex review of R4 (Absensi Mentor flow) and R5 (inventory read API).
  - Read API for the "Kelompok tanpa Mentor" chip (R2/R8).
  - Product decision on the "Modul aktif" list on the Beranda (R9).
