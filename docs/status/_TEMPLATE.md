# <Task title>

Agent: Codex | Claude · Branch: <name> · Base: development @ <hash> · Date: <YYYY-MM-DD>
Status: IMPLEMENTED | PARTIAL | BLOCKED · Production: NO-GO

Copy to `docs/status/<YYYY-MM-DD>-<agen>-<tugas>.md`. Write the report body in Indonesian; keep technical terms in English. Write only what actually occurred; keep what is tested, what is not tested, and what is assumed separate. This is a report, not a TODO list.

## Summary
One to three sentences: what changed and why.

## Changes
- `<file>`: <what and why>

## Kontrak yang berubah (mandatory, for other agents)
`id`, `name`, `data-*`, ARIA attributes, hash routes, page URLs, endpoints, or text used by test assertions: old -> new. Write "none" if there is none.

## Kebutuhan integrasi (for the integrator)
- `sw.js` cache version: bump / no
- New modules in `server.mjs`: <list> / no
- Proposed `PROJECT_STATUS.md` index line: <one line>

## Actual verification
- Commands that you actually ran and their results (pass/fail counts). Example: `npm.cmd test` 224/224.
- Not tested: <physical devices, browsers other than Chrome, screen readers, etc.>

## Risks and open questions
- ...

## Serah terima
- Task author and turn status: <active / handed over to the agent that the user names>.
- Baseline commit: <hash>; task scope/paths: <list>.
- Local changes of other tasks that are kept: <list> / none.
- Remaining work, cross-area needs, or unresolved conflicts: <list> / none.
- The receiving agent reads the status, the diff and the latest file content again, as `AGENTS.md` requires, before it starts to write.

## For the reviewer
- Requested focus: <for example authorization, Absensi integrity, UI regression at 360 px>
- Diff: `git diff <baseline-commit> -- <task-paths>`; name the untracked files that the reviewer must also read. Do not switch branches for a review.

## Answers to the review
The author fills this in after reading `docs/reviews/<file>.md` in the shared workspace.
- R1: accepted | rejected (reason) | deferred (reason). Verified in the code: yes/no.

## Commit proposal
Summary: <one line>
Description: <several lines>
