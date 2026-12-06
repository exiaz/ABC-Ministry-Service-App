# Specification 2H-c: history recap view and XLSX export (Claude/Antigravity orchestrator)

Date: 4 December 2026 · Status: **SPECIFICATION / PLANNED**, not implemented.

Sources: grand plan §2H (`2H-c`), `docs/msa-plan/mockup/M5-rundown-rekap-impor.md` (screen G), `docs/msa-plan/schema-sheets-v1.md` (columns A:W), `docs/msa-plan/KEPUTUSAN.md`.

## 1. Scope and hard limits

- **Input:** existing `msaServiceEvents` (both live events and 2G-imported events) in namespace `test-*` behind `ABC_MSA_AUTHZ=1` and `ABC_MSA_AUTHZ_M3=1`. No second event model.
- **Access:** readable by any actor holding `events:read` at organization scope (or `program-pic` for their held programs, same `readScope` pattern as `msa-events.mjs`).
- **Contacts:** `partner_contact` is included in the JSON view ONLY when the actor holds `partner-contact:read` (for live events with `partnerContactId`; imported events never stored contacts). **XLSX export NEVER includes contacts** (column H `PIC mitra (kontak)` is always blank) and states this in the UI.
- **Blank ≠ zero:** `childrenServed: null` and `adultsServed: null` are displayed as `—` and counted separately in totals (`"Anak: 412 (dari 6 pelayanan yang tercatat; 2 belum diisi)"`).

## 2. Work packages

| Package | Content | Owner |
|---|---|---|
| 2H-c-1 | `backend/msa-recap.mjs` (`list`, `exportXlsx`), `msa-auth.mjs` + `msa-route.mjs` wiring (`/api/stage9a/organizations/:org/recap` & `/recap/export`), `tests/msa-recap.test.mjs` | Antigravity (or Codex) |
| 2H-c-2 | `msa-recap.html`, `msa-recap.js`, `ui/msa-recap.css`, `backend/msa-access.mjs` & `admin-server.mjs` wiring, `tests/msa-recap-browser.mjs` (360 px cards grouped by year, desktop table, filters, totals, `"Hasil impor"` badge, `"Ekspor XLSX"`) | Codex Sol / Antigravity |
| 2H-c-3 | Emulator HTTP + Chrome 360/768/1365 px verification (`tests/emulator/msa-recap.test.mjs`, `tests/emulator/msa-recap-ui.mjs`, `--recap` in `tests/stage3.mjs`) | Orchestrator |
