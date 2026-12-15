# R6 — Absensi kantor: "Hari ini" card and daily history rows

Agent: Claude (Opus) · Branch: development · Base: 74862e9 (R5) · Date: 2026-12-15
Status: IMPLEMENTED (display only) · Production: NO-GO

## Summary
The office page already had every flow of the mockup: check-in/out with the privacy notice, history, leave request, correction, supervisor review, office sites and exceptions. R6 changes only the "Absensi saya" panel:
- **Hari ini:** a dark card with the date and a clear state ("Belum check-in", "Masuk 07.52", "Selesai 07.52–16.05", or the leave type). It shows the status badge (icon + text) and flags, and one 56 px main button: Check-in (primary) or Check-out (yellow). Below it: "Ajukan izin, sakit atau cuti" and "Pemberitahuan privasi".
- **Riwayat saya:** one compact row per day. Each row shows the date, the status badge, a meta line (time range or leave reason, flags, distance, exception), the correction reason and review note, and a "Koreksi" button (screen-reader text names the date).

Review, sites and exceptions panels are unchanged.

## Not changed
- API calls, `data-act` names (`step`, `leave`, `notice`, `correct`), hash tabs and privacy notice flow.
- The "Hari ini / Riwayat" sub-tabs of the mockup were not added; the two sections are on one screen.
- No map (the mockup's simple radius map needs coordinates on the client; the API returns distance only).

## Kontrak yang berubah
None. Button label "Ajukan koreksi" → "Koreksi" (with the date in screen-reader text); "Ajukan izin" → "Ajukan izin, sakit atau cuti". No test asserts these labels.

## Kebutuhan integrasi
- CSS is appended to `ui/msa-partners.css` (scoped `of-*`), because `msa-office.html` already loads it and has no own stylesheet.

## Actual verification
- `npm.cmd run check`: pass.
- `npm.cmd test`: 448/448 pass.
- Emulator `msa-office-ui.mjs` (office point, check-in with privacy notice, supervisor review, denied state): 1/1 pass.
- Built-in browser, 360 px, the panel markup with fictional data (static server): no horizontal overflow, Check-out button 60 px, badge text readable on the dark card.

## Serah terima
- Next: R7 (Keuangan).
