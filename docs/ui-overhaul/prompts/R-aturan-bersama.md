# Redesign overhaul — shared rules for all R* briefs

Plan: `docs/status/2026-12-15-claude-rencana-overhaul-redesign.md`. The user approved decisions K-R1 to K-R5 on 15 December 2026. Paste the block below at the start of each worker prompt.

```
Workspace: D:\Work\ABC Ministry Service App\abc-ministry-service-app, branch development. Read AGENTS.md and docs/ui-overhaul/BRIEF.md (sections 3 and 8).
Start: git rev-parse --show-toplevel; git branch --show-current; git status --short. Do not touch files that were dirty before you started.
Visual reference: mockup ui_ux/redesign/*.html. Serve it with: python -m http.server 5180 --bind 127.0.0.1, then open http://localhost:5180/mockup%20ui_ux/redesign/. The mockup is a reference only. Do not change files in "mockup ui_ux/".
Write ONLY the files in "Write scope". If the root cause is outside the scope, stop and record it in the report.
Keep page URLs, hash routes, the id, name, data-* and ARIA attributes that JS or tests read, and the API contracts. Change text that a test assertion uses only together with that test, and record old -> new. Do not weaken tests.
Display rules: use only the eight Pil type sizes (--type-* tokens). Pills (buttons, chips, tabs) show text on one line, never cut off. Buttons are 48 px or more; the primary action is 56 px. Screen edge 24 px, card padding 16 px, gap between cards 12 px. Status is always icon + text. No horizontal overflow at 360 px. WCAG AA contrast. Visible focus.
UI text is Indonesian. Do not translate place names (Castle, Gudang Anak Panah) and do not write them in code: location names come from data.
The UI must not show an action or data that the API does not allow. Hiding is not access control.
No framework, bundler, CDN or new dependency. Fictional data only, test-* namespace.
Finish: run npm.cmd run check, npm.cmd test, and the tests the brief names. Write docs/status/<date>-<agent>-r<n>-<task>.md (template docs/status/_TEMPLATE.md; sections "Kontrak yang berubah", "Kebutuhan integrasi", "Serah terima" are mandatory) with the actual test results and the screenshots you took. Do not commit or push.
Final report to the orchestrator: 300 words or less.
```
