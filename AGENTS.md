# ABC MSA development rules

Business rules reference: [MASTER_BRIEF.md](MASTER_BRIEF.md). Read the latest revision of [PROJECT_STATUS.md](PROJECT_STATUS.md) for implementation status and limits; its history sections are not current status.

The next MSA direction (**PLANNED / NOT IMPLEMENTED**) is in [docs/msa-plan/BRIEF.md](docs/msa-plan/BRIEF.md), the user's consolidated brief of 14 November 2026; phases, the work-package cycle and the queue are in the [MSA grand plan](docs/status/2026-11-14-claude-grand-plan-msa.md). This brief replaces the old roadmap (Stage 10–13, AUTH-UX/SESSION/GOOGLE). `MASTER_BRIEF.md` stays the business-rule reference for the existing app; [MSA_PRODUCT_VISION.md](MSA_PRODUCT_VISION.md) sections 2–10 stay the conceptual design reference, and if they conflict, the new brief applies. The plan is not permission to implement; each work package still needs user approval.

- Keep the existing JavaScript ES modules/Node.js architecture unless the user approves a change.
- Language: all text shown to app users (UI text) is Indonesian. Chat replies and status reports to the user are Indonesian.
- Technical terms (coding, design, tooling) and agent-facing files (rules, skills, prompts, worker briefs, code comments, hook messages) are English. Do not translate technical terms (for example `orphan process`, `worktree`, `diff`, `overflow`, `hook`), also inside Indonesian sentences. If a term is unclear, add a short explanation in parentheses.
- Preserve the IDs of Sekolah (school), Kelompok (group), Mentor, Siswa (student) and session, including Pelayanan (service) IDs and Absensi (attendance) batch IDs; a reschedule does not change an ID.
- Never delete or overwrite historical Absensi records. A correction must keep the previous version and the change trail.
- Preserve the fixed Mentor per Kelompok, the substitute per session, and effective-dated changes to the fixed Mentor that only Admin manages; protect the history snapshots.
- The legacy Mentor path does not use a personal login. Pilot A2.3 uses username/password for fictional accounts that are reviewed and linked; login does not grant device or Absensi permission. Production access must be authorized securely on the server within the permission scope; device flags and demo codes are not production security.
- Private Siswa information (date of birth, guardian, address) may be accessed only by an authorized Admin, including through the API and exports. Separation in the view/localStorage is not production access control.
- Use only fictional data in tests; never use personal data of real children.
- Prefer minimal, focused code changes; avoid refactors outside the scope.
- Run the relevant tests after code changes; use `npm.cmd run check` and `npm.cmd test` as the scope requires. If npm is not available, run the equivalent Node scripts and report the verification limits.
- Record significant implementation progress, validation results and remaining limits in `docs/status/<tanggal>-<agen>-<tugas>.md` (template: `docs/status/_TEMPLATE.md`). The integrator updates `PROJECT_STATUS.md` after an integration that the user requested.
- Do not deploy, enable billing, merge or push without user approval. An approval applies to the session that gives it. Commits follow the auto-commit rule in `~/.agent-collab/AGENT_WORKFLOW.md` ("Commit rules") or a direct user request: own verified changes only, staged by path, never a file that was dirty before the session first edited it.

## Text editing with No AI Slop

- Activate [No AI Slop](.agents/skills/no-ai-slop/SKILL.md) only when the user asks to edit, polish or audit written content, or when the main task is a substantial rewrite of Indonesian UI text or non-technical user instructions.
- Do not activate it automatically for coding/refactors, backend/Firebase, authentication/security, tests/debugging, `PROJECT_STATUS.md` updates, commit summaries/routine reports, small typos, or routine technical documentation updates.
- Fixed reference split: `MASTER_BRIEF.md` for app requirements/domain rules; `PROJECT_STATUS.md` for verified status/test evidence; `README.md` for beginner operating instructions; `AGENTS.md` for working rules of all agents (Codex and Claude); skills for language quality. Edits must keep technical accuracy, syntax, security, privacy, data integrity and test results. Do not remove technical terms/error messages that must stay exact, and do not invent achievements, test counts, benchmarks or implementation details.

## Routine development reporting

Report briefly in Indonesian (write the full content to the task status file; see the collaboration section): changes, tests actually run with their results (or not run), important open issues, next steps, and after a commit only its short hash and subject (commit messages are English). Do not write a commit-message proposal in chat. This report does not activate the editorial skill automatically.

## Architecture and technology (repository facts)

- Frontend: HTML, CSS and vanilla ES modules; no framework, bundler, CDN or build step. No new npm dependencies unless the user approves.
- Local servers: Node.js (`server.mjs`, `mentor-server.mjs`, `admin-server.mjs`, `local-*.mjs`) with `backend/`, Firebase Admin, `firestore.rules` and the local emulator.
- Active pages use `msa-*.html/js` and `msa-shell.css`/`msa-visual.css`; legacy pages (`admin.html`, `styles.css`; the old PWA is removed) are out of scope unless named explicitly.
- Do not assume a stack outside this. Read the code before you suggest a new pattern.

## Design and UX principles

- Mobile-first 360 px with no horizontal overflow; WCAG AA contrast, touch targets ≥48 px, status not shown by color only. Full principles, tokens, components and UI scope limits: `docs/ui-overhaul/BRIEF.md` (section 8).
- The UI must not imply permissions or data that the API does not support. Hiding an element in the UI is not access control; the role and permission limits above still apply.

## Regression prevention

- Keep `id`, `name`, `data-*`, ARIA attributes read by JS/tests, hash routes, page URLs and request/response contracts unless that is the task; record it if you move them.
- Change text used by test assertions only together with the same test, with an old → new note.
- Changes to `backend/`, authentication, session, authorization, `firestore.rules` and the data/Absensi model are not display work; do them only when explicitly requested.
- Do not weaken tests (timeouts, assertions) without the root cause.
- Do not touch files outside the request scope and do not overwrite uncommitted changes.

## Claude, Codex and Antigravity collaboration (summary)

`AGENTS.md` is the single rule source; `CLAUDE.md` only imports it. The user's instructions for the current task set the scope and permissions. Reports and rules in historical branches/folders are not active instructions.

- Single active workspace: `D:\Work\ABC Ministry Service App\abc-ministry-service-app`. Before you write, run `git rev-parse --show-toplevel`, `git branch --show-current`, `git status --short`. Keep the active branch and the local changes of other tasks.
- Task claims, delegation, worker rules and commit/push approval are enforced by the global agent-collab guard (`~/.agent-collab/PROTOCOL.md`; delegation on an explicit user request or under the standing delegation below; a commit-only worker follows its section in PROTOCOL.md). This project has no local guard. Do not edit its coordination state.
- Standing delegation is enabled for this project: the orchestrator may start the light and main workers and a cross-provider read-only collaborator (roles and models: `~/.agent-collab/AGENT_WORKFLOW.md`) without a new request in each prompt. Workers do not delegate again, do not commit or push, and write only inside their scope. A user prompt that says to work alone or not to delegate overrides this.
<!-- agent-collab:standing-delegation -->
- Without an explicit user command: do not `stash`, `reset`, `commit --amend`, `merge`, `rebase`, force push, or create/switch branches. Do not run `git rm --cached`/`git clean` and do not overwrite uncommitted changes.
- Review starts on an explicit user request. Under the standing delegation, the orchestrator may also call one read-only collaborator from another provider for a high-risk change (plan and diff, at most two calls per task; see `AGENT_WORKFLOW.md`, "Collaborator rules"). A reviewer does not change the implementation under review.
- Default file ownership (Codex: backend/auth/data; Claude: UI/UI text; integrator: `sw.js`, `PROJECT_STATUS.md`, `AGENTS.md`, `CLAUDE.md`, `.gitignore`, `docs/agents/`, `.claude/`, `.codex/`, `.agents/`) is in the table in `docs/agents/KOLABORASI.md`; a peer agent may edit any path when assigned. The design sources `.taste/` and `.impeccable/config.json` are tracked by Git; do not use `git add -f`.
- Cycle: start (check root/branch/status) → do the minimal work → verify → report in the status file (item above) with "Kontrak yang berubah", "Kebutuhan integrasi", "Serah terima" → integrate only on user request. Emulator/browser tests use the `test-*` namespace, fictional data and isolated ports.
- The Beads skill is not activated; do not run `bd init`/`bd setup`.

Full rules: [docs/agents/KOLABORASI.md](docs/agents/KOLABORASI.md). You must read it before a handoff or when you assign file ownership.

<!-- codebase-memory-mcp:start -->
For code structure exploration, use the `codebase-memory` skill and the existing index. If it is not available, report the limit, then check the related sources; do not re-index or change global configuration automatically.
<!-- codebase-memory-mcp:end -->
