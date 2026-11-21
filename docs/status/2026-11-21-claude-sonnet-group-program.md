# Kelompok-to-program link for Mentor assignment (option a)

Agent: Claude (Sonnet) · Branch: development · Base: development @ ee3e882 · Date: 2026-11-21
Status: IMPLEMENTED (uncommitted) · Production: NO-GO

## Summary
Admin (organisation-scope `assignments:manage`) can now map a Kelompok to one program from an effective date. A program supervisor then sees and changes the fixed Mentor and the per-session substitute only of groups mapped to their program. Unmapped groups stay organisation-scope only. Fail closed everywhere.

## Design as built
- **Storage** `msaGroupProgramLinks/{org}__{school}__{group}__r{revision}`: `{id, organizationId, schoolId, groupId, programId|null, effectiveFrom (Jakarta date), revision, createdAt, createdBy}`. Rows are only created, never updated or deleted. Active program on a date = row with the highest `effectiveFrom <= date` (ties: highest `revision`); `programId:null` ends the link. Revision = per-group counter and the optimistic-lock value (`expectedRevision` must equal the latest revision, 0 if none). Same-date re-set is allowed and supersedes by revision, so a planned link can be corrected without editing a row.
- **Write** `setGroupProgram(actor, org, groupId, {programId|null, effectiveFrom, expectedRevision, requestId, reason, confirmed})`: same input contract, receipt/fingerprint idempotency, final actor recheck and audit pattern as `changeMentor`. Audit row in `msaCoreAudit` (`operation:'group-program-linked'`, previous/next) in the same transaction. Rules: `effectiveFrom` valid calendar date, not before today (WIB) and not before the latest existing row; max 200 rows per group; program must exist in the org and be `active` (400 otherwise); group must be in the active legacy source scopes (403).
- **Read/authz** (`backend/msa-assignments.mjs`): `mentorSource()` split into `mentorBase` (org snapshot + legacy source, no permission decided), `mentorGroup` (reads the group's link rows and program from the server, puts `programId` on the group resource, evaluates `assignments:manage` on that resource) and a `mentorSource` wrapper used by `changeMentor`. `msa-authz.mjs` untouched: the program scope already compares `resource.programId`.
  - `mentors()`: org-scope actor sees all groups (per-group `canChange`); a program-only actor sees only groups where the per-group evaluation allows, 403 if none; actors with no org permission and no program grant are denied before any group read. A program that is later archived, moved or foreign resolves to "unmapped".
  - `changeMentor()` uses the same resolution and re-checks per group before writing (unchanged flow, still 403).
- **Authorisation for the link write**: `assignments:manage` at organisation level (the permission `changeMentor` and the other organisation gates already use) plus the per-group evaluation. A program-scope grant never covers the organisation resource, so program supervisors cannot set links. No stricter "Admin" permission exists in code.
- **Route** `POST /api/stage9a/organizations/{org}/assignments/groups/{groupId}/program` in `assignmentsRoute`.
  - Limit: the auth adapter in `backend/msa-auth.mjs:131` forwards only listed method names and is out of scope, so the route calls `api.changeMentor(actor, org, groupId, 'program', body)`, which dispatches to `setGroupProgram`. Adding `'setGroupProgram'` to that list would let the route call it directly (integrator item below).
- **UI** (`msa-assignments.js`, Mentor tab): each group shows "Program: <name | Belum dipetakan>" (also read-only for program actors, only when mapped). Admin (`canLink`) also gets the button "Tetapkan program mulai tanggal…" (dialog: program select incl. "Belum dipetakan (akhiri pemetaan)", date `min` = today, reason, confirmation) and a "Riwayat program (n)" list. Existing dialog/Pil components, Indonesian text, no new markup file.

## Tests (actual)
- `node --test tests/msa-assignments.test.mjs`: 11/11 (new: mapped group allowed on read and `changeMentor`; unmapped, other-program and out-of-source groups denied; future link effective on its date via clock advance; ending link removes access; first row byte-identical after later rows; audit rows counted; non-Admin, other-org actor, archived/foreign/missing program, past or invalid date, stale revision and out-of-source group rejected; replay idempotent and fingerprint conflict 409; archived program stops granting access).
- `npm.cmd run check`: 280 files passed.
- `npm.cmd test`: 421/421.
- `ABC_MSA_AUTHZ=1 ABC_MSA_AUTHZ_M3=1 node tests/stage3.mjs --assignments`: unit regression 421/421 PASS, emulator API suite 5/5 PASS (new end-to-end case: Admin maps over HTTP, program supervisor reads and changes only the mapped group, link end removes access, 2 rows kept). One earlier run failed in the unrelated `tests/collab-hooks.test.mjs` (timing under load while other tasks ran); the rerun passed.
- `node --test tests/msa-assignments-browser.mjs`: 1/1 (new 7h: Admin control, dialog confirm gate, request body, read-only program name for program actor with no control).
- Screenshots: `.emulator-data/group-program/penugasan-mentor-program-360.png` and `-1365.png` (git-ignored). The browser test also asserts no horizontal overflow and ≥47.5 px targets at 360/390/768/1365.
- Not run: full `stage3.mjs` browser regression, real-device or screen-reader checks, a program-actor screenshot (covered by assertions only), the HTTP route for `setGroupProgram` outside the emulator test (unit tests call the API directly).

## Kontrak yang berubah
- New collection `msaGroupProgramLinks` (append-only, rows as above). No update/delete path.
- New endpoint `POST .../assignments/groups/{groupId}/program` body `{programId|null, effectiveFrom, expectedRevision, requestId, reason, confirmed}` → `{updated,id,revision}`; errors 400/403/409 with Indonesian messages.
- `GET /assignments/mentors`: additive `canLink` (top level); per group `programId`, `programName`; org-scope actors only: `programLinks[{id,programId,effectiveFrom,revision}]`, `programRevision`.
- Behaviour change: program-only supervisors now get 200 on `GET /assignments/mentors` (only groups mapped to their program) and may call `changeMentor` for those groups; before they were always 403. Unmapped groups and non-org/non-program actors: unchanged (403).
- `changeMentor` accepts `type:'program'` (internal dispatch for the new route); the public Mentor routes only send `permanent`/`temporary`.

## Kebutuhan integrasi
- `AGENTS.md` K2 wording and `PROJECT_STATUS.md`: the "Kelompok-to-program link still open" item is closed by this package (integrator to update).
- `firestore.rules`: none expected (server-side Admin SDK collections, same as the other `msa*` collections); not changed here. Please confirm the default-deny covers the new name.
- Indexes: none; queries use two equality filters only.
- `backend/msa-auth.mjs:131` (out of my scope): optionally add `'setGroupProgram'` to the forwarded names and let the route call it directly, then drop the `type==='program'` dispatch in `changeMentor`.
- Data: no migration. Admin maps each group once; unmapped groups stay organisation-scope only.

## Serah terima
- Files changed: `backend/msa-assignments.mjs`, `backend/msa-route.mjs`, `msa-assignments.js`, `tests/msa-assignments.test.mjs`, `tests/emulator/msa-assignments.test.mjs`, `tests/msa-assignments-browser.mjs`, this report, screenshots in `.emulator-data/group-program/`. Nothing staged or committed. Other tasks' local changes (`.agents/hooks/collab-guard.mjs`, `.claude/settings.json`) untouched.
- Review focus: `mentorBase`/`mentorGroup` (org gate moved from a hard `access()` to per-group evaluation; the `grants` program short-circuit in `mentors()`), fail-closed resolution of a missing/inactive program, and that `setGroupProgram` requires both the org-level permission and the group evaluation.
- Reviewer note: `mentors()` for an org actor now reads the link rows per group (one extra query per group, ≤200 groups).

## Commit message
Summary: `feat(assignments): Admin-set effective-dated Kelompok-to-program link for program supervisors`

Description:
Add an append-only `msaGroupProgramLinks` collection and `POST .../assignments/groups/{groupId}/program` so an organisation-scope Admin maps a Kelompok to one program from a date (or ends the mapping). `mentors()` and `changeMentor()` resolve the group's active program on the server and put it on the group resource, so a program supervisor can manage the Mentor and per-session substitute only of groups mapped to their program; unmapped groups stay organisation-scope only. The Mentor tab shows the program, with a dated mapping dialog for Admin and a read-only name for program actors. Unit, emulator and browser tests added.
