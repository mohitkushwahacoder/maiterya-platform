# 02 — Product Requirements Document (PRD)

**Project:** MAITERYA Web Platform
**Document status:** Draft for review — v1.0
**Date:** 2026-12-26
**Related:** `01-product-vision.md` (why), `03-functional-requirements.md` (detailed requirement catalogue), `06-feature-specification.md` (per-module behaviour)

---

## 1. Product summary

A single responsive web application for MAITERYA comprising (a) a public website for climate-action and child-rights awareness, programmes, campaigns, events and verified impact, and (b) a secure role-based workspace where staff, volunteers and partners manage the NGO's real operations — volunteers, events, field reports, content, and (once legal gates clear) donations.

**Primary users:** public visitors, volunteers, donors, schools/institutional partners, MAITERYA staff (programme, content, finance, safeguarding, admin roles).

**Primary success condition for MVP:** MAITERYA can run one full programme cycle entirely on the platform — publish a project → recruit volunteers → run an event → capture the field report → approve it → publish the verified impact — without spreadsheets, and with the public site never exposing unapproved or personal data.

## 2. Problem and opportunity

Detailed in `01-product-vision.md` §2. In short: discovery, operational overload, unverifiable impact and compliance exposure. The opportunity is to make MAITERYA's two mission areas the core of a civic-participation platform that is more credible than social-media pages and more durable than spreadsheets.

## 3. Objectives (launch + 12 months)

| # | Objective | Measure (see vision §8) |
|---|---|---|
| O1 | Replace informal tracking with auditable digital workflows | % of field activities recorded on-platform |
| O2 | Grow participation funnel | applications → assignments conversion |
| O3 | Build public trust through verifiable transparency | 100% of public impact metrics traceable to approved records |
| O4 | Establish a bilingual knowledge base that earns organic reach | sessions on knowledge-centre pages; Hindi share |
| O5 | Open a lawful donation channel when eligible | donation completion rate; reconciliation accuracy |
| O6 | Keep total cost of ownership within a small NGO's budget | managed hosting + one codebase + ≤ 2 services (app + DB) |

Non-goals (explicitly not pursued now): native apps, social networking features, child accounts, CSR self-service reporting, live tracking, predictive analytics.

## 4. Release phases and scope summary

Full P0/P1/P2 catalogues live in `03-functional-requirements.md` and `06-feature-specification.md`; the delivery plan is in `17-roadmap.md`.

| Release | Theme | Scope highlights |
|---|---|---|
| MVP (R1–R2) | Foundation + core NGO programmes | Public site, content CMS, projects/campaigns/events + registrations, volunteer applications & review, admin console, roles/permissions/audit, EN/HI scaffolding, impact summary |
| R3 | Operations & impact | Field reports with approval, attendance, assignments, impact ledger + public dashboard, email notifications |
| R4 | Finance & launch readiness | Donation gateway (only if legal gate cleared), receipts/refunds/reconciliation, security & accessibility hardening, launch checklist |
| R5 | National expansion | More languages, state/district coordinator workflows, school workspace, CSR partner reporting, mobile app decision point |

## 5. Persona snapshots

Full personas with needs, pain points and journeys: `05-personas-roles-permissions.md`. Snapshot for framing:

- **Meera, 21, student in Jaipur** — wants a tree-plantation drive this weekend; will not create an account to find one.
- **Ravi, 34, CSR lead at a mid-size company** — needs auditable utilisation evidence before committing funds.
- **Anita, MAITERYA programme coordinator** — juggles 6 school programmes across 2 districts; needs one place to schedule, record and report.
- **Farhan, 17, student browsing child-rights material at a cyber café** — must never be asked to register or tracked; safety and anonymity by design.
- **Sunita, donor** — wants ₹1,000/month giving with a receipt that says what it is for.

## 6. Key product requirements (summary level)

### 6.1 Public experience
1. All awareness, programme, campaign, event and impact content readable **without login**, server-rendered, SEO-optimised, bilingual EN/HI.
2. Global persistent actions: **Donate, Volunteer, Explore Projects**.
3. Environmental concern reporting form with review workflow; no public exposure of submitter data.
4. Child-rights help centre: verified official contacts (Child Helpline **1098**, ERSS **112**), guidance on recognising unsafe situations, and MAITERYA's safeguarding contact. Not an emergency service or a case-intake channel.
5. Impact dashboard shows only approved metrics with definition, unit, period and verification status.

### 6.2 Volunteer lifecycle
6. Public application → admin review → approve/decline/request-info → assignment to campaigns/events → attendance/hours → downloadable certificate. Child-facing assignment requires safeguarding clearance (training record + authorisation flag).

### 6.3 Programme operations
7. Programme → project → campaign → event hierarchy with distinct lifecycle statuses and publication gates.
8. Field reports: structured forms, evidence attachments, draft/submit/return/approve states; only approved data feeds reporting.
9. Plantation records with follow-up survival checks (P1) distinguished from planting counts.

### 6.4 Donations (conditional)
10. Online donations **enabled only after** the eligibility gate in `14-legal-compliance-checklist.md` is cleared (12A/80G as applicable, gateway KYC, bank documentation, receipt wording review). Until then: donation information page + enquiry route only.
11. Webhook-verified, idempotent payment processing; receipts, refunds, reconciliation; foreign contributions disabled unless FCRA conditions are satisfied.

### 6.5 Administration
12. Role-based admin console: dashboard, users/roles, content, projects, campaigns, events, volunteers, institutions, impact, reports, (donations/finance when enabled), safeguarding (restricted), settings, audit log.
13. MFA for all admin-class roles; least privilege; geographic scope on records; full audit trail of sensitive actions.

## 7. Acceptance criteria — MVP

Derived from `03-functional-requirements.md`; test approach in `18-testing-strategy.md`.

1. A first-time visitor can, without any account: understand the two mission areas, find an active campaign, register for an event, read child-rights material in Hindi, and see the impact dashboard — all on a 375px viewport.
2. A volunteer applicant receives a status outcome (approved / declined / info requested) and, when approved, can be assigned and marked attended by staff; the applicant sees their status.
3. A programme manager can create a project, save it as draft, and it is **not** publicly visible until approved+published; the action is audit-logged.
4. A field worker submits a report with photo evidence; supervisor returns it with comments; resubmission approved; only then do the numbers enter aggregate reporting.
5. Draft/unapproved content of every type is inaccessible to the public (verified by automated tests).
6. No public page, API response, or file URL exposes: beneficiary personal data, submitter contact details, application records, or safeguarding information (automated negative tests).
7. Site is bilingual: EN/HI on all navigational and safety-critical surfaces; content items carry translation status.
8. Admin console enforces permissions server-side; a user without the finance role cannot reach donation endpoints even by direct request (negative tests).
9. WCAG 2.2 AA target: keyboard-complete critical journeys (volunteer application, event registration, content reading) with no focus traps; automated axe-core scans with zero critical violations on public templates.
10. Payment endpoints, if present at all pre-gate, return "not enabled" and are monitored.

## 8. Constraints

- **Legal:** DPDP Act 2023 + DPDP Rules 2025 (phased commencement: partial force 13 Nov 2025; consent-manager registration provisions 13 Nov 2026; **main obligations, including children's-data rules, 13 May 2027**); POCSO mandatory reporting; income-tax 12A/12AB & 80G regimes; FCRA for foreign contributions; IT Act intermediary expectations for published content. Legal citations and open items in `14-legal-compliance-checklist.md`.
- **Organisational:** small team, limited budget; bilingual content production capacity is a real constraint (EN-first with HI for safety-critical and priority content in MVP).
- **Technical:** web-only responsive; managed hosting; no on-prem infrastructure.
- **Data:** children's personal data minimised; no Aadhaar-based routine processes.

## 9. Assumptions (to confirm with MAITERYA)

A1. MAITERYA has at least one person who can act as content editor and one as programme owner for workflow testing. A2. Basic brand assets (logo, colour preference) exist or can be produced. A3. An official email address and domain can be provisioned for transactional email. A4. The organisation can designate a safeguarding focal point (required before any child-facing volunteer assignment feature is used). A5. Hosting budget of a few thousand rupees per month is available. Any unconfirmed item here is tracked in `19-risks-open-questions.md`.

## 10. Changes and versioning

This package is version-controlled in the repository (`docs/`). Changes after approval should be made as pull requests with the change log updated in `README.md` under this directory. Status moves from *Draft for review* to *Approved baseline* only when MAITERYA leadership signs off the executive summary (`00-executive-summary.md`).
