# 06 — Complete Feature Specification

**Project:** MAITERYA Web Platform
**Document status:** Draft for review — v1.0
**Date:** 2026-12-26
**Related:** `03-functional-requirements.md` (FR-IDs live here), `07-user-journeys-workflows.md` (flows), `15`, `16` (finance/admin detail)

---

## 1. Identity, accounts and access

### 1.1 Account model

- Accounts exist **only for operational participation** (volunteers, donors post-gate, staff, institutional contacts). The public experience never requires an account.
- Email is the identifier; email verification is mandatory before any login. Phone is optional metadata, never an identifier in the MVP.
- Children cannot create accounts in the MVP (age gate at registration with neutral handling; no attempt to verify age with documents — see `13` §3).

### 1.2 Registration (self-service)

| Field | Type | Notes |
|---|---|---|
| Name | required | |
| Email | required, unique | Verification email with single-use token |
| Password | required | Strength policy (length-first), checked against breached-password list |
| Phone | optional | |
| Preferred language | required | EN or HI; sets UI locale |
| Consent | required | Privacy notice version recorded |

### 1.3 Login and sessions

- Email + password; rate limiting per account and per IP; generic failure messages; optional MFA for standard roles, mandatory for admin-class (FR-AUTH-006).
- HTTP-only, Secure, SameSite cookies; server-side session store; configurable idle (default 8h standard, 20min for admin-class) and absolute lifetime (7 days / 12h).
- Password reset via single-use short-TTL token; reset invalidates other sessions.

## 2. Geography

- Reference tables: states (36), districts (configurable set maintained by admins — no hardcoding), localities (free-form with optional parent district).
- Every geographically-scoped record (project, event, application, report) stores state/district/locality references.
- Public filters by state/district on listings (FR-GEO-003).
- Map pins optional and consent-based (FR-GEO-004); coordinates never public unless the record itself is public and the location is non-sensitive (e.g. a public plantation site, not a child-programme venue).

## 3. Content and knowledge centre (CMS)

### 3.1 Content types

| Type | Purpose | Public listing |
|---|---|---|
| `article` | Awareness/knowledge items (climate explainers, rights explainers) | Knowledge centre + mission pages |
| `page` | Static pages (About, vision, policies) | Sitemap |
| `resource` | Downloadables (posters, worksheets, guides) | Knowledge centre, mission pages |
| `help_entry` | Help/emergency directory entries (1098, 112, schemes) | Child-rights help centre |
| `translation_unit` | Linked language versions for any of the above | via parent |

### 3.2 Lifecycle

`draft → in_review → approved → scheduled → published → archived` (+ `returned` for rework). Safety-critical category content (`child-safety`, `legal`, `health`) **cannot** transition to published without a `content_reviewer` attribution record (FR-CMS-010). Reversion to draft re-triggers review.

### 3.3 Editor capabilities

Rich-text editor with sanitised output; media library attachment; category/tag assignment; SEO fields; canonical URL auto-generation from title slug + language; scheduled publishing (cron job publishes at due time, audit-logged); autosave drafts; preview link (time-limited, tokenised, staff-only).

### 3.4 Bilingual model

- Every content item exists as a language unit linked to its counterpart. Either language can be primary; the other is a translation with status: `none / requested / in_progress / reviewed / published`.
- Language switcher behaviour: show HI counterpart if published; otherwise stay on EN with a "translation in progress" notice (never a broken link or silent fallback).
- Machine translation may seed drafts but is flagged `machine-assisted` and cannot publish without human review on safety-critical categories.

### 3.5 Media library

- Upload: images (JPEG/PNG/WebP/AVIF ≤ 8MB), documents (PDF ≤ 10MB), video via link only in MVP (no self-hosted video).
- Stored in private object storage; variants generated (thumbnail, web, print); public delivery via CDN with signed, short-TTL URLs for private contexts; cacheable public URLs for published media.
- Malware-scan hook on upload (ClamAV or provider scan); EXIF stripped at ingest.
- **Consent-tagging for child imagery (mandatory):** uploads depicting identifiable children require a media-consent record (see §12.4) before they can be attached to public content. The CMS blocks attachment otherwise.

## 4. Programmes, projects, campaigns, events

### 4.1 Hierarchy semantics (normative)

- **Mission area** (2): Climate Action; Child Rights.
- **Programme**: sustained area of work under a mission area (e.g. "Green Schools"). Owns objectives; has no dates.
- **Project**: defined implementation effort with dates, geography, owner, budget-visibility flag, milestones, indicators. The operational unit.
- **Campaign**: public-facing initiative promoting/supporting one or more projects; may have participation and (post-gate) fundraising goal.
- **Event**: time-bound activity (plantation drive, workshop, walkathon) under a project or campaign.

### 4.2 Project detail fields

Title; auto-generated unique code (`<MISSION>-<YEAR>-<seq>` e.g. `CLM-2027-014`); programme; mission area; description; objectives (list); state/district/locality; owner; team members; start date; planned end; status; participation requirements; target groups; milestones (name, due date, status); linked indicators; visibility flag for budget (`internal / public_summary / hidden`); related campaigns/events; approved media; documents.

### 4.3 Statuses and gates

`draft → in_review → approved → published → active → (paused) → completed → archived`

- Only `published`+ projects appear publicly.
- `completed` requires: final report submitted + indicators closed.
- Publication and every transition are audit-logged; reversal transitions require comment.

### 4.4 Campaigns

Fields: title, slug, mission area, linked project(s), goal statement, dates, geography, audience, participation options (volunteer registration / public form / none), fundraising association (post-gate, earmark-checked), progress updates (child objects, publication-gated), completion report.

**Progress representation is curated, not auto-computed** in MVP: campaign progress bars (if used) come from manually-entered milestones, clearly labelled; verified indicator data lives only on the impact dashboard. This prevents the common failure of a self-reported campaign bar masquerading as verified impact.

### 4.5 Events

Fields: title, type (drive, workshop, session, meeting, online), dates/schedule, venue or online link, capacity (optional), registration window, eligibility text, instructions, cost (normally free), host (project/campaign), status.

- Registration (account required) — server-side duplicate prevention; capacity enforced atomically; waitlist deferred to P2.
- Attendance (P1): manual list by authorised staff at/after event; corrections via audit-logged amendment; QR-based self check-in explicitly deferred (see §17).
- Reminders and cancellation notices to confirmed registrants (P1).
- Post-event report: participation summary, outcomes, media — publication-gated.

## 5. Volunteers

### 5.1 Application form (public, no account needed to apply)

Fields: name, email, phone, state/district/city, areas of interest (mission area + activity types), skills, availability, preferred mode (field/online), referral source, declarations (code of conduct acceptance, accuracy), consent (privacy notice version). Honeypot + rate limiting. Submission triggers acknowledgement email.

### 5.2 Review workflow

Queue for volunteer-management roles; actions: **approve** (creates volunteer record + `volunteer` role invite), **decline** (reason, kept internal), **request info** (state returns to applicant via email). All actions audit-logged; reviewer notes retained.

### 5.3 Volunteer record

Status (`applicant/approved/inactive/suspended`); interests; skills; verification status; training records; child-facing authorisation flag (default false); assignments history; attendance-derived hours; certificates.

### 5.4 Child-facing gate (normative)

Assignment to any activity tagged `child-facing` requires:

1. Safeguarding induction training record (dated, versioned), and
2. Explicit authorisation flag set by `safeguarding_officer` (or `admin` with SG sign-off recorded).

The server rejects otherwise (FR-VOL-005). Suspension of authorisation is immediate on safeguarding concern and blocks pending assignments.

### 5.5 Certificates (P1)

PDF certificate per verified participation (attendance or approved field report); sequential numbering with verification page (`/verify/<cert-id>`) so third parties (colleges, employers) can confirm authenticity without contacting the NGO.

## 6. Field operations

### 6.1 Field report (P1)

Structured per activity type (education session, plantation, clean-up, survey, community meeting): project linkage, date, geography, attendance counts (male/female/adult/child counts only — no names of beneficiaries), narrative, evidence uploads, submitter. Draft autosave; draft → submitted → returned → approved (comments trail).

### 6.2 Evidence handling

Private storage; reviewers only; faces of children in evidence blocked from public reuse (consent-tag rule §3.5); public gallery selection is a separate, deliberate curation step with consent-verified media only.

### 6.3 Environmental concern reports (public form, P0)

Fields: category (waste, plastic, water pollution, tree cutting, other), description, state/district/locality, date observed, optional photo, optional contact, consent/privacy acknowledgement. Workflow: `submitted → under_review → needs_info | assigned → action_recorded → closed`. Status visible to submitter by ticket number; contact details never public; resolution narrative may be published (anonymised) via knowledge-centre story posts.

### 6.4 Beneficiary data rule (normative)

Field reports record **aggregate counts only**. No beneficiary names, no child personal data, no household identifiers. Individual case notes belong exclusively to the safeguarding workflow (§12) and are never part of programme reporting.

## 7. Donations and finance (conditional — see `15` for full workflows)

MVP behaviour when gate **closed** (expected state at launch):

- Donation information page: purpose, legal status disclosures (registration numbers displayed only when confirmed; deductibility claims only with valid 80G), bank-transfer details display optional, enquiry form.
- Payment routes absent or returning "not enabled" with monitoring.

Post-gate behaviour (P1, feature-flagged): one-time flow via Indian gateway (UPI/cards/netbanking); project-earmarked giving only where earmarking rules allow; webhook-verified payment confirmation; receipts; refunds; reconciliation; donor account. Full specification: `15-donation-finance-reporting.md`.

Foreign contributions: hard-disabled (FR-FIN-009) — geo/currency checks at payment intent creation; explicit UI copy; attempts logged; enablement requires FCRA gate (L-4 in `14`).

## 8. Impact measurement

### 8.1 Indicator registry

Examples (seeding suggestions, to be confirmed with MAITERYA's actual programmes):

| Indicator | Type | Unit | Definition note |
|---|---|---|---|
| Saplings planted | output | count | per plantation event, verified by field report |
| Sapling survival rate @6 months | outcome | % | from survival-check rounds |
| Waste collected | output | kg | per clean-up event |
| Environment-education sessions delivered | output | count | approved field reports |
| People reached (awareness) | output | unique-person estimate | deduplication policy per programme, documented |
| Schools engaged | output | count | institution records |
| Children reached via education programmes | output | aggregate count | aggregate only — never names |
| Volunteer hours (verified) | output | hours | from attendance/approved reports |

Each indicator: name (EN/HI), definition, unit, type (output/outcome), reporting frequency, source workflow. Definitions are **versioned** — edits create new versions; historical observations keep the version they were recorded under.

### 8.2 Observation → verification → publication

Observation records reference indicator (version), period, value, source document (field report / attendance / survey), evidence links, submitter. Reviewer verifies → approved observation enters aggregates. Public dashboard renders **only** aggregates of approved observations; each tile shows definition, period, verification badge, and (for corrected figures) correction history.

### 8.3 Self-reported activity (Take Action tracker, P1)

Public visitors can pledge/record eco-actions (tree planted at home, plastic refused) via a lightweight counter with optional name/city. Stored as `self_reported` aggregates; displayed only in a clearly-labelled separate section; **never** mixed into verified dashboards. No account required; honeypot + rate limiting; no child data.

## 9. Institutions and partnerships

- Enquiry forms (P0): school, institution, CSR, media, general — routed to distinct queues with SLA targets displayed internally.
- Institution records (P1): type (school/college/NGO/corporate/government), contact person, geography, engagement history, linkage to programmes/projects/events.
- CSR portal (P2): partner logins, project-wise utilisation reports, document exchange — deferred (rationale §17).

## 10. Notifications

- Transactional email (P0): account events, application status, event confirmations/reminders/cancellations.
- In-app notification centre (P1) for authenticated users.
- Preferences per channel/category; unsubscribe honoured for non-transactional mail.
- SMS/WhatsApp deferred to P2 pending DPDP consent mechanics, DLT template registration practicalities, and cost review (see §17).

## 11. Administration console

Module-by-module specification in `16-admin-dashboard-spec.md` (dashboard, users/roles, content, projects, campaigns, events, volunteers, institutions, impact, reports, finance-when-enabled, safeguarding-restricted, settings, audit).

## 12. Safeguarding features (restricted)

### 12.1 What is built in MVP

- Public: safeguarding policy page, code of conduct, procedure summary, designated officer contact, statutory reporting guidance (POCSO routes, 1098/112), child-help directory entries.
- Internal: training records; child-facing authorisation registry; safeguarding escalation contact list; version-controlled policy documents.

### 12.2 What is deliberately NOT built (normative exclusions)

- No public abuse-reporting inbox or child case-management system.
- No identifiable child data in programme/volunteer/analytics tables.
- No adult-to-child messaging of any kind.
- No publishable "success stories" pipeline that can bypass media-consent checks.

### 12.3 Referral records (P1, strictly conditional)

Only if a trained designated officer exists and a written procedure is approved: minimal referral log (date, nature-category, action taken, statutory-report reference, officer). Separate schema, separate credentials, access restricted to `safeguarding_officer`, every access logged, retention per `13` §7. Otherwise this feature stays off.

### 12.4 Media consent registry

Consent records for child imagery: subject-consent obtained by whom, guardian consent, date, scope (web/gallery/report), expiry. Media assets carry consent status; public attachment blocked without valid consent (see §3.5).

## 13. Role–capability matrix (full)

Legend: **F** full, **S** scoped, **V** view, **—** none. `pub` = publish-gated capability.

| Capability | volunteer | field_worker | district_coord | state_coord | prog_manager | content_editor | content_reviewer | partnership_mgr | finance_mgr | safeguard_off | admin | super_admin |
|---|---|---|---|---|---|---|---|---|---|---|---|---|
| Browse public content | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |
| Own profile/applications | F | F | F | F | F | F | F | F | F | F | F | F |
| Submit field report | — | F | F | F | F | — | — | — | — | — | — | — |
| Approve field report | — | — | S | S | S | — | — | — | — | — | — | — |
| Project CRUD | — | — | S | S | S | — | — | — | — | — | — | — |
| Publish project (pub) | — | — | — | — | S | — | — | — | — | — | — | — |
| Event create/manage | — | — | S | S | S | — | — | — | — | — | — | — |
| Mark attendance | — | — | S | S | S | — | — | — | — | — | — | — |
| Content draft | — | — | — | — | — | S | S | — | — | — | — | — |
| Publish general content (pub) | — | — | — | — | — | S† | F | — | — | — | — | — |
| Safety-critical content publish | — | — | — | — | — | — | F | — | — | — | — | — |
| Volunteer application review | — | — | S | S | S | — | — | — | — | — | — | — |
| Assign volunteers | — | — | S | S | S | — | — | — | — | — | — | — |
| Set child-facing authorisation | — | — | — | — | — | — | — | — | — | F | — | — |
| Training records manage | — | — | — | — | — | — | — | — | — | F | — | — |
| Enquiry queues | — | — | — | — | — | — | — | F | — | — | — | — |
| Institution records | — | — | — | — | — | — | — | F | — | — | — | — |
| Donations/receipts/refunds | — | — | — | — | — | — | — | — | F | — | — | — |
| Reconciliation | — | — | — | — | — | — | — | — | F | — | — | — |
| Expense records | — | — | — | — | — | — | — | — | F | — | — | — |
| SG referral records | — | — | — | — | — | — | — | — | — | F | — | — |
| Impact observation submit | — | F | F | F | F | — | — | — | — | — | — | — |
| Impact verification | — | — | S | S | S | — | — | — | — | — | — | — |
| Indicator definition edit | — | — | — | — | S | — | — | — | — | — | — | — |
| User/role administration | — | — | — | — | — | — | — | — | — | — | F | F |
| Audit log view | — | — | — | — | — | — | — | — | V | V | F | F |
| Platform settings | — | — | — | — | — | — | — | — | — | — | F | F |
| Donation gate toggle | — | — | — | — | — | — | — | — | — | — | — | F+gate metadata |

† senior editors only, via separate grant.

## 14. Navigation and public structure summary

Full sitemap in `08-sitemap-navigation.md`. Primary nav: **Home · About · Our Work (Climate / Child Rights) · Projects · Campaigns · Events · Knowledge · Impact · Get Involved · Contact** — with persistent **Donate** and **Volunteer** actions in the header on all pages.

## 15. Multilingual scope (EN/HI)

| Surface | MVP | P1 |
|---|---|---|
| UI chrome (nav, buttons, forms, errors) | EN + HI complete | — |
| Safety-critical content (help centre, rights explainers, policies) | EN + HI (reviewed) | — |
| Programme/campaign/project pages | EN first; HI for priority items | HI for all active programmes |
| Knowledge articles | EN + HI for flagship series | broad HI coverage |
| Admin console | EN only | HI labels optional |

## 16. Data portability and integration touchpoints

- Public read APIs: content, projects, campaigns, events, impact (read-only, versioned, rate-limited) — consumed by the site itself; documented in `12-api-integration-spec.md`.
- Export needs: donation statements (10BD/10BE-shaped data), audit export, impact report generation (CSV/PDF) — specified in `12` §8.
- No third-party SSO in MVP. Government-scheme data (help directory) curated manually, not scraped.

## 17. Deferred features and rationale (consolidated)

| Deferred item | Phase | Rationale |
|---|---|---|
| QR attendance self-check-in | P2 | Admin-marked attendance is sufficient; QR adds device/logistics complexity for marginal gain at current event sizes |
| Volunteer leaderboards / gamified badges | P2 | Verified-participation certificates already serve the recognition need; leaderboards invite gaming and privacy issues |
| WhatsApp/SMS automation | P2 | DPDP consent mechanics, DLT template registration overhead, cost; email + in-app first |
| CSR partner portal | P2 | Enquiry + manual reporting suffices until ≥ 3 active CSR partners |
| School eco-club workspace | P2 | Valuable but heavy; institutional enquiries first |
| Offline-capable field app / native apps | P3 | Web-first responsive; offline is a genuine field need but requires PWA/native investment |
| Advanced maps/geospatial analytics | P2 | District-level text filters sufficient at MVP volumes; PostGIS when justified |
| AI knowledge search | P3 | Small content corpus first; standard search adequate |
| Predictive climate analytics | never (near) | Out of mission scope for an NGO platform |
| Live volunteer tracking | never | Privacy and safeguarding risks outweigh any operational gain |
| Social features / public messaging | never | Child-safety exposure, moderation burden |

## 18. Feature flags

| Flag | Default | Notes |
|---|---|---|
| `donations_enabled` | off | Requires gate-clearance metadata (registration IDs, gateway account refs) to store |
| `field_reports_enabled` | off (R3) | Enables FR-FLD module |
| `certificates_enabled` | off (P1) | Enables certificate issuance |
| `sg_referrals_enabled` | off | Only after procedure + trained officer confirmed |
| `self_reported_tracker` | off (P1) | Take-action counter |
| `maintenance_mode` | off | Public site 503 with held session |

All flag toggles audit-logged; flags stored server-side (not client-gated).
