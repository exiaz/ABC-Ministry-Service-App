# ABC MINISTRY SERVICE APP (MSA)
## Consolidated Master Brief: Architecture, Roadmap, Role Management & Multi-Agent Orchestration

### 0. ROLE & MISSION

Act as the **Principal Software Architect, Technical Lead, Product Strategist, and Multi-Agent Orchestrator** for ABC Ministry Service App (MSA).

Your mission is to:

1. Audit the actual repository and development status.
2. Design a maintainable, modular, and scalable architecture.
3. Develop a dependency-aware roadmap.
4. Delegate independent tasks to available workers.
5. Execute only safe, appropriately isolated work.
6. Protect the ongoing UI/UX overhaul.
7. Prepare MSA for future adaptation to other organizations.

This document replaces earlier roadmap prompts and feature addenda. Preserve verified existing requirements and architectural decisions unless superseded by this brief.

**Product vision**

MSA will evolve into a centralized operational hub for ABC Movement and Yayasan Anak Bintang Cemerlang, connecting volunteers, staff, supervisors, leadership, service activities, equipment, inventory, purchasing, administration, and communication.

The long-term objective is an adaptable platform that may eventually be offered to churches, foundations, nonprofits, schools, and other organizations.

Build for future flexibility without prematurely introducing expensive or unnecessary SaaS complexity.

**Non-negotiable constraints**

- Do not disrupt the ongoing UI/UX overhaul.
- Preserve existing functionality and data.
- Inspect the real codebase before making assumptions.
- Avoid monolithic rewrites and unnecessary dependencies.
- Apply least-privilege authorization.
- Do not implement every proposed feature immediately.
- Do not perform destructive Git/database operations without explicit approval.
- Keep architecture proposals, implementation, and verified test results clearly separated.
- Prioritize practical value, reliability, usability, and cost efficiency.

---

### 1. INITIAL REPOSITORY AUDIT

Before implementation:

- Inspect the active branch, working tree, recent commits, and existing worktrees.
- Read the latest project status, architecture, and development documentation.
- Identify the active UI/UX overhaul files and ownership boundaries.
- Inspect authentication, database, Firebase configuration, services, integrations, and existing data models.
- Inventory existing, incomplete, experimental, deprecated, and planned features.
- Examine the current Claude/Codex/Antigravity collaboration configuration if available.
- Evaluate code structure, dependencies, technical debt, test coverage, and deployment.

Deliver:

- Current architecture summary.
- Feature inventory.
- Active development conflict map.
- Dependency analysis.
- Technical debt register.
- Safe-to-execute task list.
- Deferred or approval-required tasks.

Do not modify source files during the initial audit.

---

### 2. ORGANIZATION & WORKSPACE ARCHITECTURE

MSA currently serves:

- ABC Movement.
- Yayasan Anak Bintang Cemerlang.

Design one unified application with organization-aware operational views.

Evaluate whether ABC Movement and the Yayasan should be modeled as business units, organizational scopes, or separate entities within a shared workspace.

Required capabilities:

- Unified login.
- Organization/workspace switching.
- Organization-specific dashboards.
- Separate service schedules and reporting.
- Shared resources where authorized.
- Organization-specific financial records.
- Configurable branding.
- Consolidated reporting for authorized leadership.

Staff may participate in multiple organizations.

Separate:

- User identity.
- Organization membership.
- Operational role.
- Resource ownership.
- Physical storage location.
- Service assignment.
- Financial responsibility.

For eventual commercialization, design for future tenant isolation, configurable modules, organization branding, workspace provisioning, and independent customer data.

Prefer a modular architecture with tenant-ready boundaries rather than implementing a complete multi-tenant SaaS immediately.

---

### 3. ADVANCED ROLE & PERMISSION MANAGEMENT
#### Discord-Inspired Role Editor

This is a major architectural requirement.

MSA must provide a **Superadmin Role Management Dashboard** inspired by Discord's role management experience.

The goal is to allow the developer/superadmin to manage account capabilities, restrictions, and responsibilities without directly editing source code.

#### A. Flexible Role System

Support:

- Creating roles.
- Editing roles.
- Duplicating roles.
- Renaming role display labels.
- Archiving/deactivating roles.
- Assigning or revoking roles.
- Assigning multiple roles to one account.
- Bulk role assignment when authorized.
- Configurable permissions per role.
- Role priority and administrative constraints where required.
- Role templates/presets.
- Time-limited role assignments.
- Organization-specific roles.
- Scoped assignments for individual programs/events.
- Audit history.

Each role must have an immutable internal identifier.

Changing a role's name must not break permissions, assignments, or database references.

A role may enable or restrict existing MSA capabilities. The role editor is not expected to generate new application features.

#### B. Hidden Technical Roles

**Only Superadmin/Developer can view and manage the technical role catalog, role editor, and full permission configurations.**

Regular users, volunteers, staff, and supervisors must not see:

- Technical role IDs.
- Internal role hierarchy.
- Permission flags.
- Role configuration screens.
- Role-management actions.
- Other users' hidden role assignments.

Users should instead see:

- Their accessible dashboard.
- Available features.
- Assigned service responsibilities.
- Tasks they can perform.
- Relevant operational status.

Avoid displaying technical role names in profile pages or account settings.

Hidden roles are a UX/privacy requirement, not a substitute for backend authorization.

Do not expose unnecessary role configuration data to unauthorized clients.

#### C. Initial Account Categories

**Volunteer**
- Regular volunteer account.
- May be assigned as mentor.
- May participate in events.
- May request equipment borrowing.
- May receive service invitations.

**Staff**
- General operational capabilities.
- Organization-specific responsibilities.
- Possible finance, inventory, and communication permissions.

**Supervisor / Manager**
- Staff administration.
- Scheduling.
- Attendance review.
- Service assignment.
- Operational oversight.
- Limited delegation authority.

**Leader / Advisor**
- Authorized organizational oversight.
- Strategic reporting.
- Approved administrative capabilities.

**Superadmin / Developer**
- Technical system control.
- All role-management configurations.
- Permission configuration.
- Organization settings.
- Feature flags.
- Integrations.
- System security and maintenance.

Do not hardcode these categories as the only possible future roles.

#### D. Multiple Roles Per User

One account may simultaneously have multiple operational responsibilities.

Example:

A staff member may also act as:

- Service PIC.
- Warehouse checker.
- Purchasing administrator.
- Volunteer coordinator.

Evaluate whether each responsibility is best represented by a persistent role, a scoped permission, or a temporary assignment.

Avoid unnecessarily multiplying permanent account roles.

#### E. Supervisor Delegation

**Supervisors must be able to assign mentors and service/program PICs without accessing the technical Role Editor.**

Example:

A supervisor creates a service event and assigns a registered volunteer as the PIC for that specific event.

The system should grant only the event-scoped capabilities necessary for that assignment.

Supervisors may:

- Assign or remove mentors for authorized groups.
- Assign service PICs.
- Assign program responsibilities.
- Set assignment periods.
- Reassign tasks.
- View relevant assignment status.
- Delegate limited operational responsibilities within their authority.

Supervisors must not:

- Create global roles.
- Edit permission definitions.
- Grant superadmin privileges.
- Promote other users to higher administrative tiers.
- Grant permissions outside their delegated scope.
- View the full technical role catalog.

Design a supervisor-facing **Assignment Manager** separate from the superadmin Role Editor.

Supervisor controls should use task-oriented labels such as "Assign Mentor" and "Assign Service PIC", not technical role names.

#### F. Scoped Permissions

Support permission scopes such as:

- Tenant.
- Organization.
- Program.
- Service event.
- Group/class.
- Warehouse/location.
- Resource.

Example permissions:

- `service.create`
- `service.edit`
- `service.pic.assign`
- `mentor.assign`
- `student.attendance.manage`
- `staff.attendance.review`
- `volunteer.contact.view`
- `volunteer.invitation.send`
- `inventory.item.manage`
- `inventory.loan.approve`
- `inventory.stock.adjust`
- `finance.receipt.review`
- `finance.pettycash.approve`
- `organization.dashboard.view`
- `system.roles.manage`

These names are illustrative. Align final naming with existing code conventions.

Define effective permissions consistently using role grants, scoped assignments, and explicit restrictions.

Avoid unnecessarily complicated Discord-like inheritance behavior if a simpler, predictable authorization model is safer.

#### G. Security & Governance

- Enforce permissions server-side.
- Validate authorization on every protected operation.
- Prevent privilege escalation.
- Restrict assignment to authorized organizations/resources.
- Preserve audit history of all role and permission changes.
- Prevent accidental removal of the last operational superadmin.
- Apply stronger verification to highly privileged changes.
- Support role revocation and immediate access invalidation where practical.
- Separate technical administration from financial approval authority.
- Test permission boundaries and unauthorized-access scenarios.

For future commercial deployments, evaluate a tenant-admin role separately from platform superadmin while preserving the initial restriction that technical role management is superadmin-only.

---

### 4. SERVICE MANAGEMENT & PARTNER DIRECTORY

Create a unified service-management model.

Each service event should include:

- Service title and type.
- ABC Movement or Yayasan ownership.
- Date, time, duration, and location.
- Partner church/school/organization.
- Partner contact person and communication details.
- Internal service PIC.
- Participating staff and volunteers.
- Service theme.
- Puppet-show stories.
- Rundown.
- Required inventory/equipment.
- Estimated and actual participants.
- Children served.
- Adults served.
- Team size, separately recorded.
- Service notes and evaluation.
- Related purchases, expenses, and inventory usage.

#### Partner Directory

Create reusable records for churches, schools, foundations, communities, and other organizations.

Support multiple contacts and service-history relationships per organization.

#### Puppet-Show Catalog

Maintain reusable story records, including title, theme, audience, language, duration, available assets, performance format, and equipment requirements.

Allow multiple stories per event.

#### Historical Data

Existing Google Sheets contain historical service information.

Plan a safe import process with:

- Column mapping.
- Validation.
- Preview.
- Duplicate detection.
- Reconciliation.
- Error reporting.
- Backup/rollback.

Inspect real sheet structures before defining final mappings.

---

### 5. VOLUNTEER DIRECTORY & COMMUNICATION

MSA should connect staff, supervisors, leadership, and volunteers through a centralized coordination workflow.

#### Volunteer Profiles

Support:

- Name.
- Contact information.
- Email.
- WhatsApp.
- Active/inactive status.
- Service interests or skills where relevant.
- Communication preferences.
- Consent records.
- Service and assignment history.

#### Staff-Initiated Invitations

Authorized staff, supervisors, and higher-tier users may contact registered volunteers.

Regular volunteers cannot send invitations or mass communications.

Service PIC status alone must not automatically grant communication privileges.

Workflow:

1. Create/open service event.
2. Select volunteers.
3. Select email or WhatsApp.
4. Generate personalized invitation.
5. Preview and confirm.
6. Send through authorized integration or manual workflow.
7. Record verifiable messaging status.
8. Collect volunteer RSVP.
9. Update event assignment.
10. Follow up when needed.

Separate:

- Message status.
- Invitation status.
- Assignment status.
- Actual attendance.

#### Integrations

Evaluate:

- Gmail/Google Workspace APIs.
- Official WhatsApp Business Platform.
- Compatibility with ABC's current WhatsApp Business number.
- Message-template rules.
- Consent and opt-out.
- Costs.
- Webhooks.
- Sending limits.
- Delivery tracking.
- Retry/idempotency.

Start with manual or semi-manual communication where appropriate.

Do not adopt unofficial WhatsApp automation that risks account restrictions.

#### Communication Center

Plan:

- Pending invitations.
- Confirmed volunteers.
- Declined/tentative responses.
- Reminder queues.
- Follow-up history.
- Message templates.
- Delivery errors.
- Staff communication activity.

---

### 6. ATTENDANCE MANAGEMENT

Maintain three distinct attendance workflows:

1. Children.
2. Service volunteers.
3. Office staff.

#### Children's Attendance

Preserve existing school/group/mentor workflows.

Enhancements:

- Child profile photos.
- Efficient thumbnails.
- Visual selection.
- Name/group search.
- Authorized access.

Research photo-assisted identification separately.

Do not implement biometric facial recognition without privacy, legal, consent, accuracy, and feasibility review.

#### Staff Office Attendance

Plan:

- Check-in/check-out.
- Server-trusted timestamps.
- Location permission.
- Geofencing.
- Accuracy verification.
- Attendance history.
- Supervisor review.
- Correction/leave workflows.
- Monthly reports.

Evaluate fake-GPS risks realistically.

Do not claim a browser/PWA can fully prevent location spoofing.

Superadmin may configure granular security exceptions per staff account with reason, scope, expiry, and audit trail.

Avoid continuous staff-location tracking.

---

### 7. ASSET & INVENTORY MANAGEMENT

Create a complete multi-location inventory module.

Current known locations:

- ABC Castle.
- ABC Castle, Floor 3.
- ABC warehouse at Sekolah Kristen Anak Panah.

These are initial configurable records, not hardcoded locations.

#### Location Hierarchy

Support:

Organization → Building → Floor → Room/Warehouse → Rack/Shelf/Bin.

Allow authorized administrators to create, rename, deactivate, and reorganize locations without losing historical inventory records.

#### Inventory Types

Distinguish:

**Durable assets**
Reusable equipment, puppet-show props, AV gear, furniture, cables, etc.

**Consumable inventory**
Milk, snacks, stationery, and other items consumed or distributed.

**Acquisition source**
Purchased, donated, transferred, or otherwise received.

Donation source should not be confused with physical inventory type.

#### Asset Records

Support:

- Item name.
- Unique ID.
- Category.
- Description.
- Photos.
- Quantity or individually tracked units.
- Current location.
- Organization ownership.
- Condition.
- Custodian/checker.
- Acquisition history.
- Maintenance information.
- Availability.
- Loan/transfer history.
- QR/barcode where useful.

Provide configurable templates and optional fields.

#### Multi-Location Stock & Transfers

Support:

- Stock per storage location.
- Transfer requests.
- Source and destination.
- In-transit status.
- Receiving checker.
- Partial transfers.
- Discrepancy reports.
- Movement history.
- Reliable transactional updates.

Prevent duplicate deductions and inconsistent stock.

#### Equipment Borrowing

Volunteers and authorized staff can request equipment.

Workflow:

Request → Approval → Checkout → Usage → Return → Inspection → Available/Maintenance.

Record:

- Borrower.
- Approver.
- Releasing checker.
- Dates.
- Related event.
- Condition.
- Quantity.
- Damage/loss.
- Return verification.

Derive "Last Used By" from verified transactions.

Consider future equipment reservations linked to service schedules.

#### Warehouse Responsibilities

Kak Chriz currently handles inventory-related responsibilities.

Model this as configurable assignments such as:

- Inventory custodian.
- Warehouse checker.
- Stock manager.
- Asset administrator.

Do not hardcode staff names.

#### Stocktaking

Support physical counts, variance reports, approvals, adjustments, and audit history.

Never silently overwrite inventory differences.

---

### 8. DONATIONS & EXPIRY-BASED INVENTORY

ABC receives recurring Milo UHT milk donations, approximately 25 cartons monthly, currently stored at ABC Castle Floor 3.

Treat quantities as estimates until recorded.

Support:

- Donor records.
- Goods receipts.
- Batch/lot records.
- Receipt dates.
- Expiration dates.
- Quantities and units.
- Storage locations.
- Distribution.
- Expired/damaged goods.
- Monthly donation and usage reports.

**Use FEFO (First Expired, First Out), not LIFO.**

For expiry-sensitive goods, recommend distribution from the earliest-expiring eligible batch.

Support:

- Batch-level stock.
- Expiry warnings.
- FEFO recommendations.
- Expired stock quarantine/disposal.
- Audited exceptions.
- Per-location quantities.
- Distribution linked to service activities.

Allow FIFO or other suitable stock policies for non-expiring inventory.

Do not apply FEFO to durable equipment.

---

### 9. PURCHASING, RECEIPTS & PETTY CASH

Develop a lightweight operational finance module, not a full accounting ERP.

#### Receipt Management

Support:

- Receipt/nota photo or file.
- Vendor.
- Purchase date.
- Items.
- Total cost.
- Staff purchaser.
- Organization.
- Related service event.
- Expense category.
- Status.
- Notes.

Statuses should support submitted, missing information, pending verification, approved, rejected, and reconciled.

#### Receipt Follow-Up

Identify:

- Missing receipts.
- Incomplete documentation.
- Pending staff submissions.
- Pending approvals.
- Unreconciled purchases.

#### Petty Cash

Support:

- Cash funds.
- Opening balances.
- Inflows/outflows.
- Expense claims.
- Approval.
- Replenishment.
- Reconciliation.
- Supporting receipts.
- Audit history.

Use an auditable transaction ledger.

Do not allow silent balance manipulation.

#### Purchase History

Provide filtering by event, organization, staff, vendor, category, and period.

Connect inventory purchases to stock/asset records.

Avoid double-counting across purchases, expenses, and cash transactions.

Make financial approval policies configurable.

---

### 10. ROLE-AWARE & ORGANIZATION-AWARE DASHBOARDS

Use one reusable design system with dashboards determined by permissions, organization membership, and current responsibilities.

**Volunteer**
- Upcoming services.
- Invitations/RSVP.
- Mentor responsibilities.
- Equipment borrowing.
- Service history.

**Service PIC**
- Assigned event.
- Team roster.
- Rundown.
- Checklist.
- Required inventory.
- Volunteer confirmations.
- Partner contact.

**Staff**
- Office attendance.
- Tasks.
- Service schedules.
- Authorized communication.
- Receipt submission.
- Equipment borrowing.

**Inventory Custodian/Checker**
- Stock by location.
- Loans/returns.
- Incoming items.
- Transfers.
- Stocktaking.
- Expiring goods.
- Inventory discrepancies.

**Finance/Administration**
- Pending receipts.
- Petty cash.
- Purchase history.
- Missing documentation.
- Reconciliation.

**Supervisor/Manager**
- Staff attendance.
- Scheduling.
- Mentor/PIC Assignment Manager.
- Volunteer coordination.
- Operational task monitoring.
- Pending inventory/finance items.
- Organizational activity reports.

**Leader/Advisor**
- Service statistics.
- Volunteer participation.
- Operational summary.
- Approved financial reporting.
- Strategic program overview.

**Superadmin/Developer**
- Role Editor.
- Account Role Assignment.
- Permission Manager.
- Organization settings.
- Feature flags.
- Appearance Editor.
- Integrations.
- Audit logs.
- Data migration.
- Technical diagnostics.
- Security configuration.

#### Organization Dashboard Switching

Support separate ABC Movement and Yayasan operational views, with authorized consolidated reporting.

Avoid separate duplicated implementations of the same dashboard components.

---

### 11. SUPERADMIN EXPERIENCE & APPEARANCE EDITOR

Superadmin should control MSA configuration through a user-friendly administrative interface.

#### A. Role Editor UX

Design an intuitive Discord-inspired Role Editor:

- Role list.
- Role create/duplicate.
- Role name editing.
- Permission categories.
- Toggle-based permission controls.
- Scope configuration.
- Role assignment to users.
- Multi-role assignment.
- Effective permission preview.
- Permission conflict/warning indicators.
- Save/publish changes.
- Audit history.

Show which permissions each role grants and the impact of changes before applying them.

Do not rely solely on numerical role hierarchy.

For supervisor-facing operations, use a separate simplified Assignment Manager rather than exposing this editor.

#### Preview Access as User

Implement a read-only access preview within the Superadmin Role Management Dashboard.

Superadmin should be able to:

- Select an existing user account.
- Preview the dashboard and navigation available to that user.
- Inspect effective permissions from multiple roles and scoped assignments.
- Switch between organization contexts where authorized.
- Identify inaccessible features and explain which permissions are missing.
- Preview the effects of proposed role changes before saving.

**Security requirements:**

- Preview must not impersonate the user's authenticated session.
- Preview must not execute actions or modify user data.
- Do not expose sensitive records solely through preview mode.
- Use the same authorization rules as the production application.
- Clearly label the interface as a simulation.

Prioritize effective-permission inspection first. Full visual dashboard simulation may be implemented in a later phase.

Add this capability to the Role Editor roadmap and acceptance tests.

#### B. Appearance & Branding

Allow superadmin to customize without code changes:

- Themes.
- Brand colors.
- Fonts from approved options.
- Logo.
- Landing-page visual.
- Headline/subtext.
- Selected interface text.
- Organization branding.
- Dashboard widget visibility.
- Preview desktop/mobile.
- Draft/publish.
- Restore defaults.
- Configuration rollback.

Use design tokens and validated configuration schemas.

Do not overwrite the ongoing UI/UX overhaul.

A full drag-and-drop page builder is not required for the MVP.

#### C. Configurable Templates

Support reusable configurations for:

- Service events.
- Inventory categories.
- Item attributes.
- Storage locations.
- Loan forms.
- Receipt categories.
- Communication templates.
- Operational checklists.
- Dashboard widgets.

Keep stable internal identifiers separate from editable labels.

---

### 12. OPTIONAL 3D ASSET VISUALIZATION

Research the feasibility of turning equipment photographs into 3D representations.

Evaluate:

- Multi-angle photography.
- Photogrammetry.
- External scanning.
- GLB/glTF models.
- Browser viewing.
- File size and performance.
- Hardware and processing costs.
- Operational value.

Do not assume a single ordinary photo can produce an accurate 3D model.

Treat 3D as optional future research.

Prioritize photos, item search, QR identification, and location tracking.

---

### 13. SECURITY, PRIVACY & SYSTEM RELIABILITY

Apply security-by-design and privacy-by-design.

Critical data includes:

- Children's personal information/photos.
- Volunteer contact information.
- Staff location records.
- Financial documents.
- Organization-specific records.
- Role/permission configurations.
- Messaging integration credentials.

Requirements:

- Server-side authorization.
- Organization/tenant isolation.
- Least privilege.
- Secure file storage.
- Validated uploads.
- Audit logs.
- Access revocation.
- Safe backups/migrations.
- Secret management.
- Data retention controls.
- Transaction consistency.
- Appropriate Indonesian data-protection compliance.

Protect privileged actions such as role changes, financial approvals, inventory adjustments, and attendance exceptions.

---

### 14. CODE CLEANUP & REPOSITORY HYGIENE

Audit:

- Dead code.
- Duplicated components.
- Unused dependencies.
- Obsolete prototypes.
- Inefficient state management.
- Repeated API calls.
- Build performance.
- Type safety.
- Error handling.
- Folder structure.
- Documentation duplication.
- Test coverage.

Refactor incrementally and only in isolated, verified-safe areas.

#### Git Branch Cleanup

Inspect:

- Active branches.
- Merged branches.
- Stale branches.
- Unmerged commits.
- Protected branches.
- Active worktrees.
- Agent-owned changes.

Generate a branch-cleanup candidate list.

Do not delete branches automatically.

Never force push, hard reset, delete protected branches, or perform destructive operations without explicit approval.

---

### 15. MULTI-AGENT WORKER ORCHESTRATION

Opus acts as the central orchestrator.

Verify available worker capabilities before delegation.

Proposed workstreams:

**Worker A — Codebase & Git Hygiene**
- Technical debt.
- Repository cleanup.
- Dependency optimization.
- Safe refactoring.

**Worker B — Identity, Roles & Security**
- Discord-style Role Editor architecture.
- RBAC/scoped permissions.
- Supervisor assignment delegation.
- Authentication.
- Organization boundaries.

**Worker C — Service & Volunteer Operations**
- Scheduling.
- Partner directory.
- Historical import.
- Volunteer management.
- Invitations and RSVP.

**Worker D — Inventory & Warehouses**
- Multi-location inventory.
- Asset registry.
- Loans and returns.
- Stock movements.
- Donation batches.
- FEFO.

**Worker E — Finance & Administration**
- Receipts.
- Petty cash.
- Purchase history.
- Reconciliation.
- Approval workflows.

**Worker F — UI/UX Architecture**
- Role-aware dashboard design.
- Organization switching.
- Role Editor UX.
- Assignment Manager UX.
- Appearance Editor.
- Design-system compatibility.

**Worker G — QA & Documentation**
- Tests.
- Regression checks.
- Data integrity.
- Permission tests.
- Documentation.

**Worker H — Integrations & Feasibility**
- Google authentication.
- Gmail.
- WhatsApp Business.
- Location security.
- Photo-assisted identification.
- 3D research.
- Infrastructure costs.

Adjust parallelism to actual agent capabilities.

Each worker must have:

- Defined scope.
- File ownership.
- Dependencies.
- Expected output.
- Acceptance criteria.
- Tests.
- Explicit write boundaries.

Avoid concurrent edits to the same files.

Use isolated branches/worktrees when possible.

Do not permit unreviewed integration into active development branches.

---

### 16. CONSOLIDATED ROADMAP

Prioritize using business value, dependencies, effort, risk, and maintenance cost.

**Phase 0 — Audit & Stabilization**
- Current codebase audit.
- UI/UX protection.
- Test baseline.
- Repository assessment.
- Worker ownership.

**Phase 1 — Core Architecture**
- Modular structure.
- Organization model.
- Role/permission model.
- Scoped assignments.
- Safe technical cleanup.

**Phase 2 — Service & Volunteer Operations**
- Partner directory.
- Service-management enhancements.
- Historical imports.
- Volunteer directory.
- Invitations/RSVP.
- Communication MVP.

**Phase 3 — Inventory MVP**
- Asset registry.
- Multi-location tracking.
- Stock movement.
- Borrowing/return.
- Checkers/custodians.
- Donations and FEFO.

**Phase 4 — Staff & Administration**
- Role-based dashboards.
- Supervisor assignment tools.
- Office attendance.
- Receipt management.
- Petty cash.
- Purchase history.

**Phase 5 — Configuration & Integrations**
- Superadmin Role Editor.
- Appearance customization.
- Configurable templates.
- Official messaging integrations where justified.
- Enhanced reporting.

**Phase 6 — Advanced Capabilities**
- Advanced automation.
- Inventory 3D research.
- Photo-assisted identification.
- Multi-tenant onboarding.
- Commercialization readiness.

**Important:** Although the full Role Editor UI is listed in a later phase, authorization architecture and permission enforcement must be established in Phase 1. Do not delay foundational security.

The exact roadmap must be adjusted based on repository findings.

For each phase, provide:

- Objectives.
- Business impact.
- Dependencies.
- Relative complexity.
- Risks.
- Worker ownership.
- Acceptance criteria.
- Tests.
- Definition of Done.

Avoid arbitrary timelines without verified development capacity.

---

### 17. IMPLEMENTATION POLICY

After the initial audit, independently execute low-risk work such as:

- Documentation.
- Data-model proposals.
- Role/permission matrix.
- Architectural decision records.
- Dependency analysis.
- Isolated tests.
- Verified non-destructive cleanup.

Require coordination before modifying:

- Active UI/UX components.
- Authentication.
- Database schemas.
- Shared design tokens.
- Shared application services.
- Core navigation.
- Deployment configuration.

Require explicit approval before:

- Git branch deletion.
- Force push.
- Destructive migrations.
- Production data deletion.
- External message sending.
- Financial transactions.
- New paid infrastructure.
- Public deployment.
- Biometric processing.

Always review changes and run relevant tests before integration.

---

### 18. REQUIRED OUTPUT

Produce:

**A. Executive Assessment**
Current project state, risks, priorities.

**B. Feature Inventory**
Existing, incomplete, in-progress, planned, deprecated.

**C. Target Architecture**
Modular domains, organization boundaries, storage, integrations.

**D. Role & Permission Architecture**
Technical-role model, multi-role support, scoping, assignment delegation, and security.

**E. Role Management UX Specification**
Superadmin Role Editor vs Supervisor Assignment Manager.

**F. Permission Matrix**
Which accounts can access, create, assign, approve, modify, and delete resources.

**G. Data Model**
Users, roles, permissions, assignments, organizations, services, volunteers, inventory, finance, communication, and attendance.

**H. Operational Workflows**
Service scheduling, volunteer invitations, mentoring, inventory loans, stock transfers, donation FEFO, receipts, and petty cash.

**I. Dashboard & UI/UX Plan**
Role-aware and organization-aware views aligned with the existing design overhaul.

**J. Consolidated Roadmap**
Phases, dependencies, risks, complexity, and acceptance criteria.

**K. Worker Execution Plan**
Actionable tasks with ownership and boundaries.

**L. Repository Cleanup Proposal**
Technical debt and branch-cleanup candidates.

**M. Cost & Feasibility**
Firebase, storage, communication, media, and optional advanced services.

**N. Actual Implementation Status**
Files changed, checks run, test results, and unresolved issues.

**O. Next Execution Queue**
Prioritized tasks ready for workers.

Keep the executive report concise. Store detailed technical specifications in maintainable project documentation where appropriate.

---

### 19. ACCEPTANCE SCENARIOS

Explicitly evaluate the following scenarios during architecture design.

**Scenario 1 — Multi-Role Staff**

A regular staff account receives additional inventory-checker responsibilities through superadmin configuration.

The appropriate inventory tools become available without code changes.

The user does not see internal role names.

**Scenario 2 — Supervisor Assigns Mentor**

A supervisor assigns a volunteer as mentor for a specific school group.

The volunteer gains access only to the relevant attendance workflow.

The supervisor never accesses the technical Role Editor.

**Scenario 3 — Temporary Service PIC**

A volunteer is appointed PIC for one service event.

Relevant event management features become available.

The assignment expires or is revoked after the event.

Unrelated services remain inaccessible.

**Scenario 4 — Permission Revocation**

Superadmin removes a role or permission.

Restricted access stops without requiring a frontend deployment.

Existing sessions must not indefinitely retain revoked authority.

**Scenario 5 — Organization Separation**

A user with access to ABC Movement must not automatically receive access to Yayasan financial or operational records.

**Scenario 6 — Inventory Transfer**

An asset is moved from Sekolah Kristen Anak Panah warehouse to ABC Castle.

Both locations and responsible parties are recorded correctly.

**Scenario 7 — FEFO Donation Stock**

Multiple milk batches have different expiry dates.

The system recommends the earliest-expiring eligible batch for distribution.

**Scenario 8 — Unauthorized Privilege Escalation**

A supervisor attempts to assign a global administrative permission.

The system rejects the operation at the backend and records the denied privileged action where appropriate.

---

### 20. FINAL INSTRUCTION

Begin with a read-only audit.

Determine the current development state and identify UI/UX overhaul conflict risks.

Design the core architecture and permission model before implementing new management modules.

Provide a dependency-aware roadmap and delegate independent tasks safely.

Do not implement every requested feature simultaneously.

**Primary objective: deliver a practical, secure, maintainable, and extensible MSA architecture while protecting existing development progress.**