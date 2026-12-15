# Claude, Codex and Antigravity collaboration

> Moved in full from the former section `## Kolaborasi Claude dan Codex` of `AGENTS.md` (the summary of the mandatory rules stays in `AGENTS.md`, section "Claude and Codex collaboration (summary)"). Read this file before you delegate, do a handoff, or resolve a claim conflict. The integrator maintains this file.

`AGENTS.md` and this file are the shared rule source for all agents. Claude reads `AGENTS.md` through `CLAUDE.md`; Codex and Antigravity read it directly. Roles, models and effort come from `~/.agent-collab/AGENT_WORKFLOW.md`; do not copy model names into this file. Skills and templates refer to these rules. Reports and rules in historical branches/folders are not active instructions.

### References and assignment

- The user's instructions for the current task set the scope and permissions. The role split below gives the default responsibility. An explicit cross-area assignment does not need a new approval for changes that the user already requested.
- If a derived instruction is different, use these shared rules within the task scope. Do not copy new rules into `CLAUDE.md` and do not make a separate policy for each agent.
- `.gitignore` sets the Git behavior; the design source policy in the section below explains the list of sources to keep. If the source list changes, change both in the same task.

### Roles

- **Codex and Claude are co-developers with equal rank.** Both can write code, tests and documents. The global agent-collab guard treats both the same way. No agent is a permanent assistant or auditor of the other.
- Default areas (not authority limits): Codex for application logic, `backend/`, authentication, session, authorization, `firestore.rules`, the data and Absensi model, launchers, and the related tests; Claude for UI/UX (display, CSS, markup, UI text). Any agent can do work outside its default area when the user or the orchestrator assigns it.
- A reviewer does not change the implementation under review. The task author does the fixes, unless the user gives the fixes to another agent after a handoff.
- Keep design proposals separate from implementation. Wait for the user to choose a direction before you apply a new design. Design-only work and small UI fixes are done without automatic delegation.
- You can propose a substantial UI change for independent review, and architecture/auth/authorization/data integrity changes for adversarial review. A review starts on an explicit user request or under the collaborator rule in `AGENT_WORKFLOW.md` (high-risk only, read-only, other provider, at most two calls per task). Delegation follows the standing delegation in `AGENTS.md`. Do not enable an automatic review gate (hook).
- An agent that finds a necessary change outside its assignment records it in the status report and asks for an assignment, unless the user request already includes it. `/codex:review` and `/codex:adversarial-review` do not edit the implementation. `/codex:rescue` needs a user request and does not run at the same time as another writer.
- Verify each review finding in the code before you apply it. Answer each finding in the status report (accepted, rejected with the reason, or deferred). Use the review template for Severity, Evidence, reproduction, correction and missing coverage.

### Workspace and branch

- One active workspace for Claude and Codex (equal co-developers): `D:\Work\ABC Ministry Service App\abc-ministry-service-app`. The folders `MSA-claude`, `MSA-codex`, `MSA-codex-xlsx` and the nested worktrees are historical sources. Do not use them for new work, and do not delete or overwrite them.
- Run `git rev-parse --show-toplevel`, `git branch --show-current` and `git status --short` before you write. Make sure that the root is the active workspace. Do not overwrite local changes that belong to another task.
- Keep the active branch. Work on `development` is permitted for user tasks in this workspace. Do not create/switch branches, merge, rebase, reset or push without an explicit user command. Commits follow the auto-commit rule in `~/.agent-collab/AGENT_WORKFLOW.md` ("Commit rules") or a direct user request; a commit-only worker follows `~/.agent-collab/PROTOCOL.md`. Keep the historical branches.
- Default: one active writer on the shared workspace. This includes report writing, configuration changes made by tools, and Git operations. A second agent reads/reviews without saving files, or waits for the handoff. Exception: concurrent work on separate scopes through the global agent-collab delegation rules (`~/.agent-collab/PROTOCOL.md`). A new assignment does not give permission to overwrite a writer that is still active.
- Before a handoff, the writer gives these items in the status report: the baseline commit, the task scope/paths, the local changes that are kept, the test results and the remaining work. The receiving agent reads the current files and diff again before it edits. Do not write from a copy or from the context of an old session.
- Read the latest content before each edit. If an unknown change appears or another writer is still active, stop writing on that path and coordinate. Do not overwrite, reset, stash or delete changes to make the workspace look clean.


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

- `AGENTS.md` is the single rule source; `CLAUDE.md` only imports it. Native configuration stays in `.claude/` and `.codex/`; coordination is done by the global agent-collab guard (`~/.agent-collab/PROTOCOL.md`).
- Priority of working-style instructions: safety and user instructions first, then this `AGENTS.md` (report format, tests, language), then the global `CLAUDE.md` (karpathy as the process, caveman as the tone), and ponytail only as a heuristic for diff size. The ponytail closing line ("what was skipped and its risk") is merged into the item "important open issues" of the report.
- Read `git status --short`, `git diff` and the `docs/status/` reports before you continue another agent's task. Uncommitted changes are already visible in the same workspace. Do not treat a historical branch as active work.
- During a consolidation that the user explicitly requested, the integrator can combine cross-area paths after backup, comparison and handoff. Do not enable a hook bypass flag permanently.
- Emulator/browser tests must use the `test-*` namespace, fictional data and isolated ports. A request to validate the application gives permission to run the existing isolated runners; for anything else, coordinate with the user. Do not stop processes or take over ports that belong to another party.

### Task cycle

1. **Start:** check the root, branch, status and task scope; one active writer.
2. **Work:** keep local work and application contracts; make the minimal change that the user's assignment requires.
3. **Verify:** run the relevant tests and check the diff. Keep direct results separate from claims in historical reports.
4. **Report:** write `docs/status/<tanggal>-<agen>-<tugas>.md`, the changed contracts and the integration needs. No commit-message proposal in chat. Independent review only on request; reports in `docs/reviews/` do not need a branch switch.
5. **Integrate:** in this workspace, only on user request. Make a backup first. Do not do destructive operations or resolve unclear conflicts without approval. Update `PROJECT_STATUS.md` additively; push/merge/deploy still need explicit permission, and commits follow the auto-commit rule.

### Inter-agent contract

A status file must contain "Kontrak yang berubah", "Kebutuhan integrasi" and "Serah terima" (changed contracts, integration needs, handoff; keep these Indonesian headings verbatim). The receiving/reviewing agent reads all three before it reads the diff. In historical reports, read the heading "Kebutuhan saat merge" as integration needs, not as a merge command.

### Beads note

The Beads skill is available, but the repository has not enabled it (there is no `.beads/`). Until the user explicitly enables it, use the status reports and the handoff above. Do not run `bd init` or `bd setup`, and do not register Beads hooks. If it is enabled later, follow `.agents/skills/beads/SKILL.md` and update these shared rules in the same activation task.
