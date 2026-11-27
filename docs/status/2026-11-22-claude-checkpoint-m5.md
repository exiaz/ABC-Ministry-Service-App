# Checkpoint 22 November 2026 — 2B selesai, mockup M5 draf 2

Agent: Claude Opus 5.5 (orchestrator) · Branch: development · HEAD: `2d30ff2` (pushed) · Stopped on user request (weekly limit).

## Done

- **2B (queue item 4) is closed and pushed:** backend `dcf273b`, UI `b0b72d4`, verification `a1d93e9`, queue note `2d30ff2`. Verified with the AUTHZ flags on: unit 428/428, `stage3 --stories` API 2/2 and Chrome 360 px 1/1, `--stage9a` API 8/8 and Chrome 1/1, plus `--partners`, `--program-pic`, `--assignments`.
- **M5 brief:** `docs/msa-plan/mockup/M5-rundown-rekap-impor.md` (section 2.1 records the user's MASTER/FIELD flow and formulas, without names from the sheet).
- **M5 mockup draft 2:** private canvas https://claude.ai/artifact/AR96tcUg6BFHqbf88j8Nus (version 3). The source files are on the canvas under `project/`; the scratchpad copy can be lost.

## User facts to keep

- **Master** is written in the team meeting. **Field** is the brief version that is shared in the team group.
- Sheet rule: "Prepare sampai" splits the items. Preparation runs from the departure time, the service runs from the service start, and the total counts only the service.
- Meeting status (Approved/Skip) is separate from the automatic check. Skip hides the item from Field.

## Next step (start here)

1. Ask the user: approve the Master/Field flow for the 2F specification, or list corrections. The question is already in the next-step box.
2. Ask for the decisions in brief section 4 (10 questions with proposed defaults). Most important: who may publish (`rundown:publish` has no role), and who may approve an item.
3. Ask which variants: recommendation B2 (meeting, wide screen) + B1 (phone); E1 + E3 (group) + E2 (service day).
4. After approval: write the 2F specification, then a Haiku scan, then Sonnet packages (backend, then UI), as in 2B. No 2F code exists; `rundown:*` is only "planned" in `backend/msa-authz.mjs`.

Other open user decisions (queue item 5): AUTHZ flags outside the pilot and the `test-` gate, dashboard/agenda for program PIC, H2 decisions, workbook questions, removal of `agent/*` worktrees. Manual tests (item 6): physical device, Safari/iOS, screen reader.

## Not verified

- On the real canvas only B (draft 1, 360 px) and B1, B2 (draft 2, 1365 px) were seen. The other draft 2 screens were measured with a shim renderer only.
- Not drawn: drag motion, inline edit in B2, 768 px, loading/error/denied states for B3, C, E3, F and H. Contrast was not measured again.
- The sheet was read only; nothing in it was changed. Observation for the user: in the Kertajaya MASTER of 13 November, Welcoming 11.00–11.15 overlaps PAW 11.00–11.10 while "sesi perlu diperiksa" shows 0 (that count does not include the preparation/start overlap). Its settings panel was not read.
- 2B: composite indexes on production Firestore are not proven; stories permissions follow the role, not the account category.

## Local changes (uncommitted)

- Mine: `docs/msa-plan/mockup/M5-rundown-rekap-impor.md` (new), `docs/status/2026-11-14-claude-grand-plan-msa.md` (row 7), this file.
- Other tasks, do not stage: `.agents/hooks/collab-guard.mjs`, `.agents/skills/no-ai-slop/SKILL.md`, `.claude/settings.json`, `docs/status/2026-11-21-claude-haiku-scan-fase1-sisa.md` (its "still open" note about the ATT-2 text is stale; ATT-2 is done in `bc2950d`).

## Kontrak yang berubah

None in this step (documents and mockup only).

## Kebutuhan integrasi

`PROJECT_STATUS.md` has no 2B entry yet. Proposed line: "2B event fields and story catalogue verified in emulator and Chrome (`a1d93e9`), `test-` scope only."

## Serah terima

No worker session is running. Proposed commit for the three files above:

**Summary:** `docs(msa): M5 rundown brief, mockup notes and checkpoint`
**Description:** Record the Master/Field flow, open questions and the next step for package 2F.
