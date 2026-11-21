# Scan: Kelompok (group) to program link for Mentor assignment

Date: 2026-11-21. Role: read-only scan worker. Files edited: this report only. No tests run, no commit, no stage.

## Summary

- Groups have no program link. The `groups` doc has `schoolId`; the legacy source scope has `schoolId` + `groupId`. No program field exists on either.
- Program scope in `msa-authz` compares `resource.programId` (no change needed to match a group that carries `programId`).
- Blocker is not only authz on the group: `mentorSource()` first checks `assignments:manage` at **organization** level (`msa-assignments.mjs:104`), and a program grant does not cover an organization resource. A program supervisor is denied before the group check runs.
- Recommendation: option (a), an explicit `programId` on the Kelompok mapping stored server-side (Admin-set), read from Firestore in the transaction. Size M.

## 1. Data model (facts)

- Groups: `col('groups').doc(groupId)`, read with `schoolId` (`backend/msa-assignments.mjs:109`). Service-calendar writes check `g.schoolId` and `g.retired` (`backend/service-calendar.mjs:48-49`). No `programId` seen on groups in backend.
- Legacy source: `msaCoreLegacySources/{organizationId}` with `status`, `namespace`, `organizationId`, `scopes[{schoolId,groupId,...}]`, max 200 (`backend/msa-assignments.mjs:105-107`). Scope tuples are validated by `validRosterScope` (`backend/msa-assignments.mjs:110`).
- Legacy scope key is `SCOPE_KEYS` (`backend/msa-core.mjs:110`). Legacy read path returns a mapping stub: `msaCoreLegacyMappings/{hash}` with `state:'requires-review'`, and `organizationId/programId/eventId` all `null` (`backend/msa-core.mjs:115-118`). This is an existing, unused hook for a mapping.
- Programs: `msaCorePrograms` with `organizationId`, `name`, `status` (`backend/msa-core.mjs:89-93`). Program names resolve to `programId` in the Sheets schema (`docs/msa-plan/schema-sheets-v1.md:23`).
- Service events: `msaServiceEvents` rows carry `programId` (`backend/msa-assignments.mjs:131`; event program read at `backend/msa-access.mjs:142`). Events are created by `backend/msa-scheduling.mjs:45`. No `schoolId`/`groupId` field is written there (grep found none).
- Service sessions (new model, `serviceSessions`): `{schoolId, groupIds[], date, revision}` (`backend/service-calendar.mjs:53`). No `programId`, no event link. Read per school for the Mentor model (`backend/msa-assignments.mjs:120`).
- Legacy → new link: `schema-sheets-v1.md:124` says `school_id/group_id` are "scope legacy, tidak digabung" (legacy scope, not merged). Event ↔ legacy session link is manual and needs review (`schema-sheets-v1.md:9`).
- So the only existing program↔school/group relation is none. Program↔event exists; event↔group does not.

## 2. Authz

- Scope validation: program scope fields are `organizationId`, `programId` (`backend/msa-authz.mjs:88`).
- Coverage: `if(s.type==='program')return (r.type==='program'?r.id:r.programId)===s.programId;` (`backend/msa-authz.mjs:96`). So a resource of type `group` with a `programId` field WOULD match a program grant with no change to `msa-authz.mjs`.
- Group scope: needs `namespace`, `schoolId`, `groupId` exact match (`backend/msa-authz.mjs:100`). Group validity needs an active legacy source with a matching `(schoolId, groupId, serviceSessionId)` tuple (`backend/msa-authz.mjs:84`). Note: the tuple check needs `serviceSessionId` in the legacy scope entry; `mentorSource` uses `validRosterScope` (line 110), so check that the real source has it.
- Blocker in our code: `mentorSource` calls `access(tx,actor,org,'assignments:manage',at)` with default `type='organization'` (`backend/msa-assignments.mjs:104`, `:40-41`). An organization resource has no `programId`, so the program grant fails at line 96 and the request is denied (`denied()`). The group check at `:111-112` is never reached for program supervisors.
- Fix in `msa-assignments.mjs` only (no `msa-authz.mjs` change): use a group-level check with the group resource (`type:'group'`, `programId` from the mapping) and skip the org-level `access` gate for program grants. The `catalog` path already does this with `type='program'` (`:126-128`), so the pattern exists.
- `programId` must come from the server (Firestore), never from the client. ADR says evaluator reads org/program from Firestore in the transaction and the copy must match (`docs/msa-plan/adr/ADR-001-model-izin.md:272-273`).
- Group scope rule: only exact tuples registered in `msaCoreLegacySources` (`ADR-001-model-izin.md:275`).

## 3. Mapping options

**(a) Explicit `programId` per Kelompok mapping, Admin-set (recommended).**
- Store: new doc `msaGroupPrograms/{organizationId}__{schoolId}__{groupId}` (or a field on the legacy-mapping doc `msaCoreLegacyMappings`, which already has a `programId` slot at `msa-core.mjs:118`). Include `status`, `effectiveFrom`, `revision`.
- Set by: Admin, via a new small write in `msa-core.mjs` next to `saveProgram`, or the existing `legacy` mapping flow. Not via the Mentor UI.
- Effective dating: needed. A group can move programs; keep history, do not overwrite (AGENTS: history must not be changed).
- Migration: none automatic. Admin maps each existing group once. Unmapped groups stay Admin-only (safe default).
- authz change: none in `msa-authz.mjs`; small change in `msa-assignments.mjs` (`mentorSource` reads mapping, passes `programId` on resource, group-level check). Size M.
- Risk: low for Absensi (no write to attendance). Fixed-Mentor rule untouched (same `changeMentor` path). Risk: a wrong mapping gives a program supervisor rights over another program's group; mitigate with a one-group-one-active-program rule.

**(b) Derive from school (program → schools).**
- Needs a program→school relation. None exists (`msaCorePrograms` has no school list; `schema-sheets` has no school field on programs). Would also mean all groups of a school sit in one program, which the data does not guarantee. **Infeasible now** without a new school↔program model.

**(c) Derive from service events referencing group/school.**
- `msaServiceEvents` has `programId` but no school/group. `serviceSessions` has `schoolId`/`groupIds` but no event id. No join key exists. **Infeasible now**: would need a new event↔session link (manual, per `schema-sheets-v1.md:9`), i.e. a new data model. Size L.

Recommendation: (a). Size M. Reason: only option that works on current data; uses the existing `programId` slot in `msaCoreLegacyMappings` and the existing `requires-review` state.

## 4. Product questions for the user

1. Can one group belong to more than one program at a time (e.g. shared Kelompok)? Recommendation: no, one active program per group.
2. Does the group→program link change over time? If yes, effective-dated history is needed (Mentor-like). If no, a simple field is enough.
3. Who maps groups to programs: Admin only (per the Mentor-change rule), or program PIC too?
4. What happens to groups with no program: remain Admin/supervisor-org only (recommended)?
5. Should a program supervisor see groups of other programs in the list? (Currently `catalog` filters by `programId`.)

## Kebutuhan integrasi

- `backend/msa-assignments.mjs` `mentorSource()` (`:103-115`) and `catalog` (`:126-133`) would need the mapping read and a group-level check. Owner: Codex (backend).
- A mapping write path (Admin) in `backend/msa-core.mjs` or a new route. Owner: Codex (backend). Requires explicit user request (AGENTS: backend changes only when requested).
- Tests: emulator test that a program supervisor is allowed on a mapped group and denied on an unmapped group and on another program's group. Use `test-*` namespace and fictional data.
- No `msa-authz.mjs` change needed (verified by reading `:88`, `:96`).

## Kontrak yang berubah

None (scan only).

## Serah terima

- Scan done; no code or data changed.
- Open: confirm the legacy scope entries contain `serviceSessionId` (needed by `msa-authz.mjs:84`). Not verified against live data; fixtures not checked.
- Not verified: no test run, no emulator run.
