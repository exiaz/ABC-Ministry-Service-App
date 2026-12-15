# Beranda: remove the "Modul aktif" link list from the organization card

Agent: Claude (Opus) · Branch: development · Base: 94cbd98 · Date: 2026-12-15
Status: IMPLEMENTED (user decision 2026-12-15) · Production: NO-GO

## Summary
- R9 recorded an open product decision: the Beranda organization card listed "Modul aktif di organisasi ini" as links, which repeats the Kelola menu. The user chose to remove it.
- The card keeps the name, the status, "n modul aktif" and "Penugasan aktif". Module navigation stays in the shell menu (`#msa-navigation`, Kelola).
- Access is unchanged. The list was navigation only; the server still decides every module request.

## Changes
- `msa-portal.js` `renderOrg()`: the `#portal-mod-title` section is removed.
- `msa-shell.css`: the 2 rules for `.portal-org-list--links` are removed. Nothing else used them (checked by grep).
- `tests/msa-access-browser.mjs`, old → new:
  - old: `assert.match(card,/Modul aktif di organisasi ini/)`
  - new: `assert.match(card,/\d+ modul aktif/)` and `assert.doesNotMatch(card,/Modul aktif di organisasi ini/)`

## Kontrak yang berubah
- Removed: id `portal-mod-title` and the link list inside `#portal-org`. The only test reference was in `tests/msa-access-browser.mjs` (updated). `tests/msa-portal-browser.mjs` clicks only `#msa-navigation` links.

## Actual verification
- `npm.cmd run check`: pass.
- `npm.cmd test`: 449/449 pass.
- `tests/msa-access-browser.mjs`: 1/1 pass.
- `tests/msa-portal-browser.mjs` (all routes via clicks, 4 widths): 1/1 pass, 676 s.
