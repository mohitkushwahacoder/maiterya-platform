# 05 — User Personas, Roles and Permissions

**Project:** MAITERYA Web Platform
**Document status:** Draft for review — v1.0
**Date:** 2026-12-26
**Related:** `03-functional-requirements.md` (FR-IDs), `06-feature-specification.md` §13 (role matrix detail)

---

## 1. Personas

Personas are composites for design framing; they are not real individuals. Each maps to the journeys in `07-user-journeys-workflows.md`.

### P1 — Meera, 21, student volunteer (Jaipur)
- **Context:** phone-first (Android, patchy 4G), Hindi-comfortable, English-literate.
- **Needs:** find a weekend plantation/clean-up drive; know what is expected; get a certificate for college NSS/CSR credit.
- **Pains:** NGO sites that are desktop-only, all-English, or demand a profile before showing anything.
- **Success:** finds a drive without an account; applies in under 5 minutes on a phone; sees her status; downloads certificate after attendance.

### P2 — Farhan, 17, student browsing child-rights material (cyber café)
- **Context:** shared device, low privacy; interested in knowing his rights; no account, and **must not be profiled**.
- **Needs:** simple Hindi explainers, illustrations, safe external help (1098/112).
- **Pains:** being asked to register; fear that browsing is visible to someone unsafe.
- **Success:** reads and downloads material anonymously; child-rights pages carry no trackers; prominent, unobtrusive help links.
- **Design implications:** no login walls, no behavioural tracking on child-rights pages, quick-exit affordance consideration, tracker-free analytics.

### P3 — Sunita, 38, donor (Pune)
- **Context:** professional, desktop + phone; wants monthly ₹1,000 giving.
- **Needs:** trust signals (registration details, reports), receipt for taxes, update on what her money achieved.
- **Pains:** opaque donation pages, no receipts, deductibility claims that turn out to be invalid.
- **Success:** donation flow with clear wording (deductibility only if 80G approval is confirmed — flagged as unverified for MAITERYA); instant receipt; periodic programme updates.

### P4 — Ravi, 34, CSR partnership lead (Bengaluru company)
- **Context:** needs auditable utilisation + impact evidence for internal CSR reporting.
- **Needs:** CSR-1-registered implementing agency status (unverified for MAITERYA — flag), project proposals with budgets, structured progress reports.
- **Pains:** NGOs that cannot evidence outcomes.
- **Success:** enquiry route; (P2 phase) partner portal with project-wise reports.

### P5 — Anita, 29, MAITERYA programme coordinator (2 districts)
- **Context:** field-heavy days; laptop in evening; needs to move data out of WhatsApp and notebooks.
- **Needs:** schedule school programmes, record field activities, review volunteer submissions, export reports.
- **Pains:** duplicate spreadsheets, no audit trail, weekend data entry backlog.
- **Success:** creates a project and event; volunteers self-register; field reports flow through review; impact dashboard updates automatically from approved data.

### P6 — Joseph, 45, MAITERYA safeguarding focal point
- **Context:** designated safeguarding officer (assumption A4 in `02-prd.md`; must be confirmed before child-facing features are used).
- **Needs:** training records at hand; escalation procedure; minimal, confidential record-keeping for referrals; documented retention/deletion.
- **Pains:** being handed a "case management product" without a procedure; liability confusion.
- **Success:** sees who is authorised for child-facing work; logs a referral privately; statutory reporting (POCSO) routes are documented and never replaced by the tool.

### P7 — Deepa, 32, content editor (bilingual)
- **Context:** writes EN, commissions HI translations; worries about publishing something wrong on a child-safety page.
- **Needs:** draft → review → publish workflow; translation status; safety-critical content gated by subject review.
- **Success:** cannot accidentally publish safety-critical content without the reviewer field; schedules posts; sees revision history.

### P8 — Vikram, 52, treasurer/finance (conditional)
- **Context:** active only when the donation gate opens; needs reconciliation, not a general ledger replacement.
- **Needs:** gateway statement vs. platform ledger match; receipt numbering; refund records; utilisation by project.
- **Success:** month-end reconciliation in an hour; zero unmatched transactions; receipts gap-free.

## 2. Role model

### 2.1 Design rules

1. **One identity, multiple roles.** Role membership is additive; the permission set is the union, evaluated server-side per request.
2. **Permissions attach to roles, scope attaches to assignments.** A "programme manager" in Bihar cannot see an active Rajasthan project unless assigned.
3. **Dangerous permissions are separate, never bundled.** Finance, safeguarding, user-administration and publication are distinct privilege classes.
4. **No self-service escalation.** Only user-administrators grant staff roles; the action is audit-logged.
5. **Children get no accounts** in the MVP (see FR-AUTH-002 scope note and `13` §3).

### 2.2 Role catalogue

**Public (no role):** browse all public content, submit public forms (volunteer application, event registration via account, environmental concern, partnership/contact enquiries).

| Role | Purpose | Key capabilities (see 06 §13 matrix for the full list) |
|---|---|---|
| `volunteer` | Approved volunteer self-service | Own profile/applications/assignments, event registration, certificate download |
| `donor` | Donor self-service (post-gate) | Own donation history, receipts, recurring management |
| `field_worker` | Field data capture | Own assigned reports: draft/submit, evidence upload |
| `district_coordinator` | District operations | Scoped projects/events/volunteers review, attendance, field-report approval within district |
| `state_coordinator` | State oversight | Scoped rollups, coordinator management within state |
| `programme_manager` | Programme delivery | Projects/campaigns/events CRUD within scope, publication requests, volunteer assignment |
| `finance_manager` | Conditional finance module | Donations/receipts/refunds/reconciliation/expenses (only when gate cleared) |
| `content_editor` | Content production | Articles/pages/resources drafts within language assignment, translation workflow |
| `content_reviewer` | Safety-critical review | Approve safety-critical content; reviewer attribution |
| `partnership_manager` | Institutional relationships | Enquiry queues, institution records |
| `safeguarding_officer` | Restricted SG workspace | Training/authorisation records; SG referral records; access to SG schema only |
| `admin` | Platform operations | User/role administration, settings, non-finance configuration |
| `super_admin` | Break-glass/platform config | All permissions incl. security-sensitive configuration; membership minimal, monitored |

**Volunteer approval is not a platform role grant for child-facing work:** the child-facing gate (FR-VOL-005) is a separate authorisation flag driven by training records, regardless of any role.

### 2.3 Scope levels

`global` (super_admin, national programme leadership) → `state` → `district` → `project`. Scope is attached to the user's assignment record, not to the person; assignments are revocable and audit-logged.

## 3. Permission matrix (abridged)

Legend: **F** full, **S** scoped (geography/assignment), **V** view-only, **—** no access. Full matrix in `06-feature-specification.md` §13.

| Capability | Volunteer | Field worker | District coord. | State coord. | Prog. manager | Content editor | Finance | Safeguarding | Admin |
|---|---|---|---|---|---|---|---|---|---|
| Public content read | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |
| Own applications/profile | F | F | F | F | F | F | F | F | F |
| Submit field report | — | F | F | F | F | — | — | — | — |
| Approve field report | — | — | S | S | S | — | — | — | — |
| Project CRUD | — | — | S | S | S | — | — | — | — |
| Publish project | — | — | — | — | S | — | — | — | — |
| Content draft | — | — | — | — | — | S | — | — | — |
| Publish content | — | — | — | — | — | —* | — | — | — |
| Reviewer attribution (safety-critical) | — | — | — | — | — | — | — | — | — |
| Volunteer application review | — | — | S | S | S | — | — | — | — |
| Child-facing authorisation | — | — | — | — | — | — | — | F | — |
| Donations/reconciliation | — | — | — | — | — | — | F | — | — |
| SG referral records | — | — | — | — | — | — | — | F | — |
| User/role administration | — | — | — | — | — | — | — | — | F |
| Audit log viewer | — | — | — | — | — | — | — | V | F |
| Platform settings | — | — | — | — | — | — | — | — | F |

\* content publication requires the content_reviewer for safety-critical types; general publication may be granted to senior editors.

## 4. Matrix rules (authorisation engine)

1. **Deny by default.** Unrecognised capability → deny + log.
2. **Every check is: capability ∧ scope.** `can(user, capability, record)` evaluates role permissions, then record scope, then object-level guards (owner/assigned).
3. **Sensitive classes are disjoint:** finance, safeguarding, user-administration cannot be bundled into a general "manager" role.
4. **Break-glass access is explicit:** super_admin acting outside routine duties creates a flagged audit entry (access reason required).
5. **Periodic access review** (quarterly) via audit-log export; stale assignments auto-expire with notification (configurable, default 12 months).

## 5. Registration and onboarding flows by role

| Role | Onboarding path |
|---|---|
| volunteer | Public application → staff review → approval grants `volunteer` role |
| donor | Self-registration (post-gate); pre-gate: enquiry only |
| field_worker / coordinators / managers | Invitation by admin after internal onboarding; MFA enrollment forced at first login |
| content_editor / reviewer | Invitation; language assignment recorded |
| finance_manager | Invitation; enabled only post-gate; MFA |
| safeguarding_officer | Invitation; requires designation evidence on file; MFA |
| admin / super_admin | Invitation by existing super_admin; MFA; membership reviewed quarterly |

## 6. Session and MFA policy by risk class

| Class | MFA | Session |
|---|---|---|
| Public / volunteer / donor | Optional | Standard |
| field/coordinator/manager/editor | Recommended | Standard |
| finance / safeguarding / admin / super_admin | **Mandatory** | Shorter idle timeout; concurrent-session limits |

## 7. Role lifecycle

- **Grant:** audit-logged (actor, target, role, scope, reason).
- **Review:** quarterly export for designated reviewer.
- **Revocation:** assignment end, safeguarding suspension (immediate child-facing block), separation.
- **Suspension:** safeguarding concern on a volunteer/staff member immediately clears child-facing authorisation flag pending review — automatic, no discretion required.

## 8. What roles deliberately cannot do

- No volunteer/staff role can edit published impact numbers directly (only via correction workflow, FR-IMP-006).
- No role except finance can see donor identities; programme roles see aggregates only.
- No role can export safeguarding records except safeguarding_officer under logged access; even super_admin access requires break-glass reason.
- Nobody can grant themselves a role.
