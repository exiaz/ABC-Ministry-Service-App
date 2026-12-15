# R5 — Inventaris: browse by location

Agent: Claude (Opus) · Branch: development · Base: c117b5e (R4) · Date: 2026-12-15
Status: IMPLEMENTED (partial against the mockup) · Production: NO-GO

## Summary
The user chose "Tambah API baca + UI": one new read-only API, then the location browser.

- **API:** `GET /api/stage9a/organizations/:org/inventory-stock?locationId=<id>` returns `{locationId, items:[{itemId, balance}]}`.
  - Lists only items with a positive balance at that location.
  - Reads the existing `inventoryStockPresence` pair documents and ignores transfer, count and loan markers.
  - Reads the balance from each pair's ledger.
  - Uses the same permission as reading one pair (`inventory:stock:read`, organization scope or custodian of the location).
  - More than 300 presence documents → 409.
  - No new data and no writes.
- **UI (`#stok` tab, label "Lokasi"):**
  - Root list "Semua lokasi" (roots; for a custodian, the held locations).
  - Breadcrumb at each location.
  - "Di dalam lokasi ini" (child locations) and "Barang di sini" (name, type, quantity + unit).
  - Tapping an item opens the existing detail: balance, FEFO batches, history, Catat masuk/keluar.
  - The existing location/item selectors stay as a shortcut and for recording a first receipt of an item that is not yet at the location.
- **Tabs:** order Lokasi, Barang, Transfer, Opname, Pinjam, Atur lokasi. Hash keys are unchanged (`#stok`, `#barang`, `#transfer`, `#opname`, `#pinjam`, `#lokasi`), so the R2 Beranda links still work.
- **K-R5:** the demo fixture now uses "Castle" (was "Gedung Kastil") and "Gudang Anak Panah" (was "Gudang Kastil").

## Not done (still in the mockup)
- "Aktivitas" as one tab (Transfer/Opname/Pinjam stay separate tabs).
- Expiry and overdue-loan warnings at the top, item status in the location rows (borrowed, expiring).
- Stepper −/+ for quantity, a multi-item transfer form and a per-item count form.
- Location actions in a bottom bar (out/in/move/count/borrow from inside a location).
These need more data per row (batches, loans per location) or larger form changes. Each is a follow-up package.

## Kontrak yang berubah
- New: `inventory-stock?locationId=` (read-only, above). Before this change, the same query returned 400.
- Tab labels: "Stok" → "Lokasi", "Lokasi" → "Atur lokasi"; tab ids and hash routes are unchanged.
- Tests (old → new):
  - `tests/emulator/msa-inventory-ui.mjs`: custodian tab texts `['Stok','Opname','Pinjam']` → `['Lokasi','Opname','Pinjam']`.
  - Added browse steps for the manager and the custodian.
- New test: `tests/emulator/msa-inventory-stock.test.mjs`, "location view lists positive balances only, read-only and permission-checked".

## Actual verification
- `npm.cmd run check`: pass.
- Emulator: `msa-inventory-stock.test.mjs` (4 old + 1 new) and `msa-inventory-custodian.test.mjs`: 5/5 pass.
- `npm.cmd test`: 448/448 pass.
- Emulator `msa-inventory-ui.mjs`: 3/3 pass.
  - Manager opens Castle-fixture building from the root list, sees "35 dus", opens the item and returns through the breadcrumb; no overflow at 360/768 px.
  - Custodian sees only the held location as root and "5 buah" there; no overflow at 360 px.
  - Existing FEFO, transfer, count and loan flows still pass.
- Not done: visual review in a browser (only overflow checks by the test); the demo script `msa-inventory-demo.mjs` was not run (names only).

## Serah terima
- The API change touches `backend/` (read-only). A read-only Codex review is advised.
- Next: R6 (Absensi kantor).
