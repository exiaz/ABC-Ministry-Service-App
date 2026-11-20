# Review of <reviewed task>

Reviewer: Codex | Claude · Baseline: <hash> · Diff: `git diff <baseline-commit> -- <task-paths>` · Date: <YYYY-MM-DD>
Status file read: `docs/status/<file>.md`

Give findings directly while another writer is still active. After the write turn is handed over, save the review as `docs/reviews/<agen>-<tugas>.md` in the shared workspace without a branch switch. Do not edit the implementation under review. Follow the one-writer and handoff rules in `AGENTS.md`. Include untracked files in the review scope. Keep confirmed findings, potential risks, and unverified hypotheses separate; name what you cannot verify.

## Findings

### R1. <title>
- Severity: Critical | High | Medium | Low
- Category:
- Evidence: <file:function/line>
- Expected:
- Actual / potential failure:
- Reproduction:
- Smallest proposed correction:
- Proposed regression test:
- Confidence:

## Closing
1. Confirmed defects
2. Suspected defects requiring verification
3. Missing test coverage
4. Questions about the specification
5. Integration readiness: SIAP | SIAP DENGAN CATATAN | TIDAK SIAP

The author answers each finding in the section "Answers to the review" of its status file.
