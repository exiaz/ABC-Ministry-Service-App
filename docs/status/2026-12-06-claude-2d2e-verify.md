# 2D/2E verify: Chrome e2e for the volunteer and invitations pages

Date: 6 December 2026 · Orchestrator: Claude Opus · Workers: Antigravity (`msa-volunteers-ui.mjs`), Codex (`msa-invitations-ui.mjs`) · Branch: `development`.

## Changes
- `tests/emulator/msa-volunteers-ui.mjs` (new, Antigravity): manager opens "Relawan" from the nav; count, card, "Boleh dihubungi: Ya"; contact absent from the DOM on list and detail until "Tampilkan kontak"; Nonaktif filter → filtered-empty; detail hash + assignment history; profile edit persisted (interests, revision); viewer has no nav link and sees no volunteer data; no overflow at 360/768/1365 px; no pageerror.
- `tests/emulator/msa-invitations-ui.mjs` (new, Codex): staff follows "Kelola undangan" from the event detail; no-consent candidate disabled; two previews then two creates; "Buka WhatsApp" calls `window.open` with a `wa.me` URL while URL and phone stay out of the DOM; mark-sent and RSVP "Bersedia" with summary count; Firestore check (marked-sent, accepted, no stored URL); viewer gets 403 and no link; no overflow; no pageerror.
- `tests/stage3.mjs`: `--volunteers` and `--invitations` now also run their Chrome file (label "Chrome …").
- Page bugs found by the e2e and fixed by the orchestrator:
  - `admin-server.mjs`: `/msa-invitations.html` added to the pages that accept a query string (it returned 404 for `?org=&event=`).
  - `msa-session.js`: `/msa-invitations.html` added to `subPages` under `/msa-events.html` (no own nav module, so the client refused it).
- Test fix by the orchestrator: `msa-volunteers-ui.mjs` set `displayName` on the account; the backend reads `fullName`.

## Kontrak yang berubah
- Static page allowlist with query string: `+ /msa-invitations.html`. Client sub-page map: `+ /msa-invitations.html → /msa-events.html`.

## Validation
- `node tests/stage3.mjs --volunteers`: PASS (API + Chrome). `node tests/stage3.mjs --invitations`: PASS (API + Chrome).
- `node tests/stage3.mjs --rundown`: PASS. `node tests/msa-volunteers-browser.mjs`: OK. `node tests/msa-invitations-browser.mjs`: OK.
- `npm.cmd run check`: 309 files pass. `npm.cmd test`: 439/439 pass.
- Not run: `tests/msa-portal-browser.mjs` (interactive pilot that waits for manual password setup); physical device, Safari, screen reader.

## Open issues
- Same as 2D/2E UI: edit forms shown to every reader (server enforces), no event name on the invitations page, M4 mockup variant never chosen.

## Serah terima
- 2D/2E UI is verified end to end. Next package: user's choice from the grand-plan queue.
