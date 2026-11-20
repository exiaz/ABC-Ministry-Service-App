---
name: msa-coordination
description: Diagnose active task-scoped claims, distinguish legacy workspace locks, and coordinate Claude and Codex handoffs without overwriting another session.
---

# MSA workspace coordination

Read `AGENTS.md`. The shared hook runs the lock mechanism; this skill explains how to respond to its status. It does not give permission to extend the task or to bypass the hook.

- A session is identified by the pair of agent and `session_id` from the `SessionStart` context. Do not borrow the ID of another session.
- The active hook is `.agents/hooks/collab-guard.mjs` with `.agents/hooks/coord.mjs`. Overlapping path claims in the same worktree are rejected (`SCOPE_CONFLICT`). Recognized read commands and `Read`/`Grep`/`Glob` do not take a claim; an unknown writer shell takes a temporary claim on the whole worktree.
- If there is an active claim conflict, wait until the owner finishes, or review without saving files. Do not take over, delete state, change the session ID/PID, or force a release. Do not poll at short intervals. The one-writer workspace rule still applies unless the user explicitly sets up parallel work.
- Read the latest content and diff again before you edit. The active hook does not run the observation-hash check of the old mechanism.

Run from the project root to check the correct coordination:

```powershell
node .agents/hooks/coord.mjs status
```

Output with `mode: "task-scoped"` shows `statePath`, the tasks and their scopes (`scopes`/`ephemeral`), PID, lease, and whether the mutex exists. This is the last snapshot: the status command does not create state, take the mutex, extend a lease, or clean up tasks. Cleanup runs on the next hook transaction.

`PostToolUse` and the registered failure callbacks release temporary shell claims. Claude also uses `PostToolBatch` so that claims of finished/denied tools do not stay until `Stop`. File claims stay until the task is released through a supported `Stop`/`SessionEnd`/`Interrupt`. A parent task is not released while it has child tasks. Do not leave a writer shell in the background and do not run a server that later edits sources. Before the turn ends, write a handoff report from the template.

## Automatic cleanup and conflict diagnosis

- A crashed task is cleaned up automatically on the next transaction only if the 10-minute lease has expired, the owner PID is dead, and there are no child tasks. An expired lease with a live process stays protected.
- If a tool stops or a permission is denied, let the callback finish; do not release a claim that another tool still uses.
- If an active conflict stays, report the task ID, scope, PID and lease from the status. Ask the owner to finish/stop the session and its child tools normally. If process death cannot be confirmed or the state is damaged, operator diagnosis is necessary; do not delete the coordination directory and do not use force release.

Operator recovery from the user's native terminal (not the agent shell that is blocked) is available: `node .agents/hooks/coord.mjs recover TASK_ID PID --confirm-no-writers`. Read the latest `status`, make sure that all tools and child processes (including pilot) have stopped, then use the task ID and PID from the snapshot. The command takes the mutex, rejects a live/mismatched/unverifiable PID and tasks with children, and writes an audit record. This path can release a dead owner before the lease expires; it is not a force release and not a replacement for checking child processes. Do not delete or edit state directly.

## Old state and Taste Code Desktop

- `.agents/.runtime/` and `workspace-lock.mjs status/read/recover` are the old mechanism; the active hook does not read them. The old CLI status shows `mode: "legacy"` and a pointer to the active status. A leftover old `owner` is not evidence that the workspace is busy and is not a reason to refuse a build/design.
- Do not run recovery, delete old state, or change the session ID only to make Design mode run. First check the active status and the correct hook denial.
- After hook instructions/registration change, finish or stop tools normally, then open a new session in Taste Code/Claude/Codex and review `/hooks` if supported. An old session can carry the previous instructions/registration. Do not report a Taste Code hook as active based only on the configuration file; runtime evidence is necessary.

## Limits and references

The mechanism applies to tools that go through an active/trusted hook. It is local Windows/Node coordination, not an OS file lock, app access control, a cross-machine/network-share lock, or protection against manual editors/tools that do not run the hook. Do not report active protection in a new session before the hook is reviewed through `/hooks`.

Claude uses `onFailure: block` (requires Claude Code 2.1.295+); the Codex launcher returns deny if the script fails to start/exits nonzero. Native launcher/runtime failure, a disabled hook, a timeout that kills the whole launcher, or a missing final callback still need operator handling; do not conclude that all paths in the OS are protected.

Adapted patterns, without copying code or installing packages/servers:
- [Agent Mail](https://github.com/Dicklesworthstone/mcp_agent_mail): identity, reservation and release; its reservations are advisory.
- [Agent Vault](https://github.com/ymxlx/agent-vault): one shared reference and handoff; used as a protocol reference, not a locking guarantee.
- [Parallel Feature Development](https://github.com/wshobson/agents/blob/main/plugins/agent-teams/skills/parallel-feature-development/SKILL.md): one owner per file and sequential application of shared changes; adapted to one workspace writer.
- [proper-lockfile](https://github.com/moxystudio/node-proper-lockfile): atomic directory claim and stale-takeover risk; the local implementation does not use a TTL to steal a lock.
- [Codex hooks](https://learn.chatgpt.com/docs/hooks) and [Claude hooks](https://code.claude.com/docs/en/hooks): the native lifecycle and format used.
