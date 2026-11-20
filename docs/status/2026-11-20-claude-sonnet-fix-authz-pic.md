# Fix: authz test mock and PIC display name

Agent: claude-sonnet-5-5 (implementation worker). No commit, stage, push or delegation.

## Changes
### Item A - `tests/msa-authz.test.mjs` (oldRuntime mock)
- `root.collection(name)` now also supports `where().where().limit()`; `tx.get(query)` returns `{size:0,docs:[]}`. `doc(key)` is unchanged.
- Verified no fixture row lives in the queried collections (`msaRoleGrants`, `msaAssignments`, `msaRestrictions`, `msaAccountTags`); rows are only put in `msaAccounts`, `msaCore*`, `msaEventGrants`, `msaOrganizations`. No assertion changed.

### Item B - PIC display name
- `backend/msa-events.mjs`: new exported `picName(tx,root,id)`: membership -> `uid` -> `msaAccounts/{uid}` -> `fullName ?? username`, fallback `'Anggota '+id.slice(0,8)`. Returns only the string. Draft PIC options use it and keep the `' (Anda)'` suffix.
- `backend/msa-calendar.mjs`: removed the local masked `picLabel`; `agenda()` resolves each distinct `picMembershipId` once per request inside the same transaction; `detail()` uses `picName` too (it had the same masked label).
- Test: `tests/msa-events.test.mjs` adds one test (account name returned, `phone` not leaked, fallback for missing account/membership).
- `agenda()` has no unit harness in the repo; its use of `picName` is covered only by the helper test and (not run) emulator tests.

### Item A, part 2 - `tests/msa-authz-store.test.mjs`
- `runtime()` now returns `withQueries({...})`, so every default mock root supports `where/limit` queries (existing M3 tests that wrap again are unaffected).
- `environment(t)` also clears `ABC_MSA_AUTHZ_M3`: its tests cover the M2 path ("no new collections") and must not change with the shell env. Restored in `t.after`. No assertion changed.

## Tests actually run
- `node --test tests/msa-authz-store.test.mjs tests/msa-authz.test.mjs`: 55/55 without flags; 55/55 with `ABC_MSA_AUTHZ=1 ABC_MSA_AUTHZ_M3=1`.
- `ABC_MSA_AUTHZ=1 ABC_MSA_AUTHZ_M3=1 node --test tests/*.test.mjs`: 418/418.
- `node --test tests/msa-calendar.test.mjs tests/msa-calendar-export.test.mjs tests/msa-events.test.mjs`: 10/10.
- `npm.cmd run check`: pass (280 files). `npm.cmd test`: 418/418.
- `ABC_MSA_AUTHZ=1 ABC_MSA_AUTHZ_M3=1 node tests/stage3.mjs --assignments`: PASS.
- `node tests/stage3.mjs --stage9b2` (emulator, covers the calendar PIC change): PASS.

## Not run
Browser check; `tests/emulator/flexible-calendar.test.mjs` on its own.

## Kontrak yang berubah
`picLabel` (calendar agenda and detail) and PIC option `label` change from masked ID (`Anggota xxxxxxxx`) to the account name (fallback unchanged). Response shape and field names unchanged. The `' (Anda)'` suffix remains.

## Kebutuhan integrasi
- None; both stage3 suites pass on the emulator.

## Serah terima
Diff: `backend/msa-calendar.mjs`, `backend/msa-events.mjs`, `tests/msa-authz.test.mjs`, `tests/msa-authz-store.test.mjs`, `tests/msa-events.test.mjs`. Not committed.

## Proposed commit
Summary: fix(msa): show PIC account name in calendar; make authz test mocks query-capable

Description: Resolve the PIC membership to the account fullName/username (fallback to the masked ID) in the calendar agenda, detail and draft PIC options, returning only the name. Add where/limit query support to the authz test mocks so the suites pass with ABC_MSA_AUTHZ and ABC_MSA_AUTHZ_M3 set, and keep the M2-path store test independent of the M3 env flag. Add a unit test for the PIC name helper.
