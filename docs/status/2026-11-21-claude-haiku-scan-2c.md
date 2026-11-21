# 2C Assignment Manager: read-only scan (Claude Haiku, scan worker)

Date: 2026-11-21 · Branch: development · Scope: read-only (no source edits, no commit, no delegation) · Tests run: `node --test tests/msa-assignments.test.mjs` → 8/8 PASS. No emulator, browser or stage3 run.

## Summary

- 2C is more done than PARTIAL reports say. Mentor mutation and PIC program landed in `309262a` (2D). The UI landed in `ca710a7` and `695e2ce`.
- Two real gaps remain for the grand-plan item: (1) a program-only supervisor cannot load the catalogue without `programId`, and the UI never sends it; (2) `canChange` is a single hard-coded `true` and is not computed per group.
- One product/data decision is open: which program a legacy Kelompok (group) belongs to. Without that link, per-group authority for program supervisors cannot be evaluated.

## Item 1: Supervisor program catalogue

**Spec.** SPEC-fase2.md:70-71 (2C: supervisor screen `msa-assignments.html`, tabs Pelayanan/Program/Mentor). ADR-001 (`docs/msa-plan/adr/ADR-001-model-izin.md`:72) requires the server to enforce the `assignments:manage` scope and the subset rule. The 2C brief (`docs/msa-plan/prompts/2C-codex-api-penugasan.md`) asks for a per-program catalogue.

**What exists.**
- Route: `backend/msa-route.mjs:100` passes `filter(['programId'])` to `api.catalog`. Good.
- `backend/msa-assignments.mjs:125-131` `catalog(actor, org, {programId})`:
  - `:126` sets `type='program'` only when `programId` is given; otherwise `type='organization'`.
  - `:127` `await access(... 'assignments:manage', at, type, key)`. With no `programId` this is an **organisation-scope** check.
  - `:128-129` lists programs and events, and checks each program individually (`:129`). This per-program loop is already correct and fail-closed.
  - `:131` repeats the org-level check before returning.
- UI: `msa-assignments.js:412-413` `boot()` calls `call('/assignments/catalog')` **without** `programId`. A 403 is mapped to `denied: true` (`:413`).

**Exact gap.** A supervisor scoped only to a program (`scope.type==='program'`) fails the org-level check at `:127`, gets 403, and the whole Penugasan screen shows "denied", even though the per-program loop at `:129` would return their programs. The 2C report (`docs/status/2026-11-17-codex-2c-api-penugasan.md`, "Kontrak", row GET `/assignments/catalog`) says `programId` is "required for program-only supervisors", but the code does not do this: it requires org scope for the no-programId call. The UI also never sends `programId`.

**Smallest fix (backend, no UI change needed).** In `catalog()`:
- When `programId` is absent, do not run the org-level check at `:127` and `:131`. Instead, require at least one accessible program or event, and let `:129-130` do the filtering. If nothing is accessible, return 403.
- When `programId` is present, keep the current program-level check.
- Server-side scoping is the enforcement point: `programs` and `events` come only from the per-item evaluation. The UI must not be the gate.

**Authz/privacy/data risk.** Low, provided the per-item evaluation stays. Do not return programs or events the actor cannot see; the existing `try/catch` on 403 (`:129-130`) already does this. No Absensi, Mentor or private Siswa data is touched.

**User/product decision?** No.

**Size.** S.

**Tests.** Add a unit test in `tests/msa-assignments.test.mjs`: a program-scoped supervisor (`msaRoleGrants` with `scope:{type:'program',programId:'program'}`) calls `catalog()` with no `programId` and gets only that program's events; a supervisor with no program access gets 403. The existing test at `:203` only covers the `programId` path. Also cover the no-scope case in `tests/emulator/msa-assignments.test.mjs` only if the orchestrator wants emulator proof.

## Item 2: `canChange` per group in the Mentor tab

**Spec.** SPEC-fase2.md:71 and the 2C brief: tab Mentor changes Mentor and pengganti per session via the effective-dated adapter. ADR-001:71-72 and K2 (`SPEC-fase2.md`:245): supervisor may assign Mentor within their scope, effective-dated and audited. AGENTS.md "Preserve the fixed Mentor" bullet still says changes are "managed only by Admin" (see Integration needs).

**What exists.**
- Server `backend/msa-assignments.mjs:195-203` `mentors(actor, org)`:
  - `:197-201` builds `groups[]` for each legacy scope via `mentorSource(...,groupId)`. Each group has `mentor`, `history`, `sessions`. There is **no** `canChange` on a group.
  - `:202` runs `access(... 'assignments:manage', at)` at **organisation** scope.
  - `:203` returns `canChange:true` **hard-coded**.
- `mentorSource` at `:103-113`:
  - `:105` runs `access(..., 'assignments:manage', at)` at organisation scope. A program-only supervisor fails here with 403, so the whole tab fails.
  - `:107-110` builds the group `resource` with `type:'group'`, `groupId`, `schoolId`, `namespace`, `legacySource`. It has **no** `programId`, so the evaluator cannot apply a program scope to a group.
- Changes: `:208-230` `changeMentor` uses `mentorSource`, so the write path has the same org-level gate (safe, but it means the change endpoint also fails closed for program-only supervisors).
- UI `msa-assignments.js`:
  - `:144` `canChange=res.data.canChange===true` is a single global flag.
  - `:146`, `:152`, `:155`, `:156` use the global `canChange` for every group's buttons.
  - `:180` posts the change.

**Exact gap.** The server returns one global `canChange`, hard-coded `true`, and only after an org-level check. The UI therefore cannot show different rights per group. The 2D report (`docs/status/2026-11-17-claude-2d-integrasi.md`) says `mentors()` "melaporkan canChange sesuai hak", but `:203` does not compute it. The unit test `tests/msa-assignments.test.mjs:181,198` asserts `canChange===true` only for an org-level actor, so it cannot catch this.

**Smallest fix.**
- Server: in `mentors()`, drop the org-level `access` at `:202` as a gate. Per group, evaluate `assignments:manage` on the group resource (as `mentorSource` already does at `:113`) inside try/catch, and set `groups[i].canChange` to true or false. Keep top-level `canChange` as "any group allowed" so the existing contract still holds. Keep the source-list check at `:105` (`msaCoreLegacySources`), since it is a fail-closed data check.
- Server `changeMentor` (`:208-230`) already re-checks per group via `mentorSource(...,groupId)` at `:211`. Keep it.
- UI: in `msa-assignments.js`, use `g.canChange===true` for the per-group buttons at `:152`, `:155`, `:156` and keep the global flag for the header text at `:146`.
- This is an **additive** field (`groups[].canChange`). It is not breaking.

**Blocker: data gap (decision needed).** Program-only supervisors have no way to get group authority, because groups carry no program link (`:107-110`). Per-group `canChange` for them will be `false` until the user decides how a Kelompok maps to a program (for example via its school or event). Until then, the fix only makes the flag correct for org-scope actors and program actors who fail closed. This does not block the org-scope fix.

**Authz/privacy/data risk.**
- Mentor history and the effective-dated changes must stay as they are. `changeMentor` writes via existing `setPermanentMentor`/`setTemporaryMentor` (`:217`) and keeps audit (`:229`). Do not rewrite history.
- Fixed Mentor per Kelompok and substitute per session: unchanged. The UI must not show buttons when `g.canChange` is false (server still re-checks, so UI is not access control).
- No private Siswa data: `mentors` returns mentor name and ID, which the existing code already returned.

**User/product decision?** Yes: the group-to-program link (or whether program supervisors manage Mentors at all). AGENTS.md rule (K2) also needs integrator edit (see below).

**Size.** M (server per-group evaluation plus UI flag; the group-program decision may expand it).

**Tests.** Update `tests/msa-assignments.test.mjs` (`:181`, `:198`): org actor gets `groups[0].canChange===true`; an actor with a group-level denial gets `groups[0].canChange===false` and HTTP still 200 for other groups; `changeMentor` still rejects that group. Emulator `tests/emulator/msa-assignments.test.mjs:88` (`body.canChange===true`) needs the same check, but no emulator run here.

## Item 3: Other PARTIAL reasons

Status now (verified by reading commits and code):

| Source | Reason in report | Status now |
|---|---|---|
| 2C report (`2026-11-17-codex-2c-api-penugasan.md`, Batas 1) | Mentor mutation not implemented; only read + refusal | **Superseded** by `309262a` (2D): `changeMentor` at `backend/msa-assignments.mjs:208-230`, tests `tests/msa-assignments.test.mjs` 2D and `tests/emulator/msa-assignments.test.mjs:76` ADR §8 #2. Emulator result not verified here. |
| 2C report (Batas 2) | PIC program policy (permission and end date) waiting for user decision | **Decided in code** by `309262a`: `program-pic` = `programs:read` + `events:read|create|edit`, max 365 days (2D report, §12.2). Check `PROJECT_STATUS.md` line 27 — still listed as open. |
| 2C report (Kebutuhan integrasi) | UI 2C to be made | **Done**: `ca710a7` (UI 2A/2C), `695e2ce` (S2 tab Mentor M3C). `msa-assignments.js` exists. |
| 2D report (Belum) | PIC program cannot create/change event via HTTP; `backend/msa-events.mjs` does not recognise program right | **Open** (not checked in this scan; `msa-events.mjs` is outside 2C scope). This is 2D/2E overlap. |
| 2D report (Belum) | UI: Mentor tab read-only; PIC dialog waiting | Mentor tab now writable (`695e2ce`). PIC program dialog: not checked here (grep for `program-pic` in `msa-assignments.js` found only the create/end flow at `:394`). |
| 2C/2D test runs | `npm test` fails (collab-hooks, local-demo) | Out of scope; those are other sessions' hook changes. |
| AGENTS.md | "Mentor changes managed only by Admin" conflicts with K2 | **Open**: integrator task (SPEC-fase2.md:71, :245, :305). Do not change AGENTS.md in a worker batch. |
| PROJECT_STATUS.md 27–28 | Lists "catalogue for program supervisor" and "canChange per group" as open | Still accurate for the two gaps in items 1–2. |

## Overlap with `309262a` (2D, "mutasi Mentor/PIC program")

- Files `309262a` touched: `backend/msa-assignments.mjs`, `backend/msa-authz.mjs`, `backend/msa-route.mjs`, `tests/msa-assignments.test.mjs`, `tests/msa-authz*.test.mjs`, `tests/emulator/msa-assignments.test.mjs`.
- Items 1 and 2 touch `backend/msa-assignments.mjs` (`catalog`, `mentors`) and `msa-assignments.js`, which 2D also touched on the server side.
- Item 1 does not need `msa-authz.mjs` or `msa-route.mjs` changes. Item 2 does not need them either.
- The 2D open item (`msa-events.mjs`) is **not** in 2C files; keep it out of the 2C batch.

## Proposed split (max two batches, disjoint files)

**Batch A (backend, Sonnet medium, write):**
- Files: `backend/msa-assignments.mjs` (`catalog`, `mentors`) and `tests/msa-assignments.test.mjs`.
- Work: item 1 (no-`programId` catalogue for program-only supervisors) and item 2 server part (per-group `canChange`).
- Do not touch: `msa-authz.mjs`, `msa-route.mjs`, `msa-events.mjs`, `msa-access.mjs`, UI files, AGENTS.md.
- Run: `node --test tests/msa-assignments.test.mjs` and `npm.cmd run check`. Emulator `--assignments` only if the operator has the emulator.

**Batch B (UI, Claude/Sonnet, write):**
- Files: `msa-assignments.js` only (+ `msa-assignments.html` if needed).
- Work: use `g.canChange` per group at `:152`, `:155`, `:156`; keep header text on global flag at `:146`. No change to `boot()` needed because Batch A makes the no-`programId` call work.
- Depends on Batch A's additive `groups[].canChange` field. Run Batch B after A lands, or agree the field name now (`groups[].canChange: boolean`).
- Run: `npm.cmd run check`; browser test `msa-assignments-browser` if the operator has it.

**Not in any batch:** group-to-program decision (user), AGENTS.md K2 update (integrator), `msa-events.mjs` PIC event access (2D/2E).

## Kontrak yang berubah

None in this scan (read-only). Proposed for Batch A: additive field `groups[].canChange` on `GET /assignments/mentors`. Top-level `canChange` keeps its meaning.

## Kebutuhan integrasi

- User decision: how a legacy Kelompok relates to a program (or whether program supervisors may change Mentors at all). Needed before item 2 is complete for program supervisors.
- Integrator: update AGENTS.md "fixed Mentor" bullet (K2) and PROJECT_STATUS.md lines 27–28 after the batches land (user must request the integration).
- Integrator: confirm the 2D emulator result (`tests/emulator/msa-assignments.test.mjs:76`) before marking 2C done.

## Serah terima

- Scan only. No source edits, no commit, no stage, no delegation. Only this report file was written.
- Unit test `tests/msa-assignments.test.mjs` run: 8/8 PASS (13 ms to 141 ms per test). Emulator, browser and stage3 not run, as instructed.
- Not checked: `backend/msa-events.mjs` (2D open item), PIC program UI dialog in full, `msa-assignments-browser`.
- Local changes of other tasks (`.agents/hooks/collab-guard.mjs`, `.claude/settings.json`) were not touched.
