# R4/R5 Codex review and R5 fixes

Agent: Claude (Opus) · Reviewer: Codex `gpt-6.3-astra` · Medium, read mode · Branch: development · Base: cc55f3c · Date: 2026-12-15
Status: FIXED · Production: NO-GO

## Review result
- R4 (`c117b5e`, Absensi Mentor pick and mark): no findings. Codex confirmed these points:
  - Hidden picks are pruned.
  - Picks clear before a save and on a roster reload.
  - `aria-pressed` is set and focus is kept.
  - Completed Absensi keeps the correction path.
- R5 (`74862e9`, location stock view): 3 should-fix findings, no must-fix. I checked all three against the code.

## Fixes
1. `backend/msa-inventory-stock.mjs` `atLocation`:
   - The 300 limit counted transfer, count and loan markers, so a location with fewer than 300 items could get 409.
   - It now reads presence docs in pages of 500 and keeps only pair docs. It returns 409 when there are more than 300 pairs.
2. Same function: ledger reads per item now run in parallel inside the transaction (`Promise.all`) instead of one after another. The `shortcut:` comment still names the upgrade: a balance projection.
3. `msa-inventory.js` empty states no longer imply write permission:
   - "Tambah gedung lebih dulu di tab Atur lokasi." → "Belum ada lokasi aktif yang bisa Anda lihat."
   - "Belum ada barang di lokasi ini. Pilih barang di atas untuk mencatat barang masuk." → "Belum ada barang di lokasi ini."
   - No test asserted the old text.

## Test added
`tests/emulator/msa-inventory-stock.test.mjs` (location view test):
- 300 pairs plus 3 markers return 200.
- 301 pairs return 409.

## Kontrak yang berubah
None. The 409 rule now counts pairs only. The response shape is unchanged.

## Actual verification
- `npm.cmd run check`: pass.
- `npm.cmd test`: 448/448 pass.
- Emulator `msa-inventory-stock.test.mjs`, `msa-inventory-custodian.test.mjs`, `msa-inventory-ui.mjs` (one run):
  - 7/8 pass.
  - The failure was "permissions, pair-scoped pagination and concurrent issues". It uses the item+location filter, not the changed location-only path.
  - `msa-inventory-stock.test.mjs` alone: 3 reruns, 4/4 each.
  - Conclusion: a flaky race in that test, not caused by this change. Recorded as a known flaky test.

## Follow-up: flaky race test investigation (same day)
- Test: "inventory stock HTTP: permissions, pair-scoped pagination and concurrent issues".
- Reproduction attempts, all passed:
  - Test alone: 20/20.
  - Stock + custodian files together: 6/6.
  - Under load (3 copies at once while `msa-inventory-ui.mjs` runs Chrome): 15/15.
  - Total: 41 passes after the single failure. The original failure output was not saved.
- Code read:
  - Authorization is read in the transaction with no cache. Restrictions use `validFrom:0`.
  - Idempotency uses a receipt doc read in the transaction. Revision checks use `expectedRevision` plus `tx.create` on the movement doc.
  - No deterministic cause was found. The likely cause is rare transaction contention in the Firestore emulator when two writes run at the same time.
- Change: the concurrent `[200,409]` assertion now prints both statuses and response bodies when it fails. The assertion itself is unchanged.
- The test-alone check, run 3 more times after the change: pass.
- Next step if it fails again: read the printed bodies. A 500 or 503 body points to contention handling. `[200,200]` would be a real double-write bug.
