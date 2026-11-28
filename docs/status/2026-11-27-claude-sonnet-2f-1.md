# 2F-1 Rundown backend core — done, ready for diff review

Agent: Claude Sonnet · Date: 27 November 2026 · Branch: `development` · Nothing staged or committed.

## Done (uncommitted, in the working tree)
- `backend/msa-rundown.mjs` (new): `createMsaRundown` (get, create blank, save, publish, versions, version, restore, field), pure `computeRundown`, `composeBrief`, `sanitizeDraft`, `fieldView`.
- `backend/msa-route.mjs`: `rundownRoute` (wired from `partnersRoute`; body limit 256 KB for rundown, `json(req,limit)`).
- `backend/msa-auth.mjs`: `api.rundown` lazy wiring with the `test-` root and both AUTHZ flags.
- `backend/msa-authz.mjs`: `rundown:read|edit|publish` moved `planned` → `active` (scopes organization, program, event); grants: org-manager and supervisor read/edit/publish, staff read/edit, `event-pic` gained `rundown:read`. `msa-access.mjs` unchanged (labels already existed).
- Tests: new `tests/msa-rundown.test.mjs` (13 tests, spec §8 items 1–7, 10, 11 plus validation, limits, replay); new rundown grant test in `tests/msa-authz.test.mjs`.

## Test changes (old → new)
- `tests/msa-authz.test.mjs:50-58`: planned permission `rundown:edit` → `finance:*`.
- `tests/msa-access.test.mjs:102`, `:124`: planned reason for `rundown:read` → `finance:*`.

## Verification so far
- `node --test` on msa-rundown, msa-authz, msa-access, msa-stories: 58/58 pass (before the last authz test was added).
- NOT yet confirmed: the new authz grant test, `npm.cmd run check`, `npm.cmd test`. A background run (task bbtiozb3f) was started and may have finished; its output file: `C:\Users\HYPEAM~1\AppData\Local\Temp\claude\348ea0ffe859730f\4fdeb6b2-e656-45ae-ba4e-cd389ad7c0af\tasks\bbtiozb3f.output`. Re-run if unsure.
- Emulator/browser tests not run (package 2F-5).

## Kontrak yang berubah
- Routes under `/api/stage9a/organizations/{org}/events/{eventId}/rundown`: `GET` (draft + `times`), `POST` (full replace: `requestId`, `expectedRevision`, `header`, `items[]` ordered, optional `id` of existing items only, `prepUntilItemId` or `prepUntilIndex`, `groups`, `supplies`, `evaluation`), `POST /create` (`source:{type:'blank'}` only), `POST /publish`, `GET /versions`, `GET /versions/{n}`, `POST /restore`, `GET /field`.
- Permissions: see above. 409 stale revision: message carries the current revision; `error.currentRevision` is set but `server.mjs` only sends the message.
- Collections: `msaRundowns`, `msaRundownVersions` (create only), `msaRundownAudit`, `msaRundownReceipts`.

## Kebutuhan integrasi
- 2F-2: add `template` and `event` sources to `create` (currently 400 "Sumber belum tersedia."), templates routes; reuse `sanitizeDraft`.
- Field has no "team labels" yet (header has event name, date, theme, verse, start, total, end, departure, PIC label, documentation, timekeeper).
- Item ids for new items are returned only after save (client reloads the draft to learn them).

## Serah terima
Final results: `npm.cmd run check` passed (288 files). `npm.cmd test`: 450 tests, 446 pass, 4 fail. The 4 failures are in `tests/collab-hooks.test.mjs` (native session identity / Antigravity delegation); that file passes 24/24 when run alone, so they look order- or load-dependent and unrelated to 2F-1 (it is another session's uncommitted file). All rundown, authz, access and stories tests pass. Next: orchestrator diff review.
