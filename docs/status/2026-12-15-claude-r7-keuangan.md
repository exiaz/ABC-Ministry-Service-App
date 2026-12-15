# R7 — Keuangan: receipt cards and cash balance hero

Agent: Claude (Opus) · Branch: development · Base: c05befd (R6) · Date: 2026-12-15
Status: IMPLEMENTED (display only, small) · Production: NO-GO

## Summary
The finance page already had every flow of the mockup: submit, check, request info, forward, approve/reject, reconcile, petty cash with pay/replenish/count and variance approval. R7 changes only the display:
- **Receipt cards:**
  - Layout: vendor as the title, then "date · Rp total · category · n baris", then the status badge (icon + text).
  - "Kurang lengkap" receipts sort first and get a red left edge and the sentence "Pemeriksa meminta kelengkapan. Ubah nota sesuai alasan pemeriksa, lalu ajukan ulang."
- **Kas kecil:** the balance shows large on a dark card with the actions below it.

## Not changed
- API calls, `data-act` names, tabs (`#nota`, `#kas`), the follow-up counters and the cash ledger rows.
- The reviewer's note is not shown on the card. It lives only in the receipt history, and showing it would need one extra request per receipt.
- Not built from the mockup: the "Nota saya / Perlu diperiksa" sub-tabs, the line-by-line form with a running total in a bottom bar, the multi-select payout sheet, and the count form with live variance.

## Kontrak yang berubah
None. Card title text changed from "Vendor · Rp total" to "Vendor", with the total moved to the meta line. Tests match "Rp 30.000" anywhere in the panel, so they still pass.

## Actual verification
- `npm.cmd run check`: pass.
- Built-in browser, 360 px, panel markup with fictional data: no horizontal overflow; badge and buttons readable.
- `npm.cmd test`: 448/448 pass.
- Emulator `msa-finance-ui.mjs` (receipt workflow, petty cash payout and count variance across two accounts, denied state): 1/1 pass.

## Serah terima
- Next: R8 (Pelayanan), size L.
