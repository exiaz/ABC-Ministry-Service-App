# 2F-2 Create from template/event and templates

Agent: Claude Sonnet · Date: 28 November 2026 · Scope: `backend/msa-rundown.mjs`, `backend/msa-route.mjs`, `backend/msa-auth.mjs`, `tests/msa-rundown.test.mjs`. Not committed.

## Hasil
- `create` accepts `source` `blank`, `{type:'template',id}`, `{type:'event',eventId}` (+ `keepPeople`). Source reads happen before any write. `basedOn` records type, id and version.
- Event copy uses the source's latest published version (409 "Pelayanan sumber belum punya susunan acara terbit." if none), needs `rundown:read` on the source event (`access` reused), new item/group/supply IDs, approvals pending, evaluation cleared, `ready` false. `keepPeople:false` clears pics, support, mentors, preparedBy, broughtBy; an auto brief is recomposed. The whole header is copied, including `departureTime`.
- Templates: `templates` (list) and `saveTemplate` (create/change/archive) in `msaRundownTemplates`; `tpl-`+16 hex, version and revision +1 per change, never deleted, max 200 per organization (409), audit rows `template-create`/`template-save` with `templateId`. A draft copy drops an auto brief (it names mentors).

## Tes
- `msa-rundown` + `msa-authz` + `msa-access`: 60 pass, 0 fail. `npm.cmd run check`: pass. `npm.cmd test`: 456 tests, 452 pass, 4 fail (the known `tests/collab-hooks.test.mjs` failures of another session).
- Changed test: "create: blank only…" no longer expects 400 "Sumber belum tersedia." for template/event sources (old → new: invalid shapes give 400, unknown template 404).
- Not tested: event-PIC assignment listing templates (only roles in the fixture); HTTP routes (no emulator test).

## Kontrak yang berubah
- `create` message for a bad source is now "Sumber tidak valid." (400).
- New: `GET /api/stage9a/organizations/{org}/rundown-templates?eventId=` (`rundown:edit` on the event; no `eventId` → 400); `POST …/rundown-templates` and `…/rundown-templates/{id}` (`rundown:publish` at organization scope). Create body: `requestId`, `name`, `programId?`, `fromEventId` or `items`, `prepUntilIndex?`. Change body: `requestId`, `expectedRevision`, `name?`, `status?`, `items?`, `prepUntilIndex?`. Responses: `{templates:[…]}` / `{saved:true,template}`.
- `api.rundown` methods `templates`, `saveTemplate` added.

## Kebutuhan integrasi
UI (2F-3): the create screen lists templates by `eventId`; "Simpan sebagai template" posts `fromEventId`; the copy picker needs a list of events with a published version (not provided; the UI must use the event list and handle 409). The list returns active templates only, so there is no UI to restore an archived one yet.

## Serah terima
Orchestrator: review diff, commit. No `PROJECT_STATUS.md` change made.
