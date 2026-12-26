# 16 — Admin Dashboard Specification

**Project:** MAITERYA Web Platform
**Document status:** Draft for review — v1.0
**Date:** 2026-12-26
**Related:** `08-sitemap-navigation.md` §6 (admin IA), `05-personas-roles-permissions.md` (matrix), `12-api-integration-spec.md` (admin endpoints)

---

## 1. Overview and entry

- Route: `/app/admin/*`; role-based navigation groups (`08` §6); deep links re-authorised server-side on every request.
- Every admin surface enforces: scoped data (geography/assignment), audit on mutations, confirmation + comment on lifecycle reversals, MFA session class.
- Console chrome: dense table layouts, sticky headers, keyboard shortcuts for review queues, empty-state guidance, request-ID in error toasts.

## 2. Dashboard home (`/app/admin`)

Role-aware widget grid (only what the viewer can act on):

| Widget | Content | Drill-down |
|---|---|---|
| Pending queue | Applications / content in-review / field reports awaiting review (counts + oldest age) | Each queue |
| Active programmes | Active projects by mission area; upcoming events this fortnight | Project/event lists |
| Volunteer pulse | Approved volunteers, active assignments, hours (30d) | Volunteer module |
| Impact snapshot | Latest verified aggregates (from `public_impact_aggregates`) | Impact module |
| Donation summary | **Only post-gate**: received/pending/refunded this month, reconciliation status | Finance module |
| Enquiries inbox | New enquiries by type with SLA-aging | Enquiry queue |
| System health | Failed jobs, webhook dead-letters, login lockouts, backup last-verified date | Audit/system |

No personal data (names of applicants/donors) renders on the dashboard grid — counts and queues only.

## 3. Module specifications

### 3.1 Users & roles
List (filter by role/status/state) → detail (roles with scopes, sessions, MFA status, last access review) → actions: invite, grant/revoke role with reason, force logout, suspend. Every grant/revoke audit-logged with actor + before/after. Quarterly access-review view with export.

### 3.2 Volunteer applications (queue-first)
Queue (submitted, aging) → applicant view (application fields only — no other PII linkage beyond this record) → actions: approve (creates volunteer profile + invite), decline (reason, internal), request-info (state + email). Reviewer notes persist. Filter: state/district, interest, source.

### 3.3 Volunteers
Registry: status, interests, verification, child-facing authorisation state (read-only flag from SG view), assignments, hours (derived), certificates. Assignment action checks the child-facing gate; failure shows why (missing induction/authorisation).

### 3.4 Programmes / projects
CRUD per `06` §4 fields; lifecycle action bar (submit/approve/publish/pause/complete/archive) with comment-on-reversal; team management; milestone editing; per-project impact tab (observations, verification state); publication preview link (tokenised).

### 3.5 Campaigns & events
Campaign CRUD + linked-project picker; progress updates composer (publication-gated); completion report. Events: capacity, registration list (names visible to authorised staff — event participation is not beneficiary data), attendance marking (bulk), closure, post-event report.

### 3.6 Content management
Editor per `06` §3; list by status/type/language; translation status column; review queue for `in_review` with safety-critical flag; scheduling; media picker with consent-status indicators; revision history with rollback (audit-logged).

### 3.7 Enquiries & institutions
Enquiry queues by type with SLA aging (configurable per type, default 3 working days); assign/respond/close with note trail. Institution records: contact person, engagement history, programme linkages.

### 3.8 Impact module
Indicator registry (definitions versioned); observation entry (linked to source: field report/event); verification queue; aggregate preview before publication; correction workflow (new version + reason); public-dashboard publication toggle per aggregate period.

### 3.9 Reports & exports
Parameterised exports: donations statement (10BD/10BE-shaped), audit JSONL, impact aggregates, volunteer hours (aggregate), project utilisation. Exports are audit-logged and access-controlled.

### 3.10 Finance (gate-gated module group)
Donations list (donor identity visible only to finance class), payment orders + webhook events view, refunds (dual-control above threshold), reconciliation dashboard (matched/unmatched/aging), expense entry, utilisation per project. Detailed flows: `15`.

### 3.11 Safeguarding (restricted group)
Visible only to `safeguarding_officer` (and break-glass super_admin with reason): training records, child-facing authorisations (grant/suspend — suspension is immediate and blocks pending assignments), referral records (only if `sg_referrals_enabled`), access log for SG reads. Zero exports of identifiable data except logged officer action.

### 3.12 Audit viewer
Filterable by actor/action/target/date; hash-chain verification indicator; export restricted to admin-class. PII in before/after fields masked in list view, unmasked on record view (log the view).

### 3.13 Settings
Organisation profile (name, contacts, address — feeds public About + structured data); feature flags (`06` §18) with gate metadata capture; notification templates; SLA defaults; backup verification status (last restore drill); donation-gate panel (disabled unless gate metadata complete).

## 4. Interaction rules

1. **Queue-first design:** review work happens in focused queues (approve/return keyboard shortcuts, comment required on return/decline).
2. **Dangerous-action protocol:** role grants, publication, gate toggles, SG records — explicit confirm dialog stating the audit consequence; reason field required.
3. **No orphan states:** every list row links to actionable detail; no dead-end pages.
4. **Density with restraint:** tables scannable; sticky filter bar; saved views per user (server-side preference).
5. **Data hygiene on screen:** dashboard shows counts only; personal data only inside record views accessible to the authorised role class.

## 5. Non-functional alignment

WCAG 2.2 AA on admin surfaces (tables with proper scope/caption); keyboard-complete review queues; p95 admin API ≤ 800ms writes (`04` §2); pagination ≤ 50 rows; dark mode not in MVP (focus tokens contrast-tested on light).

## 6. First-run and bootstrap

CLI script seeds: first super_admin (MFA enrollment forced at first login), role definitions, states/districts, indicator starter set, status enums; a "platform readiness" checklist widget derives from the launch checklist in `02` §7 + `15` §10 until all items pass, then disappears.
