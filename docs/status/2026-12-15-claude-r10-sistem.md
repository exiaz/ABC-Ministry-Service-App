# R10 — Sistem: gap review (no code change)

Agent: Claude (Opus) · Branch: development · Base: 1a178cb (R9) · Date: 2026-12-15
Status: REVIEWED, NOT IMPLEMENTED (user decision) · Production: NO-GO

## Gap review against `mockup ui_ux/redesign/08-sistem.html`
| Mockup screen | Current app | Gap |
| --- | --- | --- |
| 1 Peran (list, member count, "Bawaan") | none | No roles API (read or write) |
| 2 Ubah izin peran (grouped switches, re-type password K5) | none | Needs a role write API with re-authentication; authorization change |
| 3 Peran per akun | `msa-access` "Akses efektif" (account → organization → decisions) | Close enough; read-only |
| 4 Pratinjau akses | `msa-access` (read-only, Superadmin) | Close enough |
| 5 Mentor tetap Kelompok (effective date, history) | `msa-assignments` | — |
| 6 Perangkat (copy code, revoke) | `msa-devices` | — |
| 7 Impor riwayat (file → preview → import) | `msa-import` | — |

## Decision
The user chose "Lewati, lanjut R11 audit" on 2026-12-15.

Screens 1–2 become a separate backend package. The work is:
- A roles read API (list, member count, built-in flag).
- A role write API with password re-entry (K5) and a revision.
- The editor UI.

The package changes authorization, so it needs its own approval and a security review (Codex) before commit.

## Kontrak yang berubah
None.

## Serah terima
- Next: R11 (final audit).
