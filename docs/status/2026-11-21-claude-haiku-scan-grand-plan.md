# Scan grand plan MSA (read-only): queue refresh input

Agent: claude-haiku-5-5 (read-only scan worker) · Branch: development · Date: 2026-11-21 · Scope: sources only, no code run, no tests run, no edits except this report.
Baseline checked: `git log --since=2026-11-14` (HEAD `7c3848b`). Grand plan §6 last updated 14 Nov 2026.
Legend: DONE = evidence of implementation; OPEN = stated open or not started; UNKNOWN = sources do not settle it. "verified" = checked in a source read by this scan; "unverified" = taken from a report or commit message without re-check.

## 1. Queue rows in §6 (both tables)

Table 1 (Antrean eksekusi berikutnya, 14 Nov)

| # | Package | State | Evidence |
|---|---|---|---|
| 1 | 1A ADR-001 + matrix + data model | DONE (ADR approved) | ADR at `docs/msa-plan/adr/ADR-001-model-izin.md`; "Arah disetujui" in §6 table 2 row 4; PROJECT_STATUS 15 Nov "ADR-001 disetujui". verified (file exists in `docs/msa-plan/adr/`) |
| 2 | H1 feasibility research | DONE | §6 table 2 text: report `2026-11-14-claude-h1-riset-kelayakan.md`. unverified (14 Nov report, not in scan range) |
| 3 | Brief mockup M1 | DONE | `docs/msa-plan/mockup/M1-organisasi-akses-efektif.md` exists; M1 IMPLEMENTED behind `ABC_MSA_AUTHZ=1` (PROJECT_STATUS 19 Nov). verified (file), unverified (status) |
| 4 | Commit new direction docs; P4–P7 entries in PROJECT_STATUS; worktree removal list | PARTIAL / UNKNOWN | Doc commit `654a228` (15 Nov) verified in git log. P4–P7 entry added in PROJECT_STATUS 19 Nov (verified heading). Worktree cleanup (24 `agent/*`): no evidence found; commit `40bac95` only allows guarded removal. UNKNOWN |
| 5 | 1B adversarial review of ADR | DONE | `docs/reviews/2026-11-15-codex-1b-adr-001.md` cited in §6 table 2 row 4. unverified (review file not opened) |
| 6 | 1C `msa-authz` module | DONE | `190bfb8` (core + legacy adapters), `b7088ff` (fix reject secret/planned perms). verified in git log |
| 7 | 1D/1E API + UI | DONE (flag-gated) | API `c098947`, `4bad49f` (1D); UI `17e8b3f` (M1). Report `2026-11-16-codex-1de-api-organisasi-akses.md` exists (verified file). Status "IMPLEMENTED behind flag" per PROJECT_STATUS 19 Nov |
| 8 | Spec + brief mockup Phase 2 (M2–M4) | DONE | Spec `210d221`; `docs/msa-plan/SPEC-fase2.md` exists; mockups M2, M3, M4 files exist (verified) |

Table 2 (Antrean terbaru, 14 Nov)

| # | Package | State | Evidence |
|---|---|---|---|
| 1 | Owner confirms H2 decisions | OPEN (user) | §6 table 2 row 1; no user answer recorded in the sources scanned. UNKNOWN whether answered |
| 2 | Commit new direction + H1/H2/H3 | UNKNOWN | `654a228` (docs) and `04a2fb7` (H3) verified in git log; no commit for H1/H2 docs found in scan. UNKNOWN |
| 3 | H3 Codex template Sheets | DONE | `04a2fb7` (kamus `schema-sheets-v1.md`, `backend/msa-sheet-templates.mjs`, generator, xlsx multi-sheet). PROJECT_STATUS 15 Nov IMPLEMENTED. Report `2026-11-15-codex-h3-template-sheets.md` (verified file) |
| 4 | 1A ADR-001 | DONE | see table 1 row 1 |
| 5 | Brief mockup M1 | DONE | see table 1 row 3 |
| 6 | Review of H3 result (visual, formula, privacy) | UNKNOWN / PARTIAL | `2026-11-16-codex-h3-rundown-reference.md` exists; P10 H3 regression (19 Nov `2026-11-19-claude-haiku-p10-h3-regresi.md`) PARTIAL. No explicit closing of the visual review found. UNKNOWN |
| 7 | 1B review → 1C | DONE | `190bfb8`; review `docs/reviews/2026-11-15-claude-1c-msa-authz.md` cited. verified (commit) |
| 7a | 1C-M2 wire `msa-authz` to Stage 8/9 behind `ABC_MSA_AUTHZ` | DONE (flag-gated). Remainder open | `0de3bc1`, `4bad49f`. Remainders listed in §6 (`platform()`, A1, R3, step-up, Superadmin guard). Superadmin guard appears in `eb7477d` ("Superadmin absolut"). `platform()`, A1, R3, step-up: UNKNOWN |
| 7b | Mockup M1 (Claude Artifact session) | DONE | see table 1 row 3 |
| 8 | Import remainder (Pojok Ceria 2025, Mission Trip Papua) | DEFERRED | §6 says "Ditunda, keputusan pengguna". Not started |

## 2. Work done since 14 Nov not listed in §6

Grouped by package. Phase mapping per grand plan §4 and SPEC-fase2 §3.

| Package | Phase | Commit(s) | Report / status |
|---|---|---|---|
| Phase 1 M3 collection (1F) | 1 | `eb7477d` | `2026-11-16-claude-1f-integrasi.md`: IMPLEMENTED behind `ABC_MSA_AUTHZ=1` + `ABC_MSA_AUTHZ_M3=1`. verified (file) |
| Phase 1 acceptance (1G) | 1 | `7a80f1c` | `2026-11-16-claude-1g-integrasi.md`: IMPLEMENTED behind flag. verified (file) |
| 1C-M2 wire to Stage 8/9 | 1 | `0de3bc1`, `4bad49f` | flag-gated, verified in git log |
| Access event/org API & UI | 1 | `17e8b3f` (UI M1), `c098947` | see table 1 row 7 |
| Phase 2A Partner directory (API + UI) | 2 | `82a9929`, `47a30ed` brief, `ca710a7` UI | `2026-11-17-claude-2a-integrasi.md`: IMPLEMENTED behind flag. verified (file) |
| Phase 2C Assignment Manager (API + UI) | 2 | `0bcde96`, `aea18c8` brief | `2026-11-17-claude-2c-integrasi.md`: **PARTIAL** (Codex report also PARTIAL) |
| Phase 2D Mentor/PIC-program assignment ("mutasi Mentor") | 2 | `309262a`, `d88e0ab` brief | `2026-11-17-claude-2d-integrasi.md`: **PARTIAL**. NOTE naming clash: the commit log calls this "2D", while SPEC-fase2 §3 "2D" is Direktori relawan. See below |
| Phase 2 volunteer directory API (SPEC 2D) | 2 | `7523adb` (2DR) | `2026-11-18-claude-2dr-worker.md`: IMPLEMENTED (targeted tests). verified (file) |
| Phase 2E access to events by PIC program | 2 | `872f5b0`, `02edddf` brief | commit verified; no separate integrasi file opened |
| Phase 2E invitations + RSVP (manual, staff-recorded) | 2 | `401b7e3` | `2026-11-18-claude-2e-undangan-worker.md`: IMPLEMENTED. verified (file) |
| Phase 2H-b XLSX multi-tab | 2H | `04a2fb7` | covered by H3 (see table 2 row 3); PROJECT_STATUS 15 Nov |
| UI M2/M3 (Mitra, Jenis mitra, Penugasan) | UI (cross-phase) | `ca710a7`, `695e2ce`, `246f391` | PROJECT_STATUS 19 Nov IMPLEMENTED behind flags |
| UI overhaul P3c–P9 | UI | many (`a2e0e6b`, `5202388`, `215bae0`, `9c6eb3c`, `29c8c0e`, `908e885`) | PROJECT_STATUS 19–20 Nov |
| UI overhaul P10 closure | UI | `472148b` (entry), S1–S4 commits above | PROJECT_STATUS 20 Nov: IMPLEMENTED; regression PARTIAL (6/7 PASS) |
| Legacy admin retirement | cleanup | `64057fc`, `0c3efa8`, `15f4afd`, `a927335` | `2026-11-18-claude-sonnet-pensiun-admin-lama.md`: PARTIAL (server messages still mention old admin) |
| Duplicate ID / overflow fix | UI | `20a0b13` | `2026-11-18-claude-id-ganda-msa-org.md` |
| Attendance 72-student measurement (ATT-1) | UI / attendance | `695e2ce`, `1f8e0cb` | `2026-11-19-claude-sonnet-att1-absensi-72.md`: IMPLEMENTED (measure only) |
| Authz test mock + PIC display name | Phase 1 (fix) | `7c3848b` | `2026-11-20-claude-sonnet-fix-authz-pic.md`: changes described; tests NOT run by this scan. unverified |
| Templates rundown/field sheet alignment | 2H support | `1906876` | commit verified |
| Rename ABC Attendance → MSA; remove old modules | cleanup | `3bfb08d`, `0c3efa8` | commit verified |
| Agent collaboration rules/hooks | tooling (not product) | `7bc5dda`, `2cb8380`, `40bac95`, `4db0258`, `576b65c`, `227d383`, `ae171ec` | not product scope |

## 3. Open items

Verified means checked in a source read by this scan. Unverified means it is taken from a report or PROJECT_STATUS line only.

| Item | Owner | Evidence | Status |
|---|---|---|---|
| Supervisor assignment catalogue (`programId`) | Codex | PROJECT_STATUS 20 Nov "Terbuka (Codex)" | OPEN, unverified in code |
| `canChange` per group in Mentor tab M3C | Codex | PROJECT_STATUS 20 Nov | OPEN, unverified in code |
| ATT-2 "Belum diabsen" finalisation | Codex | `2026-11-17-claude-m2-m3-audit.md` line 20: finalisation is rejected while `unmarked` students exist; PROJECT_STATUS 20 Nov lists as open | OPEN (verified in audit doc) |
| CSP `img-src data:` on Mentor pages | Codex | PROJECT_STATUS 20 Nov (avoided with CSS icons) | OPEN/avoided, unverified |
| Mentor `/` probe 404 since `1658bf7` (`tests/emulator/local-demo.test.mjs`, `mentor-attendance-ui.mjs`) | Codex | PROJECT_STATUS 20 Nov | OPEN, unverified |
| `local-msa-setup` tokens/components not served | Codex | PROJECT_STATUS 20 Nov | OPEN, unverified |
| `local-account-setup` (P4d page 6) waits for UI brief | Claude/UI | PROJECT_STATUS 19–20 Nov | OPEN |
| Server log text referring to old admin (`local-demo.mjs:302`) | low priority | PROJECT_STATUS 20 Nov | OPEN |
| AUTHZ flag decision: `ABC_MSA_AUTHZ` and `ABC_MSA_AUTHZ_M3` beyond pilot | user | PROJECT_STATUS 20 Nov "Keputusan menyalakan" | OPEN (user decision) |
| Test fake without `.where` in `tests/msa-authz.test.mjs` (blocks `stage3 --assignments` with AUTHZ) | Claude | fixed by `7c3848b` per commit message and fix report | Likely CLOSED, unverified (tests not run) |
| PIC name from API (`backend/msa-calendar.mjs:26`) | Claude | `7c3848b` changes `msa-calendar.mjs` to use `picName`; read of `msa-calendar.mjs` lines 20–30 confirms calendar code uses `picName`-style resolution | Likely CLOSED, unverified (tests not run) |
| User manual tests: physical devices, Safari/iOS, screen reader | user | PROJECT_STATUS 19–20 Nov | OPEN |
| "Salin kode" button in `msa-devices` not captured in screenshot | Claude | PROJECT_STATUS 20 Nov "Celah tercatat" | OPEN |
| Flaky `msa-portal-browser` on `#admin-devices` | Claude | PROJECT_STATUS 20 Nov | OPEN (flake, not reproduced in S5) |
| Phase 1 acceptance skenario 2 (needs 2C) | Codex/Claude | grand plan §4 Fase 1; 2C is PARTIAL | OPEN |
| 2H workbook: three questions before 2G | user | grand plan §7 "Masih terbuka" | OPEN (user decision) |
| H2 decisions (year absent, Paskah program, duplicates) | user | grand plan §6 table 2 row 1 | OPEN (user), UNKNOWN if answered |
| Worktree cleanup (24 `agent/*`) and Fase 0 "selesai bila" | user approval | grand plan §4 Fase 0 | UNKNOWN |
| Production readiness gate | owner | PROJECT_STATUS: "Produksi: NO-GO" on all recent entries | OPEN (blocking) |

## 4. Next phase candidates (from the sources only)

- Phase 2 is the phase in progress. The SPEC-fase2 §5 order has **2B (Event diperluas, mockup M2)** as the next package after 2A (done). Its dependency (2A) is met. No commit for 2B was found in git log (`grep 2B` returned none). verified (SPEC §5, git log).
- Also open in Phase 2: **2F Rundown** (mockup M5, not in `docs/msa-plan/mockup/`: only M1–M4 exist). verified (directory listing). 2F is not started.
- **2G** (importer) is referenced in §4 2H text but is not in the §4 Fase 2 table. Its scope is UNKNOWN from these sources.
- **2H-b** multi-tab XLSX is covered by `04a2fb7`. 2H-c (history view + export, after 2G) is not started.
- Phase 3 (Inventaris) and Phase 4 are not started. Grand plan §6 says they wait for Phase 1.
- Phase 1 is not fully closed: its "selesai bila" needs every new module through `msa-authz`, and skenario 2 waits for 2C (PARTIAL). Phase 1 remainders are listed above.

The sources do not set priorities between 2B and the Phase 1 remainders; the orchestrator decides.

## Kontrak yang berubah

None. This scan changed no contract and no code.

## Kebutuhan integrasi

- Orchestrator: refresh grand plan §6 from table 1 and table 2 above, and §4 Fase 2 status (2A DONE, 2C/2D PARTIAL, 2E DONE, 2DR DONE).
- Resolve the naming clash of "2D" (commit log `309262a` = Mentor/PIC assignment; SPEC-fase2 2D = Direktori relawan `7523adb`). Suggest the queue use the SPEC names and note the commit label.
- Add `7c3848b` as closing of the authz test mock and PIC name (after tests are run by the owner or orchestrator).
- PROJECT_STATUS update is the integrator's task after an approved integration; this scan did not edit it.

## Verifikasi

- Read-only. No tests run, as instructed. Evidence came from file reads (grand plan, PROJECT_STATUS headings and 15–20 Nov entries, SPEC-fase2, BRIEF headings, reports listed above) and `git log --since=2026-11-14`.
- Limits: report bodies were checked by heading or status line only. Items marked unverified were not re-tested in code.

## Serah terima

- Scan complete. Only this file was written. No commit, stage, push, merge, or delegation.
- Read-only sources: AGENTS.md; grand plan §4, §6, §7; PROJECT_STATUS 15–20 Nov; git log since 14 Nov; docs/status 15–21 Nov filenames and status lines; docs/msa-plan BRIEF/SPEC headings and directory listing.
- Not touched: `.agents/hooks/collab-guard.mjs`, `.claude/settings.json` (other tasks).
