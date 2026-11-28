# 2F-5b: rundown Chrome UI test, brief for Codex Sol

You are a delegated write worker without a shell. Write files only; the orchestrator runs the tests and commits. Read `AGENTS.md`. Fictional data only.

Already done (do not change): `tests/emulator/msa-rundown.test.mjs` (HTTP, passes on the emulator) and the `--rundown` flag in `tests/stage3.mjs`, which already runs `tests/emulator/msa-rundown-ui.mjs`.

The run stops after 900 seconds. Read ONLY `tests/emulator/msa-stories-ui.mjs` (copy its launcher, fixture, login, `capture` and wait helpers), the first 70 lines of `tests/emulator/msa-rundown.test.mjs` (fixture accounts, grants, event seeding, save body), and search (do not read in full) `msa-rundown.js`, `msa-rundown-field.js` and `rundownCard` in `msa-events.js` for ids and `data-*` hooks. Write the UI test within about 8 minutes, then the status file.

Write ONLY:
1. New `tests/emulator/msa-rundown-ui.mjs`, one `test(...)`:
   - Seed through HTTP like the HTTP test: an org-manager account, one event in `coreOrgA` with `startTime:'11:00'`, a rundown created with `{type:'blank'}`, a save with three items (`Welcoming` 15, `Firman Tuhan` 20, `Penutup` 5), and a publish (`reason` 5–300 chars, `confirmed:true`).
   - Browser as that manager: open the event detail in `/msa-events.html`, wait for `#event-rundown` to show "Buka Field versi 1", follow the Master link, check the three agendas are visible in `#rundown-root`.
   - Then save a draft change through HTTP (rename `Penutup` to `Penutup Draf`) and open `/msa-rundown-field.html?org=…&event=…`: `Penutup` is visible and `Penutup Draf` is not.
   - Share: every `[data-share]` button is disabled before the confirmation checkbox is ticked; after ticking, `[data-share="download"]`, `[data-share="pdf"]` and `[data-share="copy"]` are enabled.
   - Viewports 360×800 and 1365×900: on both Master and Field, `document.documentElement.scrollWidth <= window.innerWidth`.
   - Screenshots via the same `capture` pattern as `msa-stories-ui.mjs`.
2. New `docs/status/2026-11-28-codex-sol-2f-5.md` from `docs/status/_TEMPLATE.md`, in Indonesian, sections "Kontrak yang berubah", "Kebutuhan integrasi", "Serah terima". Say that the HTTP test and the `--rundown` flag came from the first run (the orchestrator fixed the save bodies to send `groups`/`supplies`/`evaluation`, because save is a full replace), and that you could not run the UI test.

Do not change app, backend or other test files. Do not weaken assertions or add long timeouts. Final report ≤200 words.
