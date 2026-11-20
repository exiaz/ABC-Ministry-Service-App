---
name: msa-workflow
description: Selects the Claude + Codex workflow for an MSA request (design only, small implementation, substantial change, or a sensitive auth/authorization/data change). Use at the start of MSA UI/UX or development work that touches more than one file, or when the user asks whether a Codex review is necessary.
---

# MSA workflow: Claude + Codex

Read `AGENTS.md` in the root of the active workspace as the only reference for assignment, ownership, Git, design sources/cache and handoff. Do not take rules from historical worktrees and do not copy your own policy into `CLAUDE.md`. For the UI overhaul, also read `docs/ui-overhaul/BRIEF.md`.

For automatic locks, rejection of old versions and session handoff, follow `.agents/skills/msa-coordination/SKILL.md` in the same workspace. Do not delete locks and do not run operator recovery as an agent.

## 1. Classification

1. **Design only**: exploration, mockup, critique, option comparison. The result is visual output/a proposal. Do not change app files. No Codex.
2. **Small implementation**: one file/CSS/text/simple bug with no behavior effect. Do it and run the relevant tests. No Codex.
3. **Substantial change**: many files, new logic, or a behavior change. Implement, test, then suggest `/codex:review`.
4. **Sensitive**: architecture, authentication, session, authorization, `firestore.rules`, Siswa (student) privacy, Absensi (attendance)/history. Follow the owner and the user's assignment in `AGENTS.md`; give needs outside the task to the user. If the change already exists, recommend `/codex:adversarial-review`.
5. **Audit of a Codex implementation**: read the baseline, the diff and the task report in the shared workspace; do not edit the implementation. Report findings directly while another writer is active; save a report only after the write turn is handed over.

If you are unsure between two classes, choose the lighter one; ask the user only if the risk is high.

## 2. Execution

State the classification, then follow the task cycle and handoff in `AGENTS.md`. A classification does not give permission to write while another agent is still active, and it does not extend the user's assignment. A proposal for a new design direction needs the user's choice; a change that is already assigned does not need approval again.

For design sources and tool output, use the design source table in `docs/agents/KOLABORASI.md` and the `.gitignore` rules; do not treat all of `.taste/` or `.impeccable/` as cache.

## 3. Codex triggers

- **Automatic:** none. The review gate at stop is off; do not turn it on unless requested.
- **Needs an explicit user command:** `/codex:review`, `/codex:adversarial-review [focus]`, `/codex:rescue`, `/codex:status`, `/codex:result`, `/codex:cancel`.

## 4. Reports

Use `docs/status/_TEMPLATE.md` and, for a review, `docs/reviews/_TEMPLATE.md`. Permission, reporting and handoff rules follow `AGENTS.md`.
