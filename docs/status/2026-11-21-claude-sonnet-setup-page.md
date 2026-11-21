# Local account setup page: Pil stylesheets

Agent: Claude (Sonnet 5.5, worker) · Branch: development · Base: development @ b1d547b · Date: 2026-11-21
Status: IMPLEMENTED · Production: NO-GO

## Summary
`local-account-setup.html` loaded only `/msa-shell.css`, whose variables live in `ui/msa-tokens.css` and are scoped to `.ui-root`, so the page rendered with browser defaults. Markup-only fix; no CSS, JS or server change.

## Changes
- `local-account-setup.html`:
  - add `<link>` for `/ui/msa-tokens.css` and `/ui/msa-components.css` before `/msa-shell.css`;
  - `<body>` becomes `<body class="ui-root" data-msa-portal>`. `.ui-root` is needed because the tokens are scoped to `.ui-root`, not `:root` (the scan's two-link fix alone is not enough). `data-msa-portal` is the opt-in that `msa-shell.css` rules use; `admin-server.mjs:95` injects it only for portal pages, not for this page;
  - `<select>` gets `class="ui-select"`; submit `<button>` gets `class="ui-btn ui-btn--primary"` (same classes as `msa-events.html`).
- Unchanged: all `id`, form structure, option values, all Indonesian text. The label still wraps the select (as before); other MSA forms use a sibling `<label for>`, not changed to keep the structure.
- `.emulator-data/setup-page/`: `serve.mjs` (static harness), two screenshots.

## Kontrak yang berubah (mandatory, for other agents)
None. No `id`, `name`, `data-*` (except the added `data-msa-portal`), route or text changed.

## Kebutuhan integrasi (for the integrator)
- `sw.js`: file does not exist in the repo (old PWA removed), so nothing lists this page and no cache bump applies.
- New modules in `server.mjs`: no.
- CSP: the setup HTML response (`local-msa-setup.mjs:68`) sends `default-src 'self'`, which allows same-origin stylesheets. The stylesheet requests go to `admin-server.mjs` static map (line 36), whose CSP has `style-src 'self' 'unsafe-inline'`. No change needed.

## Actual verification
- `node --test tests/local-msa-setup.test.mjs`: 3/3 pass.
- `npm.cmd run check`: 280 files passed.
- `npm.cmd test`: 418/418 pass, 0 fail.
- Rendering: served by a static harness `.emulator-data/setup-page/serve.mjs` (same paths and same CSP as `local-msa-setup.mjs`), NOT by the real launcher. Built-in browser.
  - 360 px (`setup-360-focus.jpg`): `scrollWidth` 360 = `clientWidth` 360 (no horizontal overflow); button 60 px tall; select 48 px; back link 48 px; label visible; Nunito Sans font and Pil red button applied; after Tab the button has a `solid 2.4px` focus ring (`:focus-visible` true).
  - 1365 px (`setup-1365.jpg`): no horizontal overflow (1366/1366).
- Not tested: real launcher/Windows dialog flow, other browsers, screen reader, select focus ring by keyboard (only the button ring was checked).

## Risks and open questions
- At 1365 px `<main>` spans the full width (no `max-width`), so text lines are long and the select is very wide. Fixing this needs a CSS rule (out of scope, no CSS allowed). Option: `body[data-msa-portal] main` max-width rule in `msa-shell.css`, or inline wrapper class if the integrator approves.
- `data-msa-portal` also applies shell link rules (`main a` min-height 48 px), which is intended.
- The select label is `display:inline` above the select without spacing control; acceptable at 360 px (seen in screenshot).

## Serah terima
- Task author and turn status: worker turn finished; handed to the orchestrator for review and commit.
- Baseline commit: b1d547b; scope: `local-account-setup.html`, `.emulator-data/setup-page/`, this report.
- Local changes of other tasks kept: `.agents/hooks/collab-guard.mjs`, `.claude/settings.json`, `docs/status/2026-11-21-claude-haiku-scan-fase1-sisa.md` (untouched).
- Remaining work: optional desktop `max-width` CSS (see risks).

## For the reviewer
- Diff: `git diff b1d547b -- local-account-setup.html`; also read the untracked report and `.emulator-data/setup-page/`.

## Commit message
Summary: `fix(msa): style local account setup page with Pil tokens and components`

Description: `local-account-setup.html` loaded only msa-shell.css, so its variables (scoped to .ui-root in msa-tokens.css) were undefined and the page used browser defaults. Link msa-tokens.css and msa-components.css, opt the body into ui-root and data-msa-portal, and use ui-select and ui-btn ui-btn--primary on the existing controls. Markup only; ids, options and text are unchanged.
