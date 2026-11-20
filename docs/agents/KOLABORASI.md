# Claude and Codex collaboration

> Moved in full from the former section `## Kolaborasi Claude dan Codex` of `AGENTS.md` (the summary of the mandatory rules stays in `AGENTS.md`, section "Claude and Codex collaboration (summary)"). Read this file before you delegate, do a handoff, or resolve a claim conflict. The integrator maintains this file.

`AGENTS.md` and this file are the shared rule source for all agents. Claude reads `AGENTS.md` through `CLAUDE.md`; Codex reads it directly. Skills and templates refer to these rules. Reports and rules in historical branches/folders are not active instructions.

### References and assignment

- The user's instructions for the current task set the scope and permissions. The role split below gives the default responsibility. An explicit cross-area assignment does not need a new approval for changes that the user already requested.
- If a derived instruction is different, use these shared rules within the task scope. Do not copy new rules into `CLAUDE.md` and do not make a separate policy for each agent.
- `.gitignore` sets the Git behavior; the design source policy in the section below explains the list of sources to keep. If the source list changes, change both in the same task.

### Roles

- **Codex and Claude are co-developers with equal rank.** Both can write code, tests and documents. The `collab-guard` hook treats both the same way (path claims per task, orchestrator grants, the same commit/push rules). No agent is a permanent assistant or auditor of the other.
- Default areas (not authority limits): Codex for application logic, `backend/`, authentication, session, authorization, `firestore.rules`, the data and Absensi model, launchers, and the related tests; Claude for UI/UX (display, CSS, markup, UI text). Any agent can do work outside its default area when the user or the orchestrator assigns it.
- A reviewer does not change the implementation under review. The task author does the fixes, unless the user gives the fixes to another agent after a handoff.
- Keep design proposals separate from implementation. Wait for the user to choose a direction before you apply a new design. Design-only work and small UI fixes are done without automatic delegation.
- You can propose a substantial UI change for independent review, and architecture/auth/authorization/data integrity changes for adversarial review. A review or a delegation starts only on an explicit user request. Do not enable an automatic review gate.
- An agent that finds a necessary change outside its assignment records it in the status report and asks for an assignment, unless the user request already includes it. `/codex:review` and `/codex:adversarial-review` do not edit the implementation. `/codex:rescue` needs a user request and does not run at the same time as another writer.
- Verify each review finding in the code before you apply it. Answer each finding in the status report (accepted, rejected with the reason, or deferred). Use the review template for Severity, Evidence, reproduction, correction and missing coverage.

### Workspace and branch

- One active workspace for Claude and Codex (equal co-developers): `D:\Work\ABC Ministry Service App\abc-ministry-service-app`. The folders `MSA-claude`, `MSA-codex`, `MSA-codex-xlsx` and the nested worktrees are historical sources. Do not use them for new work, and do not delete or overwrite them.
- Run `git rev-parse --show-toplevel`, `git branch --show-current` and `git status --short` before you write. Make sure that the root is the active workspace. Do not overwrite local changes that belong to another task.
- Keep the active branch. Work on `development` is permitted for user tasks in this workspace. Do not create/switch branches, merge, rebase, reset, commit or push without an explicit user command (commits by the commit-only worker: see the orchestrator rule below). Keep the historical branches.
- Default: one active writer on the shared workspace. This includes report writing, configuration changes made by tools, and Git operations. A second agent reads/reviews without saving files, or waits for the handoff. Exception: concurrent work on separate scopes with an orchestrator grant (item below). A new assignment does not give permission to overwrite a writer that is still active.
- Before a handoff, the writer gives these items in the status report: the baseline commit, the task scope/paths, the local changes that are kept, the test results and the remaining work. The receiving agent reads the current files and diff again before it edits. Do not write from a copy or from the context of an old session.
- Read the latest content before each edit. If an unknown change appears or another writer is still active, stop writing on that path and coordinate. Do not overwrite, reset, stash or delete changes to make the workspace look clean.
- The active hook `collab-guard.mjs` uses `coord.mjs`: path claims per task and worktree, with the native agent identity + `session_id`. Overlapping paths are rejected; recognized read commands do not take a claim. An unknown writer shell takes a temporary claim on the whole worktree. This technical capability does not give permission for parallel work outside the user's assignment.
- A non-delegated orchestrator/planner can make a new commit and a normal push of worker results after the worker is finished and has released its claim, with user approval for that operation, valid for the planner session. The hook still takes a shell claim during commit/push. Delegated workers must not commit/push, except the **commit-only worker** (Haiku or GPT-6.1 Terra, effort Low/Light, as in `AGENT_WORKFLOW.md` item 6). That worker can `git add` the paths named in the handoff and make one new commit on the active branch, only if the user has approved the commit for that session, the tests passed, and the orchestrator has reviewed the diff. It must not push, amend, merge, rebase, reset, stash, create/switch branches, or delegate again. If the staging or the diff does not match the handoff, it stops and reports. The most efficient path: a native subagent in the orchestrator session (not the bridge), which does not have delegated status in the hook. The global bridge rejects `--commit` in MSA. The local hook still allows a new `git commit` if the worker environment contains `MSA_COMMIT_WORKER=1` and the mode is not read, but `push` is still rejected. The local hook always rejects `commit --amend`, force push, deletion of remote refs, mirror/prune, merge, branch switching and history rewrites. Push accepts the common options registered in `policy.mjs`; other options are rejected. Technical permission from the hook does not replace user approval or native permissions.
- Concurrent work in the same worktree (peer sessions, for example Haiku/Sonnet workers) is permitted only with orchestrator approval: the orchestrator runs `node .agents/hooks/coord.mjs grant TASK_ID --scope path1,path2 [--hours N]` (TASK_ID from `status` or from the SCOPE_CONFLICT message; `revoke TASK_ID` to cancel). The scope must be explicit paths, must not overlap other tasks, and must not be `.`/`.git`/`.agents`/`.claude`/`.codex`. A peer with a grant can write only inside its scope through edit tools (outside the scope: `OUT_OF_SCOPE`). The peer shell and unknown shells of other tasks no longer claim the whole worktree. Writes through a shell cannot be verified, so the peer must keep inside its own scope. So that the worker does not have to ask for permission, register the grant before the worker starts: `node .agents/hooks/coord.mjs grant next --scope path1,path2 [--agent claude|codex]`. The next new native session takes it automatically when it starts (it expires after 15 minutes if no session takes it; do not register several `next` grants and then start many workers at the same time). Workers must not run `grant`. A grant stays across turns and ends at SessionEnd, at `revoke`, or when it expires (default 12 hours).
- Worker orchestration: the orchestrator runs each worker as a separate session (`start_session`, shown in the sidebar), not as a background process and not in its own session. Sequence: `grant next` for the worker scope, then `start_session` with context `fresh`, the model given by `AGENT_WORKFLOW.md`, and a short brief (scope, reference files, done criteria, report file name). Do not use context `fork` for a worker, unless the task depends on a conversation that is still short, because a fork copies the full context. The brief points to file paths; it does not copy their content. Start workers one at a time (see the `grant next` limit). Workers report to `docs/status/`; the orchestrator reviews the diff before the commit.
- Check active coordination with `node .agents/hooks/coord.mjs status`. The state is in `<git-common-dir>/msa-coord/`. `.agents/.runtime/` and `workspace-lock.mjs` are old mechanisms that are not used (do not use them as the basis for coordination).
- A non-delegated orchestrator can run `git worktree remove <path>` directly after the user approves the removal of that target. The guard checks the registration, the clean state, the ancestry to HEAD, and the tasks recorded on the target. Make sure that the native sessions and the processes in the worktree have stopped before you remove it. Keep the historical worktrees that the workspace rules protect. Do not use `--force`.
- `PostToolUse` and the registered failure callbacks release the temporary shell claim. Claude also uses `PostToolBatch` for claims of tools that finished or were rejected. The supported `Stop`/`SessionEnd`/`Interrupt` events release the task, unless it still has child tasks. Wait for tools that are still running; do not leave a background writer. Automatic crash cleanup occurs only on the next transaction, after the 10-minute lease has expired, the owner PID is dead, and there are no child tasks. The age of a claim alone is not sufficient to take it over.
Operator recovery from the user's native terminal (not the agent shell that is blocked) is available: `node .agents/hooks/coord.mjs recover TASK_ID PID --confirm-no-writers`. Read the latest `status`, make sure that all tools and child processes (including pilot) have stopped, then use the task ID and PID from the snapshot. The command takes the mutex, rejects a live/mismatched/unverifiable PID and tasks with children, and writes an audit record. This path can release a dead owner before the lease expires; it is not a force release and not a replacement for checking child processes. Do not delete or edit state directly.

- Do not edit the coordination state directly. If a conflict stays and you cannot verify that the owner session/process has stopped, wait or ask for an operator diagnosis. Do not fake an ID/PID, kill another party's process, or force a release. The hook must be active/trusted in the agent that you use; review new definitions through `/hooks`. This coordination is not an OS file lock. It does not cover tools/manual edits that bypass the hook, other machines, or network shares. Parallel work still needs a separate setup that the user approves.

### File ownership

| Path | Default owner |
|---|---|
| `backend/`, `*-server.mjs`, `local-*.mjs`, `firestore.rules`, authentication/session/authorization code, data and Absensi model, `.cmd` launchers, tests for these areas | Codex |
| `ui/`, `msa-*.css`, `docs/ui-overhaul/`, display markup in `msa-*.html`, UI text | Claude |
| `.taste/` design sources named below, `.impeccable/config.json`, visual assets and their licenses | Claude, within the task scope |
| `msa-*.js` that mixes UI and logic, `package.json`, cross-area tests | The user decides per task |
| `sw.js` (cache version), the module list in `server.mjs`, `PROJECT_STATUS.md`, `AGENTS.md`, `CLAUDE.md`, `.gitignore`, `docs/agents/`, `.claude/`, `.codex/`, `.agents/` | The integrator that the user assigns |
| `docs/status/`, `docs/reviews/` | Each agent writes its own files (the file name contains the agent name) |

The right column shows the default owner. A peer agent (Codex or Claude) can edit any path when assigned.

If a cross-area need is not yet part of the user's assignment, record the need and give it to the owner. The writer records the `sw.js`/`server.mjs` integration needs; the integrator applies them within the approved task scope.

### Design sources, cache and local configuration

| Path | Shared treatment |
|---|---|
| `.taste/assets.json`, `brand.json`, `brief.json`, `page.json`, `review.json` | Design sources/context tracked by Git; tool changes to these files still need review within the task scope |
| `.taste/app-kit/LICENSE`, `app-screens.md`, `app.css`, `charts.js` | Design references and licenses tracked by Git; keep the attribution and the license content |
| `.impeccable/config.json` | Shared design-check configuration tracked by Git; do not add exceptions only to make a check pass |
| Other files in `.taste/` and `.impeccable/`, including `hook.cache.json` | Local tool output ignored by Git; not an official report and not an agent instruction |
| `.claude/settings.local.json`, `.env`/local variants that are already ignored, `.emulator-data/`, `node_modules/`, `.claude/worktrees/` | Stay local/ignored; do not include them in a commit |

- Do not replace the full `.gitignore` with one from an old branch, and do not ignore `.taste/`/`.impeccable/` as a whole. Keep the explicit source list and the ignore rules for local configuration.
- Files that are already tracked stay sources that you must keep; an added ignore pattern does not change the tracked status. Do not run `git rm --cached` or `git clean`, delete sources/licenses, or move sources into the cache without an explicit user assignment.
- Add a new design source in these two folders through an explicit exception in `.gitignore` and an update of this table in the same task. Do not use `git add -f` to bypass the policy. The removal of a file from the source list also needs a user assignment.
- Before staging, check `git check-ignore --no-index -- <path>`: a source must not be ignored; local cache/config must be ignored. Check the staged list and `git diff --cached --check`. Do not include local tool output, credentials or changes of other tasks.

### Information sharing between agents

- `AGENTS.md` is the single rule source; `CLAUDE.md` only imports it. Native configuration stays in `.claude/` and `.codex/`; the shared hook implementation is in `.agents/hooks/`.
- Priority of working-style instructions: safety and user instructions first, then this `AGENTS.md` (report format, tests, language), then the global `CLAUDE.md` (karpathy as the process, caveman as the tone), and ponytail only as a heuristic for diff size. The ponytail closing line ("what was skipped and its risk") is merged into the item "important open issues" of the report.
- The diagnosis procedure for task claims and cleanup is shared through `.agents/skills/msa-coordination/SKILL.md`; the Claude workflow refers to the same file. No new MCP server, global skill or global configuration is installed.
- Read `git status --short`, `git diff` and the `docs/status/` reports before you continue another agent's task. Uncommitted changes are already visible in the same workspace. Do not treat a historical branch as active work.
- During a consolidation that the user explicitly requested, the integrator can combine cross-area paths after backup, comparison and handoff. Do not enable a hook bypass flag permanently.
- Emulator/browser tests must use the `test-*` namespace, fictional data and isolated ports. A request to validate the application gives permission to run the existing isolated runners; for anything else, coordinate with the user. Do not stop processes or take over ports that belong to another party.

### Task cycle

1. **Start:** check the root, branch, status and task scope; one active writer.
2. **Work:** keep local work and application contracts; make the minimal change that the user's assignment requires.
3. **Verify:** run the relevant tests and check the diff. Keep direct results separate from claims in historical reports.
4. **Report:** write `docs/status/<tanggal>-<agen>-<tugas>.md`, the changed contracts, the integration needs and the proposed Summary/Description. Independent review only on request; reports in `docs/reviews/` do not need a branch switch.
5. **Integrate:** in this workspace, only on user request. Make a backup first. Do not do destructive operations or resolve unclear conflicts without approval. Update `PROJECT_STATUS.md` additively; commit/push/merge/deploy still need explicit permission.

### Inter-agent contract

A status file must contain "Kontrak yang berubah", "Kebutuhan integrasi" and "Serah terima" (changed contracts, integration needs, handoff; keep these Indonesian headings verbatim). The receiving/reviewing agent reads all three before it reads the diff. In historical reports, read the heading "Kebutuhan saat merge" as integration needs, not as a merge command.

### Beads note

The Beads skill is available, but the repository has not enabled it (there is no `.beads/`). Until the user explicitly enables it, use the status reports and the handoff above. Do not run `bd init` or `bd setup`, and do not register Beads hooks. If it is enabled later, follow `.agents/skills/beads/SKILL.md` and update these shared rules in the same activation task.
