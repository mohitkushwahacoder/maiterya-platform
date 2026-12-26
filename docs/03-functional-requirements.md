# 03 — Functional Requirements

**Project:** MAITERYA Web Platform
**Document status:** Draft for review — v1.0
**Date:** 2026-12-26
**Scope:** Requirement catalogue by module. Behavioural detail lives in `06-feature-specification.md`; this file defines *what the system must do* with IDs, priorities and acceptance criteria.

**Priority key:** P0 = MVP (first usable release). P1 = after core stability. P2 = future expansion. "Deferred/Out" = explicitly out of scope for the first releases.

**Requirement ID convention:** `FR-<MODULE>-<nnn>`. Acceptance criteria are stated at requirement level; test mapping is defined in `18-testing-strategy.md`.

---

## 1. Identity, access and account (AUTH)

| ID | Requirement | Priority | Acceptance criteria |
|---|---|---|---|
| FR-AUTH-001 | Public visitors browse all public content without an account | P0 | Any public route renders with an empty session; no login prompt interstitial |
| FR-AUTH-002 | Account registration with email verification | P0 | Account created only after verified email; unverified accounts cannot log in |
| FR-AUTH-003 | Login with email + password; rate-limited | P0 | Lockout after N failed attempts per account+IP window; generic error message (no user enumeration) |
| FR-AUTH-004 | Password reset via one-time token | P0 | Token single-use, short TTL, delivered by email; session invalidation on reset |
| FR-AUTH-005 | Session management (HTTP-only secure cookies) | P0 | Idle timeout and absolute lifetime configurable; logout invalidates server-side session |
| FR-AUTH-006 | MFA (TOTP) for admin-class roles | P0 | Admin-class login requires a second factor; recovery codes generated once |
| FR-AUTH-007 | One identity, multiple roles per user | P0 | Role union computed server-side per request; no parallel accounts |
| FR-AUTH-008 | Account profile (name, phone, language preference, notification preferences) | P0 | User can update own profile; changing email re-verifies it |
| FR-AUTH-009 | Account self-service: password change, data-export request, deletion request | P1 | Export produces machine-readable personal data; deletion honours retention rules (see 04-NFR & 13-security) |
| FR-AUTH-010 | Invitation-based staff account provisioning | P0 | Admins create staff accounts by invitation email; no self-promotion to staff roles |

## 2. Geography (GEO)

| ID | Requirement | Priority | Acceptance criteria |
|---|---|---|---|
| FR-GEO-001 | Reference hierarchy: state → district → locality (configurable, not hardcoded) | P0 | All location pickers populated from reference data; adding a district needs no deploy |
| FR-GEO-002 | Geographic scope attached to staff/coordinator assignments | P1 | A district coordinator only sees/edits records in scope (server-enforced) |
| FR-GEO-003 | Public filtering of projects/campaigns/events by state/district | P1 | Filter combos return correct result sets; empty states communicated |
| FR-GEO-004 | Optional map pin on submissions, user-consented | P2 | Coordinate stored only with explicit consent flag; not exposed publicly |

## 3. Content and knowledge centre (CMS)

| ID | Requirement | Priority | Acceptance criteria |
|---|---|---|---|
| FR-CMS-001 | Content types: article, page, campaign page, event page, resource (downloadable), help/contact listing | P0 | Each type has its schema; all render publicly once published |
| FR-CMS-002 | Draft → in-review → approved → published lifecycle; scheduled publishing | P0 | Unpublished states unreachable via public routes or API |
| FR-CMS-003 | Categories and tags | P0 | Items listable by category/tag with correct counts |
| FR-CMS-004 | Media library with private object storage and signed URLs | P0 | No direct storage URLs; upload type/size validated; malware scan hook |
| FR-CMS-005 | Bilingual content model: EN/HI versions linked; translation status field | P0 | Language switcher shows available translation or graceful fallback with status label |
| FR-CMS-006 | SEO metadata, canonical URLs, sitemap.xml, robots.txt | P0 | Public pages emit metadata; sitemap lists only public, published, canonical URLs |
| FR-CMS-007 | Search across public content (title/body), bilingual | P1 | Ranked results; no unpublished/personal data in index |
| FR-CMS-008 | Featured/pinned content slots on home and mission pages | P0 | Curated slots configurable from admin |
| FR-CMS-009 | Revision history and rollback | P1 | Prior versions restorable; edits audit-logged |
| FR-CMS-010 | Reviewer attribution for translated safety-critical content | P0 | Child-safety and legal content carries reviewer field; cannot publish without it |

## 4. Programmes, projects, campaigns, events (PROG)

| ID | Requirement | Priority | Acceptance criteria |
|---|---|---|---|
| FR-PROG-001 | Programme as sustained area of work under a mission area | P0 | Programmes list publicly with description and linked projects |
| FR-PROG-002 | Project entity: title, code, programme, mission area, geography, dates, status, owner, objectives, milestones, indicators | P0 | All fields validated; project code unique and human-readable (e.g. `CLM-2027-014`) |
| FR-PROG-003 | Project statuses: draft, in-review, approved, published, active, paused, completed, archived | P0 | Transitions validated; only approved+published projects visible publicly |
| FR-PROG-004 | Campaign entity linked to one or more projects; goal, dates, audience, participation options | P0 | Campaign page shows linked project(s) and progress |
| FR-PROG-005 | Event entity: schedule, venue/online link, capacity, registration window, eligibility | P0 | Overbooking prevented server-side when capacity set |
| FR-PROG-006 | Event registration (account-based) + guest list management | P0 | Duplicate registrations prevented; cancellation frees capacity; registered user sees own registrations |
| FR-PROG-007 | Campaign registration/expression of interest | P1 | Same protections as events; status visible to applicant |
| FR-PROG-008 | Attendance recorded by authorised staff (manual list; QR simplification deferred) | P1 | Attendance immutable after event closure except via correction entry (audit-logged) |
| FR-PROG-009 | Public progress updates and completion reports on campaigns/projects | P0 | Updates pass the same publication gate as content |
| FR-PROG-010 | Event reminders (email) and cancellation notices | P1 | Reminders sent to confirmed registrants only |
| FR-PROG-011 | Post-event report with participation summary | P1 | Report publication gated like other content |
| FR-PROG-012 | Plantation records: species, count, location, date, planting team | P1 | Linked to climate project; count feeds indicators only after approval |
| FR-PROG-013 | Survival check rounds at defined intervals (e.g. 3/6/12 months) | P1 | Each check records observed count and evidence; survival rate computed from checks, not planting count |

## 5. Volunteers (VOL)

| ID | Requirement | Priority | Acceptance criteria |
|---|---|---|---|
| FR-VOL-001 | Public application form: name, contact, state/district/city, interests, skills, availability, declarations, consent | P0 | Honeypot + rate limiting; consent version recorded with the submission |
| FR-VOL-002 | Application review queue for authorised staff | P0 | Reviewer actions: approve / decline / request info; all decisions audit-logged |
| FR-VOL-003 | Volunteer profile with status (applicant/approved/inactive) and interests | P0 | PII visible only to volunteer-management roles |
| FR-VOL-004 | Assignment of volunteers to events/projects | P0 | Assignment respects capacity and safeguarding flags |
| FR-VOL-005 | Child-facing assignment gate: requires safeguarding induction record + authorisation flag | P0 | Server rejects child-facing assignment without completed induction and current authorisation |
| FR-VOL-006 | Attendance and verified hours from approved records | P1 | Hours derived only from attendance/approved field reports, never self-declared |
| FR-VOL-007 | Participation certificates (PDF) | P1 | Certificate issued from verified record; numbered; re-download stable |
| FR-VOL-008 | Volunteer history and self-service profile | P0 | Volunteer sees own applications, assignments, certificates |
| FR-VOL-009 | Announcement broadcasts to approved volunteers (email) | P1 | Unsubscribe honoured; no sensitive content in email |
| FR-VOL-010 | Volunteer code-of-conduct acknowledgement tracking | P0 | CoC version + timestamp stored per volunteer |

## 6. Field operations (FLD)

| ID | Requirement | Priority | Acceptance criteria |
|---|---|---|---|
| FR-FLD-001 | Structured field report: activity type, project, date, geography, attendance counts, narrative, evidence | P1 | All submissions validated; draft autosave tolerates interrupted sessions |
| FR-FLD-002 | Evidence upload (photos/documents) private by default | P1 | Stored privately; visible only to assigned reviewers; EXIF stripped on public use |
| FR-FLD-003 | Workflow: draft → submitted → returned (comments) → approved | P1 | Unapproved reports never feed public metrics or aggregates |
| FR-FLD-004 | Reviewer comments and approval history | P1 | Full decision trail with timestamps and actors |
| FR-FLD-005 | Environmental concern report (public form): category, description, location, optional photo, optional contact, consent | P0 | Workflow: submitted → under-review → needs-info/assigned → action-recorded → closed; submitter contact never public |
| FR-FLD-006 | Reports restricted to authorised reviewers; access logged | P0/P1 | Non-privileged access attempts logged and denied |

## 7. Donations and finance (FIN) — conditional on legal gate

| ID | Requirement | Priority | Acceptance criteria |
|---|---|---|---|
| FR-FIN-001 | Donation information page + enquiry route (always available) | P0 | Page lists legal status accurately (no deductibility claims without valid 80G) |
| FR-FIN-002 | One-time domestic donation flow with Indian payment gateway | P1 (gated) | Enabled only after `14-legal-compliance-checklist.md` gate L-1 clears |
| FR-FIN-003 | Payment order, gateway transaction, donation, receipt, refund as separately traceable records | P1 (gated) | Ledger reconciliation report matches gateway statement 100% |
| FR-FIN-004 | Webhook processing: signature-verified, replay-protected, idempotent | P1 (gated) | Duplicate webhook delivery creates no duplicate records; redirect alone never marks paid |
| FR-FIN-005 | Receipts (PDF) with receipt wording approved by finance/legal | P1 (gated) | Receipt number sequence gap-free; donor name/address captured per income-tax rules |
| FR-FIN-006 | Project-specific donations only with earmarking capability | P1 (gated) | Un-earmarkable funds route to general fund; earmarked tracked to utilisation |
| FR-FIN-007 | Donor account: history, receipts, recurring donation management | P2 | Recurring mandate manageable by donor; cancellations immediate |
| FR-FIN-008 | Basic expense and utilisation records for finance roles | P1 | Expense entries reference project + payment voucher; totals reconcile |
| FR-FIN-009 | Foreign contributions: hard-disabled unless FCRA gate clears | P0 | Currency/country checks; UI copy; attempt logging |
| FR-FIN-010 | Form 10BD/10BE export readiness (donation statement data) | P2 | Export shape validated against statutory fields |

## 8. Impact (IMP)

| ID | Requirement | Priority | Acceptance criteria |
|---|---|---|---|
| FR-IMP-001 | Indicator registry: name, definition, unit, mission area, reporting period | P0 | Indicator definitions immutable once used (versioned edits) |
| FR-IMP-002 | Observations reference indicators, periods, sources, evidence | P1 | Each observation carries actor, timestamp, evidence link |
| FR-IMP-003 | Verification workflow on observations | P1 | Unverified observations excluded from public aggregates |
| FR-IMP-004 | Public impact dashboard from approved aggregates only | P0 | Every displayed figure links to definition, period, verification status |
| FR-IMP-005 | Outputs distinguished from outcomes (planted vs. survival rate) | P1 | Indicator type field enforced; dashboard labels them differently |
| FR-IMP-006 | Correction history — no silent edits to published figures | P1 | Corrections create new version with reason; public sees "corrected" flag |
| FR-IMP-007 | Self-reported activity clearly labelled, excluded from verified aggregates | P1 | Separate counter with explicit "self-reported" labelling |

## 9. Institutions and partnerships (PART)

| ID | Requirement | Priority | Acceptance criteria |
|---|---|---|---|
| FR-PART-001 | Enquiry forms: school, institution, CSR, media, general contact | P0 | Routed to correct internal queue; rate-limited |
| FR-PART-002 | Institution records (contact person, type, geography) with restricted visibility | P1 | PII restricted to partnership roles |
| FR-PART-003 | Partnership linkage to programmes/projects/events | P1 | Linkages visible in admin project views |
| FR-PART-004 | CSR partner reporting portal | P2 | Deferred (see 06 §17) |

## 10. Notifications and comms (NOTIF)

| ID | Requirement | Priority | Acceptance criteria |
|---|---|---|---|
| FR-NOTIF-001 | Transactional email (account, application status, event updates) | P0 | Delivery logged; failures surfaced to admin |
| FR-NOTIF-002 | In-app notification centre for authenticated users | P1 | Read/unread state; no sensitive child data in payloads |
| FR-NOTIF-003 | Notification preferences and unsubscribe | P1 | Preferences enforced on every send |
| FR-NOTIF-004 | SMS / WhatsApp integrations | P2 | Deferred pending DPDP consent + template review (see 06 §17) |

## 11. Administration and platform (ADMIN)

| ID | Requirement | Priority | Acceptance criteria |
|---|---|---|---|
| FR-ADMIN-001 | Admin console with modules per `16-admin-dashboard-spec.md` | P0 | Navigation reflects role permissions; deep links re-checked server-side |
| FR-ADMIN-002 | User and role management; permission matrix | P0 | Privilege changes audit-logged with actor, target, before/after |
| FR-ADMIN-003 | Audit log viewer for authorised roles | P0 | Immutable, filterable; export restricted |
| FR-ADMIN-004 | Platform settings (organisation info, notification config, feature flags incl. donation gate) | P0 | Donation flag cannot be enabled without recording gate-clearance metadata |
| FR-ADMIN-005 | Announcement banners | P1 | Publish/expire scheduling |
| FR-ADMIN-006 | Audit export for compliance reviews | P2 | Tamper-evident export format |
| FR-ADMIN-007 | Background jobs monitoring (email queue, webhook retries) | P1 | Failures visible with retry state |

## 12. Safeguarding administration (SG) — restricted

| ID | Requirement | Priority | Acceptance criteria |
|---|---|---|---|
| FR-SG-001 | Safeguarding policy, code-of-conduct and procedure documents (versioned, public where appropriate) | P0 | Published versions accessible; acknowledgement tracked (FR-VOL-010) |
| FR-SG-002 | Training/induction records for staff and volunteers | P0 | Records drive FR-VOL-005 gate |
| FR-SG-003 | Designated safeguarding officer contact surfaced on help centre | P0 | Contact displayed; escalation path documented |
| FR-SG-004 | Restricted internal referral records **only if** trained personnel + approved procedure exist | P1 | Separate storage/credentials; access limited to SG role; all access logged; retention policy enforced |
| FR-SG-005 | No public abuse-report inbox; no identifiable child data in ordinary tables | P0 | Schema audit verifies separation; negative tests |

## 13. Traceability matrix — requirement → feature spec

| Module | Requirements | Behavioural spec |
|---|---|---|
| AUTH/GEO | FR-AUTH-001–010, FR-GEO-001–004 | `06` §1–2 |
| CMS | FR-CMS-001–010 | `06` §3 |
| PROG | FR-PROG-001–013 | `06` §4 |
| VOL | FR-VOL-001–010 | `06` §5 |
| FLD | FR-FLD-001–006 | `06` §6 |
| FIN | FR-FIN-001–010 | `06` §7, `15-donation-finance-reporting.md` |
| IMP | FR-IMP-001–007 | `06` §8 |
| PART | FR-PART-001–004 | `06` §9 |
| NOTIF | FR-NOTIF-001–004 | `06` §10 |
| ADMIN | FR-ADMIN-001–007 | `06` §11, `16-admin-dashboard-spec.md` |
| SG | FR-SG-001–005 | `06` §12, `13-security-privacy-safeguarding.md` |

Requirement-level acceptance criteria feed the test plan in `18-testing-strategy.md` §3.
