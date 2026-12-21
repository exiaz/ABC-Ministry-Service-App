# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Users

- **Volunteer / Mentor:** Field volunteers who conduct group sessions (`Kelompok`) at schools (`Sekolah`) and partner venues, record student attendance (`Absensi`), view assigned schedules, and request equipment loans. Often on mobile phones (`360 px`) in low-connectivity or on-the-go settings.
- **Staff & Service PIC:** Operational staff who create and publish service events (`Pelayanan`), manage rundowns (Master and Field views), coordinate volunteers and invitations, maintain partner directories (`Mitra`), track inventory and FEFO stock/loans, submit purchase receipts (`Nota`), manage petty cash (`Kas kecil`), and record office attendance (`Absensi kantor`).
- **Supervisor / Manager:** Team leads who review office attendance, approve stock counts and loans, verify receipts, assign Mentors and event-scoped PICs, and oversee organization schedules without accessing technical permission internals.
- **Leadership / Advisor:** Organization leaders who review consolidated and organization-scoped reports and operational oversight views.
- **Superadmin / Developer:** Technical administrators who manage accounts, linked devices, effective-access inspection, and the hidden Role Editor (`Peran`) with password re-confirmation and audit history.

## Product Purpose

ABC Ministry Service App (MSA) is a unified, mobile-first operational web hub for **ABC Movement** and **Yayasan Anak Bintang Cemerlang**. It connects volunteers, staff, supervisors, leadership, schedules, attendance, partners, inventory, finance, and internal administration in one organization-aware application. Success means field tasks finish in a few taps on a `360 px` phone while every sensitive action remains server-authorized, auditable, and privacy-safe.

## Positioning

MSA balances two requirements that generic nonprofit tools usually trade off:
1. **Field-first speed on constrained mobile screens** (quick Mentor attendance, office check-in, inventory tracking, and receipt submission).
2. **Strict operational governance** (immutable attendance history, stable entity IDs across reschedules, server-enforced least-privilege permissions, hidden technical roles, and strict child-privacy boundaries).

It is designed primarily for ABC Movement and Yayasan Anak Bintang Cemerlang internal operations, with modular, tenant-ready organization boundaries so it can expand to other churches, foundations, nonprofits, or schools later without premature SaaS complexity.

## Operating Context

- Primary runtime: local Node.js servers (`server.mjs`, `mentor-server.mjs`, `admin-server.mjs`) backed by Firebase Auth and Firestore (currently pilot/emulator scope under `test-*` namespace; production status is NO-GO).
- Multi-organization context: one login can belong to multiple organizations (ABC Movement and Yayasan Anak Bintang Cemerlang), switching active organization scope with default-deny isolation across organizations.
- Real operational workflows include:
  - Service lifecycle (`draft` → `published` → `cancelled`, no hard delete) and rundown export to Excel workbooks (`.xlsx`) plus ICS calendar export.
  - Mentor attendance with fixed Mentor per `Kelompok`, session-level substitute overrides, effective-dated permanent Mentor changes, and versioned correction history.
  - Inventory across physical locations (e.g., `Castle`, `Gudang Anak Panah`) with ledger-based stock balances, FEFO expiry tracking, stock counts, transfers, and loans.
  - Finance with purchase receipts and petty cash ledgers where submitters cannot self-approve.
  - Office attendance with one-shot geolocation check-in/out and 30-day raw coordinate retention.
  - Manual volunteer invitation handoff via WhatsApp/email links without MSA sending automated messages.

## Capabilities and Constraints

- **Architecture:** Vanilla HTML, CSS, and ES modules on the frontend (no framework, bundler, CDN, or build step); Node.js ES modules + Firebase Admin on the backend. No new npm dependencies without user approval.
- **Language:** All user-facing UI text is in Indonesian. Technical terms and agent-facing files remain in English.
- **Data integrity:** Preserve stable IDs for `Sekolah`, `Kelompok`, `Mentor`, `Siswa`, `Pelayanan`, and `Absensi` batches across reschedules. Never delete or overwrite historical `Absensi` records; corrections append versioned history.
- **Privacy & security:** Private student data (date of birth, guardian, address) is restricted to authorized Admins across UI, API, and exports. Technical role IDs, role hierarchies, and permission flags are visible only to Superadmin. Hiding UI elements is never access control; every action is enforced server-side.
- **Testing & pilot boundaries:** Use only fictional data in tests and local pilots (`test-*` namespace); never use real children's personal data.
- **Undecided / deferred:** Production deployment, billing, cutover from legacy Mentor paths, receipt file uploads, per-unit asset tracking, and full multi-tenant SaaS provisioning remain deferred pending explicit approval.

## Brand Commitments

- **Application identity:** **ABC | Ministry Service App** (keeping **ABC Goes to School** as a program name with its existing reports and IDs).
- **Authentic assets:** Use the supplied ABC Movement logo (`assets/abc-movement-logo.png`, unmodified bytes) and self-hosted local fonts and Lucide icon sprite (`assets/icons/ui-sprite.svg`).
- **Voice:** Plain, direct Indonesian copy that states exact status, errors, and recovery steps honestly without implying permissions or backend capabilities that do not exist.
- **Design reference boundary:** The existing Pil visual system (`docs/ui-overhaul/BRIEF.md`, `ui/msa-tokens.css`, `ui/msa-components.css`) is the active visual baseline; legacy `C10` and archived prototypes (`archive/ui-prototypes/`) are historical only.

## Evidence on Hand

- Domain & business rules: `MASTER_BRIEF.md`, `docs/msa-plan/BRIEF.md`, `MSA_PRODUCT_VISION.md`
- Verified status & test evidence: `PROJECT_STATUS.md`, `docs/status/`
- Active UI implementation & gallery: `msa-*.html`, `msa-*.js`, `ui/msa-*.css`, `ui-gallery.html`
- Brand & media assets: `assets/abc-movement-logo.png`, `assets/msa-auth-documentation.png`, `assets/msa-visual-default.jpg`, `assets/icons/ui-sprite.svg`
- Absences (do not fabricate): No production user testimonials, live production analytics, real student records, or deployed public URLs exist yet.

## Product Principles

1. **Field clarity first:** Every screen prioritizes one clear primary action and fast task completion on a `360 px` phone.
2. **Honest capability boundaries:** Never display numbers, actions, or status claims that the server API does not verify or authorize.
3. **Immutable operational memory:** Attendance, stock ledgers, financial approvals, and role changes preserve history and stable IDs rather than silently overwriting truth.
4. **Role-appropriate simplicity:** Users see their jobs and actionable tasks ("Hari ini", "Perlu tindakan") while technical permission internals stay hidden behind Superadmin governance.
5. **Privacy by architecture:** Child records, partner contacts, and raw office coordinates follow strict least-privilege access and retention limits.

## Accessibility & Inclusion

- Mobile-first from `360 px` with zero horizontal overflow across `360 / 390 / 768 / 1100 / 1365 px`, avoiding nav/FAB/keyboard obscuration.
- WCAG 2.2 AA contrast (`>= 4.5:1` normal text, `>= 3:1` large text and control boundaries), dual-tone visible focus indicators across light, dark, and primary surfaces.
- Minimum `48 × 48 px` touch targets on interactive controls, persistent visible form labels, `>= 16 px` input font size (preventing iOS zoom), status never communicated by color alone (always icon + text), and full support for `prefers-reduced-motion`.
