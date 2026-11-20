# Scan: authz test mock and PIC display name (read-only)

Agent: claude-haiku-5-5 (scan worker). Scope: read-only. No code, test or config edited. No emulator or browser run. No commit, stage or delegation.

## Item A: authz test failure

### Evidence
- Reproduce, unit file only (`node --test tests/msa-authz.test.mjs`):
  - Without flags: 33 tests, 33 pass, 0 fail.
  - With `ABC_MSA_AUTHZ=1 ABC_MSA_AUTHZ_M3=1`: 33 tests, 31 pass, 2 fail.
  - Failing tests:
    - `M1 parity executes Stage 8 member and Stage 9 access against representative active and invalid fixtures` (`tests/msa-authz.test.mjs:336`)
    - `Stage 9 mapping parity includes lifecycle grants and calendar gate; bad membership keys cannot become virtual authority` (`tests/msa-authz.test.mjs:369`)
  - Both fail with `TypeError: root.collection(...).where is not a function` at `backend/msa-authz-store.mjs:26`.
  - The task says 7 failures. I see 2 in the unit file. The other 5 may come from `tests/stage3.mjs --assignments`. I did not run stage3 (out of scope for this scan), so this is unverified.
- Call chain (stack trace): `tests/msa-authz.test.mjs:373` → `msa-events.mjs:72` → `msa-core.mjs:42` → `loadSnapshot` `msa-authz-store.mjs:61` → `activeTags` `msa-authz-store.mjs:16` → `owned` `msa-authz-store.mjs:26`.
- Trigger: `backend/msa-authz-store.mjs:11`
  ```js
  export const m3Enabled=root=>process.env.ABC_MSA_AUTHZ==='1'&&process.env.ABC_MSA_AUTHZ_M3==='1'&&String(root?.id).startsWith('test-');
  ```
  The test root id is `test-authz`, so M3 is on when both flags are set.
- Store query calls: `owned()` at `backend/msa-authz-store.mjs:26` uses `.collection(name).where('uid','==',uid).where('status','==','active').limit(LIMIT+1)`, then reads `result.size` and `result.docs`. `activeTags` (`:16`) uses the same helper and then `tx.get(root.collection('msaTags').doc(...))`.
- Failing mock: `tests/msa-authz.test.mjs:328-329`
  ```js
  const root={id:'test-authz',collection:col=>({doc:key=>({path:col+'/'+key})})};
  const tx={get:async ref=>({data:()=>rows.get(ref.path)}),getAll:async(...refs)=>Promise.all(refs.map(ref=>tx.get(ref)))};
  ```
  `collection()` returns only `doc()`. There is no `where`, `limit`, or query result (`size`, `docs`). `tx.get` only handles single-document refs.
- Reuse candidate: `tests/msa-authz-store.test.mjs:138-150`, helper `withQueries(r)`. It adds `where`/`limit` to `root.collection`, and `tx.get` returns `{size, docs}` for query refs with filter matching. It is local to that file (not exported).
- Git history:
  - `eb7477d` (2026-11-16, M3): added `owned()` with `.where().where().limit()`.
  - `0bcde96` (2026-11-17, 2C): added `activeTags()` and its extra `where` read path.
  - I did not check when `tests/msa-authz.test.mjs:328` was last changed.

### Root cause
Defect is in the **test mock**. The production store uses the standard Firestore query API correctly. The mock at `tests/msa-authz.test.mjs:328` never supported queries, but M3 (flags on, `test-` root) now calls them. The 2 failing tests run the M3 path; the other 31 do not hit `owned()`.

### Proposed minimal fix (no code written)
- File: `tests/msa-authz.test.mjs` only (around lines 328-329).
- Approach: make the local mock query-capable, following `tests/msa-authz-store.test.mjs:138-150`. `root.collection(name)` returns an object with `where(k,op,v)`, `limit(n)` and `doc(key)`. `tx.get` returns `{size, docs}` for query refs.
- Simplest acceptable form: query refs return `{size:0, docs:[]}`. The fixture has no `msaRoleGrants`, `msaAssignments`, `msaRestrictions` or `msaAccountTags` rows, so the M3 additions are empty and the old-runtime parity expectation should still hold. Filter-aware matching is more faithful but not needed to pass.
- Do not change `backend/msa-authz-store.mjs`. Do not weaken the assertions.

### Tests to run
- `node --test tests/msa-authz.test.mjs` with and without the two env vars. Expect 33/33 in both.
- `node --test tests/msa-authz-store.test.mjs`.
- Optional, out of scope here: `tests/stage3.mjs --assignments` with the flags, to confirm the other 5 failures are the same cause.

## Item B: PIC display name

### Evidence
- Source of the label, `backend/msa-calendar.mjs:26`:
  ```js
  const picLabel=r=>'Anggota '+r.picMembershipId.slice(0,8);
  ```
  Used in the agenda at `backend/msa-calendar.mjs:43`: `picLabel:picLabel(row)`. Only the membership ID prefix is returned.
- Same pattern in the draft PIC options, `backend/msa-events.mjs:105`:
  ```js
  pics.push({id:m.id,label:'Anggota '+m.id.slice(0,8)+(m.uid===actor.uid?' (Anda)':'')});
  ```
  This source has `m.uid` available (the membership doc, `msaCoreMemberships`).
- UI, `msa-events.js:29-32`:
  - `picText` returns `''` for `Anggota xxxxxxxx`; `picDetail` (`:31`) returns `'PIC belum bernama'` for the same pattern.
  - Any other label is shown as-is (`'PIC '+label` in `picText`, the label itself in `picDetail`). So the UI needs no change if the API returns a name.
  - `msa-events.js:27` (`picName`) reads `options.pics[].label`.
  - `msa-events.js:102` renders `e.picLabel` in the calendar detail.
- Existing display-name reuse in `backend/`:
  - `backend/msa-assignments.mjs:173-174`: `const account=(await tx.get(col('msaAccounts').doc(a.uid))).data();` then `account?.fullName??account?.username??'Akun pelayanan'`.
  - `backend/msa-access.mjs:7`: `accountView` uses `row.fullName ?? row.username`.
  - `msaAccounts` stores `fullName` (`backend/msa-accounts.mjs:27, 78`).
- Tests: no test asserts `picLabel`, the `Anggota` prefix, or `PIC belum bernama` (grep of `tests/` found none). Response field names are unchanged by the fix.

### Root cause
`backend/msa-calendar.mjs:26` never reads the account. It only turns the membership ID into a masked label. The membership doc holds `uid`, and `msaAccounts/{uid}` holds `fullName`. The UI then treats the masked label as "no name" and shows "PIC belum bernama".

### Proposed minimal fix (no code written)
- File: `backend/msa-calendar.mjs` `agenda()` (around `:43`).
  - After loading `rows`, collect distinct `picMembershipId` values.
  - For each one, in the same transaction: `tx.get(col('msaCoreMemberships').doc(id))` to get `uid`, then `tx.get(col('msaAccounts').doc(uid))` to get `fullName ?? username`.
  - Set `picLabel` to that name. Fall back to `'Anggota '+id.slice(0,8)` if the account is missing.
  - Optional for consistency: keep the `(Anda)` suffix as in `msa-events.mjs:105` when `uid === actor.uid`. Note that `msa-events.js:29` checks for `(Anda)` to show "PIC Anda", so keep it if you want that behaviour.
- Optional second file: `backend/msa-events.mjs:105` (draft PIC dropdown `options`). It has the same masked label. Fix it the same way to keep the dropdown and the calendar consistent. The task asked for the calendar; decide this with the orchestrator.
- No UI change needed (`msa-events.js` already shows any non-`Anggota` label).
- Reads stay inside the transaction, bounded by the existing 200-row limit. Add no new collection or index.

### Privacy check
- `fullName` comes from `msaAccounts` (staff/PIC/volunteer account, `backend/msa-accounts.mjs:78`). It is not Siswa data.
- Do not return `profile`, `phone` or `username` for this field. Return only the name string.
- Siswa private fields (date of birth, guardian, address) are not in `msaAccounts`. I did not verify the Siswa collection itself.

### Tests to run
- `node --test tests/msa-calendar.test.mjs tests/msa-calendar-export.test.mjs tests/msa-events.test.mjs`
- Emulator (not run here): `tests/emulator/flexible-calendar.test.mjs`, and `stage3 --stage9b2` (PROJECT_STATUS reports this as PASS).
- Add or update one unit assertion that the agenda returns a name, not `Anggota ...`, using fictional data.

## Kontrak yang berubah
None. Field names and response shape stay the same. Only the value of `picLabel` changes (from `Anggota xxxxxxxx` to the account name) if Item B is applied.

## Kebutuhan integrasi
- Item A and Item B touch different files (`tests/msa-authz.test.mjs` vs `backend/msa-calendar.mjs`, maybe `backend/msa-events.mjs`). They can be done in parallel.
- Item B touches `backend/`. Per AGENTS.md, backend changes need an explicit user request. Confirm before the fix brief is executed.
- Item A is a test-only change. The 5 other stage3 failures (if they are the same cause) were not checked.

## Serah terima
- Report only. No file was changed except this report.
- Not verified: stage3 run, emulator tests, and whether the 5 extra failures share the same cause.
- Next: the orchestrator writes the fix brief for a Sonnet worker, based on the minimal fixes above.
