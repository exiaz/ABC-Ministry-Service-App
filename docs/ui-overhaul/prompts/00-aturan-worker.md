# MSA UI/UX worker shared rules (read before the stage brief)

You are a worker for the ABC Attendance / MSA application: HTML, CSS and vanilla ES modules, Node.js server. No framework, bundler, CDN, build step, or new npm dependency. The orchestrator (Claude Opus/Fable) plans, reviews and integrates; you do one stage.

## Mandatory
1. Work ONLY in the worktree that the orchestrator gives you. Do not touch the main workspace or other worktrees.
2. Do not delegate again. Do not commit, merge, rebase, reset, push, or deploy. Do not create or switch branches. Exception: a commit-only worker (Haiku/Terra, Low/Light) whose brief explicitly gives a path list and a proposed message can `git add` those paths and make one new commit on the active branch. Push, amend and the other operations above stay prohibited (see `AGENTS.md`).
3. Read `AGENTS.md` and `docs/ui-overhaul/BRIEF.md` (section 2 scope limits, 3 Pil system, 7 verification) before you edit.
4. Touch only the files in "Lingkup boleh" (allowed scope). A change outside it causes rejection of the full result.
5. Keep `id`, `name`, `data-*`, ARIA attributes read by JS/tests, hash routes, page URLs, and request/response contracts. If you must move a hook, record old → new.
6. Change text that test assertions check only together with its test, and record old → new. Do not weaken tests (timeouts, assertions) without the root cause.
7. All display text is Indonesian, sentence case. Fictional test data, `test-*` namespace, isolated ports. Do not stop processes that belong to another party.
8. Do not show numbers, charts, navigation targets, or permissions that the API does not support. Check the data that is actually available before you copy a mockup. If the mockup asks for data that does not exist, skip it and record it.
9. If you need a change outside the scope (backend, auth, server, handler), do not do it; write it in "Kebutuhan integrasi" (integration needs).
10. Do not invent test results or test counts. Write "belum dijalankan" (not run) if you did not run them.

## Display quality (BRIEF summary)
White canvas, no cream. Radius 999 for controls, 32 for tiles, 40 for large cards. One red focus card and one primary action per screen. Colors only from the `ui/msa-tokens.css` tokens; components from `ui/msa-components.css` (see `ui-gallery.html`) before you write new CSS. Mobile-first 360 → 390 → 768 → 1365 with no horizontal overflow. Touch targets ≥48 px, inputs ≥16 px, AA contrast, blue focus ring with a white gap, status with icon + text, empty/loading/error/disabled states written clearly, `prefers-reduced-motion` respected.

## Output
End with a report in Indonesian as your last message (max. 300 words; the orchestrator saves it to `docs/status/`). It contains: the changed files; the changed contracts (hook/text old → new); the integration needs; the tests that you actually ran and their results; what is not tested; an answer per work item (done / rejected + reason / deferred).

## Antigravity only (headless)
No shell commands, and do not read files outside the worktree. Do not try to run tests; the orchestrator runs them.
