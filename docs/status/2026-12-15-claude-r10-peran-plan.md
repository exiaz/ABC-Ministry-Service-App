# R10 — Peran (roles list + role permission editor): plan

Agent: Claude (Opus) · Branch: development · Base: 7d821be · Date: 2026-12-15
Status: APPROVED by the user 2026-12-15 (answers to §13: yes, yes, yes) · IMPLEMENTED, see `2026-12-15-claude-r10-peran.md` · Production: NO-GO

Scope: mockup `mockup ui_ux/redesign/08-sistem.html` screens 1–2 only. Screens 3–7 already exist
(`msa-access`, `msa-assignments`, `msa-devices`, `msa-import`). Grants (who has which role, "Berlaku di")
stay out of scope: this package edits role *definitions*, never grants.

## 1. Facts from the code (start point)

- `backend/msa-authz.mjs`: `systemRoles` (frozen, `kind:'system'`), `validateRole` (custom id
  `^[a-z][a-z0-9-]{2,47}$`, no system id, only active catalog permissions, `system:*` only on platform),
  `permissionCatalog` (active/planned, `allowedScopes` per permission).
- `backend/msa-authz-store.mjs` `loadAuthority`: custom roles are read **live** from `msaRoles/{roleId}` for
  every grant in `msaRoleGrants`; a grant only works while its role is `status:'active'` and valid.
  So editing a custom role changes access for every holder at once (Discord model, ADR 2.7).
- Only writer of `msaRoles` today: `backend/msa-authz-migrate.mjs` (`source:'migration'`, id from
  `migrationRoleId`).
- Labels and categories: `names` and `category()` in `backend/msa-access.mjs` (for example
  `system:roles:manage` = "Kelola peran").
- Password re-entry precedent: `msa-legacy-usernames.mjs` `claim` uses `consumeAttempt` (rate limit in
  `msaLoginLimits`) + `verifyPassword(providerEmail,password)` (Auth emulator `signInWithPassword`) +
  `principal.uid===session uid`, then writes `msaAuthorizationEvents`. Both helpers are private to
  `createMsaAuthentication` in `backend/msa-auth.mjs`.
- ADR-001 §2.4/2.6/2.7/2.8: roles are managed only with `system:roles:manage` (Superadmin); role lists are
  readable only with `system:roles:manage`/`system:access:inspect`; K5 = re-type password per change, no
  time window; log who/when/before/after/reason/re-auth ok; roles are archived, never deleted; system
  roles cannot be changed or archived.
- D2 (inspector): absolute Superadmin = a valid `platform-superadmin` grant in the new model; A1 authority
  alone is not enough.

## 2. Feature gate

New flag `ABC_MSA_ROLES=1`, on top of the existing gate `m3Enabled(root)` (`ABC_MSA_AUTHZ=1`,
`ABC_MSA_AUTHZ_M3=1`, `test-*` namespace) and `assertLocal()`. Default off: every endpoint returns 503.

## 3. Who may read and write

One server check for **both** read and write, done inside the Firestore transaction:

1. `actor.check()` and the Auth provider user is active (same as `msa-access`).
2. `core.authority.subject(tx,uid)`; `subject.accountRevision===actor.revision`.
3. `loadAuthority(tx,{root,uid,...})` → `evaluate({permission:'system:roles:manage',resource:{type:'platform',id:'platform'}})`
   must be allowed **and** its reasons must include `'Superadmin platform aktif.'`.

So only an absolute Superadmin (new-model `platform-superadmin` grant on platform scope) passes. A custom
role that holds `system:roles:manage` is not enough (custom roles cannot hold `system:*`, see §5, so this
is belt and braces). A1 Superadmin without the new grant gets 403. Org owners, managers, supervisors,
staff and leaders get 403 on all three endpoints. Write re-runs the check after reading the role and just
before writing (same pattern as `mutate` in `msa-assignments.mjs`).

## 4. Endpoints (portal, same-origin, cookie session)

Routed in `backend/msa-portal-session.mjs` next to `/api/portal/access/`, using the portal `actor(s)`.
Query strings are rejected. JSON body limit 8 KiB.

| Method | Path | Result |
| --- | --- | --- |
| GET | `/api/portal/roles` | `{roles:[{id,label,kind:'system'\|'custom',builtIn,editable,status,permissionCount,memberCount,memberCountCapped}]}` sorted: system roles in `systemRoles` order, then custom by label |
| GET | `/api/portal/roles/:roleId` | `{role:{id,label,description,kind,builtIn,editable,status,revision,permissions[]},memberCount,memberCountCapped,catalog:[{code,name,hint,category,selectable}],history:[{revision,at,actorName,reason,added[],removed[],status}]}` (last 10 revisions) |
| POST | `/api/portal/roles/:roleId` | body `{label,description,permissions[],status,expectedRevision,reason,password}` → `{saved:true,id,revision}` |

- `roleId` route pattern `[a-z][a-z0-9-]{2,47}`. Unknown id on GET → 404.
- POST with `expectedRevision:0` **creates** the role (client generates the id `peran-<8 random hex>`);
  `expectedRevision:n>0` updates. Stale revision → 409 "Peran sudah berubah. Muat ulang sebelum mencoba lagi."
- `memberCount` = distinct `uid` of `msaRoleGrants` with `roleId==X` and `status=='active'`
  (query limit 201; above 200 → `memberCountCapped:true`, UI shows "200+ akun"). Virtual Stage 8/9 sources
  and assignments (for example Mentor) are not roles and are not counted.
- `history` actor name comes from `msaAccounts` (`fullName`/`username`), never the uid or e-mail.

## 5. Rules for custom roles (server-validated)

- Built-in = every id in `systemRoles` → `builtIn:true, editable:false`; POST → 403
  "Peran bawaan tidak dapat diubah."
- Migration roles (`source:'migration'`) and reserved ids (`stage8-`, `stage9-`, `a1-manager-`,
  `access-inspector`, `legacy-`) → `editable:false`; POST → 403. They are listed with the badge "Migrasi".
- `kind:'custom'`, `allowedScopes:['organization']` fixed (v1). No platform scope, so a custom role can
  never reach `system:*` or platform resources; a supervisor who receives such a role gets nothing
  platform-wide.
- Selectable permissions = catalog entries that are `status:'active'`, do **not** start with `system:`,
  and whose catalog `allowedScopes` include `'organization'`. Excluded today: all `system:*`,
  `partners:kinds:manage`, `tags:define` (platform), `team:read` (event), `devices:pairing:*` (group),
  planned `inventory:*`/`finance:*`. Non-selectable entries are returned with `selectable:false` so the UI
  can show them locked ("Tidak tersedia untuk peran khusus").
- `validateRole` from `msa-authz.mjs` is run on the final document as the last gate.
- `label` 1–60 chars, `description` 0–160, both without control characters; label unique among active
  custom roles (case-insensitive) → 409.
- Existing docs with `base:true` (future "Anggota" base role) are `editable:false` → 403; the editor never
  writes `base`.
- `status`: `active` | `archived` (archive = all grants of that role stop working at once; nothing is
  deleted). Pilot cap: 200 custom roles.
- Category-gated permissions keep their existing extra checks in `evaluate` (for example
  `students:private:read` needs category staff+, contacts need staff+). The editor marks
  `students:private:read`, `finance:*:approve`, `inventory:*:approve` as "Sensitif" in the hint.

## 6. Re-authentication (K5)

Per POST, no token and no time window:

1. Validate the body shape first (400 before any password work). `password` string 1–128.
2. `consumeAttempt('reauth:'+uid)` — reuse the `msaLoginLimits` limiter (8/min per key, 60/min global) → 429.
3. Provider e-mail from `auth.getUser(actor.uid)` (server-derived, never from the request);
   `verifyPassword(email,password)`; `principal.uid===actor.uid`. Any failure → **403**
   "Kata sandi tidak cocok. Perubahan tidak disimpan." (403, not 401, so the portal client does not treat it
   as an ended session.) Constant minimum delay 150 ms, like login.
4. The password is cleared from the parsed body in a `finally`, never stored, logged, or put in an audit row
   or fingerprint.
5. Then the transaction (§7) re-checks Superadmin. The verified principal token is discarded.

Wiring: `createMsaAuthentication` creates the roles service with its private `verifyPassword` and
`consumeAttempt` (same as `legacyPilot`), exposed as `api.roles = {enabled,list,detail,save}`.

## 7. Write transaction, revision and audit

In one `db.runTransaction`:

1. Superadmin check (§3).
2. Read `msaRoles/{id}`; check editable, `expectedRevision`, label uniqueness, cap.
3. Build `next = {id,label,description,kind:'custom',status,permissions(sorted),allowedScopes:['organization'],
   source:'role-editor',revision:old+1,createdAt,updatedAt,updatedBy}`; `validateRole(next)`.
4. No-op save (same permissions, label, description, status) → 409 "Tidak ada perubahan untuk disimpan."
5. Superadmin check again, `actor.check()` again.
6. Writes:
   - `tx.set(msaRoles/{id}, next)`
   - `tx.create(msaRoleRevisions/{id}-{revision}, {roleId,revision,previous|null,next,actorUid,reason,reauth:'password',at})`
     — immutable snapshot; `create` fails on a duplicate, so a revision is never overwritten.
   - `tx.create(msaAuthorizationEvents/{uuid}, {event:'role-created'|'role-updated'|'role-archived'|'role-restored',
     actorUid,targetRoleId:id,previous,next,reason,reauth:'password',at})`

Denials are audited outside the rolled-back transaction (ADR 2.4 last bullet, Codex BLOCKER 1): when a POST
fails the Superadmin check (§3) or the password check (§6), a separate small write creates
`msaAuthorizationEvents/{uuid} {event:'role-change-denied',cause:'not-superadmin'|'reauth-failed'|'rate-limited',actorUid,targetRoleId,at}`
(no body, no password). Denied GETs are not audited (read-only, same as the inspector).

System changes are not reverted automatically (ADR 2.8); a revert is a new save. No restore button in v1.

## 8. UI (`msa-roles.html` / `msa-roles.js`, CSS in `ui/msa-admin.css`)

- Pattern from `msa-access.js`: `resumeMsaSession`, non-Superadmin profile → denied state without data
  requests; 401/403 from the API → same denied state.
- Screen 1 "Peran": list with icon, label, "N akun", badge "Bawaan" / "Khusus" / "Migrasi" / "Diarsipkan".
  Sticky bottom bar "Buat peran". Row tap → editor.
- Screen 2 "Ubah izin peran" (hash route `#peran/<id>`, `#peran/baru`): fields Nama and Deskripsi, then
  permissions grouped by `category` with a 52×32 switch (`role="switch"`, `aria-checked`, ≥48 px row target,
  state also as text "Aktif/Nonaktif"), title = `name`, one-line meta = `hint`. Built-in/migration roles open
  read-only (switches disabled, note "Peran bawaan hanya bisa dilihat"). Archive/restore toggle for custom.
- Sticky save bar: "N izin diubah · belum disimpan" + "Simpan". Save opens a dialog: impact line from the
  server count ("Berlaku langsung untuk N akun"), Alasan (5–300), Kata sandi (`autocomplete="current-password"`),
  Simpan. The dialog also says that delegated assignments given by holders of this role can stop or start
  again when `assignments:manage` changes (`delegationValid` reads the grantor's live roles). Errors shown inline (403 password, 409 conflict with reload, 429).
- Riwayat: last revisions under the editor (date, actor name, reason, +/− counts).
- Entry point (Codex BLOCKER 2): `msa-access.mjs` profile adds `{href:'/msa-roles.html',label:'Peran'}` only when
  `ABC_MSA_ROLES=1` **and** the same absolute check as the endpoints (§3) passes, exported from
  `msa-roles.mjs` as `canManageRoles(tx,actor)`; A1 `isSuper` alone does not show the link; `msa-session.js` nav icon/group; `admin-server.mjs` static file list.
- Mockup deviations: "Mentor 24 akun" is an assignment type, not a role → not listed; "Berlaku di" is a
  grant property → not on this screen (screen 3 scope).
- Mobile-first 360 px, no horizontal overflow, WCAG AA.

## 9. Tests (fictional data only)

Unit (`tests/msa-roles.test.mjs`, in-memory Firestore fake like `tests/msa-access.test.mjs`):
- gate: flag off / non-test namespace → 503.
- read+write denied for: A1-only Superadmin, org owner, org manager, supervisor, custom role holding
  `assignments:manage`; allowed for new-model `platform-superadmin`.
- built-in id and migration role → POST 403; system id as custom → 400/403.
- `system:*`, `tags:define`, `devices:pairing:issue`, planned `inventory:*` → 400.
- wrong password → 403 and no write; limiter → 429; password absent from every stored doc.
- create (rev 1) → update (rev 2) → stale `expectedRevision` → 409; no-op → 409; duplicate label → 409.
- revision doc and `msaAuthorizationEvents` written with previous/next/reason/`reauth:'password'`.
- archive: a grant holder loses the permission through `loadSnapshot`+`evaluate`; restore brings it back.
- denied POST (not Superadmin, wrong password, rate limited) writes one `role-change-denied` event and no role/revision doc.
- provider e-mail changed or account disabled between password check and write → 403, no write.
- `base:true` doc → 403.
- removing `assignments:manage` from a custom role stops a delegated assignment given by its holder; restoring it brings it back.
- a restriction still denies a permission that the edited role grants; a staff-category holder still cannot read contacts.
- two concurrent saves with the same `expectedRevision`: one succeeds, the other 409; exactly one revision and one success audit row.
- memberCount distinct uid, revoked grants excluded, cap at 200.
- portal route: query string → 400, wrong method → 405, body over 8 KiB → 413.

Emulator (`tests/emulator/msa-roles.test.mjs`): real Auth emulator password re-entry (right/wrong),
Firestore transaction writes, live effect of a role edit on a fictional holder.

UI: `tests/ui-state-markup.test.mjs` entry for `msa-roles.js`; a 360 px browser check (list, editor,
save dialog, no horizontal overflow) with fictional accounts.

Gates: `npm.cmd run check`, `npm.cmd test`, emulator suites `msa-roles`, `msa-authz-acceptance`,
`msa-assignments`.

## 10. Files (expected)

New: `backend/msa-roles.mjs`, `msa-roles.html`, `msa-roles.js`, `tests/msa-roles.test.mjs`,
`tests/emulator/msa-roles.test.mjs`.
Changed: `backend/msa-auth.mjs` (wiring), `backend/msa-portal-session.mjs` (route),
`backend/msa-access.mjs` (export `names`/`category`, add `hints`, profile module link),
`admin-server.mjs` (static list), `msa-session.js` (nav), `ui/msa-admin.css`, `tests/ui-state-markup.test.mjs`.
Not touched: `firestore.rules` (Admin SDK path, pilot namespace only), `msa-authz.mjs` decision logic.

## 11. Not in this package (named, not built)

Grants per account and "Berlaku di" (screen 3), role order/colour/icon, duplicate role and templates,
"Anggota" base role, impact diff per account, restore-this-version button, request-id receipts
(expectedRevision already prevents double writes; a retried save returns 409 and the UI reloads).

## 12. Codex plan review (gpt-6.3-astra, read mode) — APPROVE WITH CHANGES

| Finding | Level | Change in this plan |
| --- | --- | --- |
| Denied `system:*` attempts not audited | BLOCKER | §7 denial audit outside the transaction |
| Profile link uses A1 `isSuper` | BLOCKER | §8 link uses the §3 absolute check |
| Re-check provider e-mail/status before write; 150 ms is not constant time | SHOULD | §6 re-check in transaction; delay kept as a mitigation only |
| Keep server validation, reject `base:true` | SHOULD | §5 |
| Impact incl. delegations; more tests (archive/restore, restrictions, staff, concurrency) | SHOULD | §8 dialog note, §9 tests |
| Replay → 409 without double audit | NIT | §9 concurrency test |

The review confirmed: the endpoint gate has no non-Superadmin escalation path; the scope filter is complete;
migration roles, reserved ids, restrictions and the last-Superadmin guard stay protected.

## 13. Open questions for the user

1. Custom roles fixed to organization scope in v1 (no program/location scope). OK?
2. `students:private:read` selectable in custom roles (still gated by account category staff+)? Plan: yes, marked "Sensitif".
3. Reason field required on every save (ADR 2.8 log)? Plan: yes.
