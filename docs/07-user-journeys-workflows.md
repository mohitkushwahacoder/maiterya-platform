# 07 — User Journeys and Workflows

**Project:** MAITERYA Web Platform
**Document status:** Draft for review — v1.0
**Date:** 2026-12-26
**Related:** `03-functional-requirements.md`, `06-feature-specification.md`, `08-sitemap-navigation.md`

---

## 1. Journey index

| # | Journey | Actor | Phase |
|---|---|---|---|
| J1 | Discover and explore (no account) | Public visitor | P0 |
| J2 | Learn in the knowledge centre (bilingual, anonymous) | Public visitor / child | P0 |
| J3 | Seek help (child-rights help centre) | Concerned adult or young person | P0 |
| J4 | Report an environmental concern | Public visitor | P0 |
| J5 | Volunteer: apply → review → assignment → certificate | Volunteer + reviewer | P0/P1 |
| J6 | Register for an event | Volunteer/supporter | P0 |
| J7 | Publish a project (content lifecycle) | Programme manager | P0 |
| J8 | Field report submission and approval | Field worker + supervisor | P1 |
| J9 | Impact: observation → verification → public dashboard | Field team + reviewer | P1 |
| J10 | Donation (post-gate) | Donor + finance | P1 (gated) |
| J11 | Institutional / CSR enquiry | Partner + partnership manager | P0/P2 |
| J12 | Safeguarding escalation | Any user → safeguarding officer | P0 (procedure) |
| J13 | Content translation workflow | Content editor + reviewer | P0 |

## 2. Journey specifications

### J1 — Discover and explore

1. Visitor lands on `/` (from search, social or word of mouth) on a phone.
2. Hero states the two mission areas and offers three actions: **Explore our work · Volunteer · Donate**.
3. Visitor opens `/our-work` → `/climate` or `/child-rights` → a programme → a project page.
4. Project page shows: what, where, since when, objectives, milestones, updates, how to participate.
5. Visitor checks `/impact` — sees only verified figures with definitions and periods.
6. Exit or conversion: volunteer application, event registration, enquiry, or donation info.

**Success criteria:** zero login prompts; every page < 2.5s LCP on 4G; no dead ends (every mission page links to concrete next actions); Hindi switcher works on all chrome.

### J2 — Learn (knowledge centre)

1. Visitor opens `/knowledge`, filters by mission area and category.
2. Opens an explainer; language switcher offers HI counterpart (or "translation in progress").
3. Downloads a poster/worksheet (resource type).
4. (Child persona, P2 in `05`): no trackers fire; no registration prompts; help links persistent in the child-rights section.

**Guardrails:** analytics disabled on child-rights pages; safety-critical articles display reviewer attribution and last-reviewed date.

### J3 — Seek help

1. User opens `/child-rights/get-help` from any child-rights page footer or the persistent help link.
2. Page presents: **Child Helpline 1098**, **ERSS 112**, and other verified contacts with when-to-use guidance, bilingual, reading-level appropriate.
3. Page states clearly: this website is **not an emergency service**; for immediate danger call 112/1098.
4. MAITERYA safeguarding contact displayed for programme-related concerns, with what happens next.
5. No login, no form required, no data captured beyond anonymous page view.

**Guardrails:** this page must never require registration; it is excluded from analytics; content is safety-critical category (reviewer-gated).

### J4 — Report an environmental concern

```mermaid
flowchart LR
    A[Public form:\ncategory, description, place, date,\noptional photo/contact, consent] --> B[Submitted]
    B --> C[Under review]
    C -->|info needed| D[Needs info]
    D -->|reply via email if provided| C
    C -->|accepted| E[Assigned to project/team]
    E --> F[Action recorded]
    F --> G[Closed]
    G -.->|optional anonymised story| H[Knowledge centre post]
```

- Submitter receives a ticket number; status check at `/concerns/status/<ticket>` (no personal data displayed).
- Review never exposes submitter identity in any public artifact.
- Photo evidence private by default; public reuse only after consent-tag check.

### J5 — Volunteer lifecycle

```mermaid
stateDiagram-v2
    [*] --> Applicant: public form (no account)
    Applicant --> Approved: reviewer approves
    Applicant --> Declined: reviewer declines
    Applicant --> InfoRequested: reviewer asks
    InfoRequested --> Applicant
    Approved --> Onboarded: CoC acknowledgement + profile
    Onboarded --> Assigned: assignment to event/project
    Assigned --> Participated: attendance recorded
    Participated --> Certified: certificate issued (P1)
    Onboarded --> Inactive
```

- Approval email invites account creation (email-verified) and grants `volunteer` role.
- Any `child-facing` assignment route is blocked until induction training record + authorisation flag exist (server-enforced).
- Hours derive only from attendance or approved field reports.

### J6 — Event registration

1. User opens `/events/:slug`; sees capacity, eligibility, instructions.
2. "Register" → login/registration prompt (only here, never for browsing).
3. Registration confirmed server-side (atomic capacity check); confirmation email.
4. Reminder before the event; cancellation notice if the event is cancelled.
5. Staff mark attendance (P1); certificate becomes available (P1).

**Edge cases:** full event shows waitlist-less "registrations closed" state (waitlist P2); duplicate registrations blocked; cancellation frees capacity immediately.

### J7 — Publish a project

```mermaid
stateDiagram-v2
    [*] --> Draft
    Draft --> InReview: submit
    InReview --> Approved: reviewer approves
    InReview --> Draft: returned with comments
    Approved --> Published: publish (audit-logged)
    Published --> Active
    Active --> Paused
    Paused --> Active
    Active --> Completed: final report + indicators closed
    Completed --> Archived
```

- Only `Published+` states are publicly visible (enforced by API, not just UI).
- Every transition stores actor + timestamp; reversals require comment.
- Budget visibility flag controls what financial info (if any) shows publicly.

### J8 — Field report approval

1. Field worker opens assigned activity in `/app/field-reports`.
2. Fills structured form (aggregate counts only — no beneficiary names), uploads evidence; autosave keeps drafts.
3. Submits; supervisor gets task notification.
4. Supervisor approves, or returns with comments (state returns to worker).
5. Approved report feeds: project progress, verified indicator observations (J9), volunteer hours (if applicable).
6. **Unapproved reports never influence public numbers.**

### J9 — Impact pipeline

```mermaid
flowchart LR
    A[Approved field report /\nattendance record] --> B[Observation:\nindicator, period, value, evidence]
    B --> C[Verification by\nauthorised reviewer]
    C -->|approved| D[Aggregate for period]
    C -->|rejected| B
    D --> E[Public dashboard tile:\nvalue, unit, definition,\nperiod, verified badge]
    D -.-> F[Correction creates new version\nwith reason; old value marked corrected]
```

- Self-reported tracker data flows into a **separate, clearly-labelled** display path (never merges with verified aggregates).
- People-reached estimates must carry their deduplication policy (e.g. "unique per programme quarter").

### J10 — Donation (post-gate only)

Full sequence, actor-by-actor, is in `15-donation-finance-reporting.md` §3. Summary:

1. Donor picks purpose (general or earmarked project where allowed) and amount.
2. Backend creates a **payment order** (idempotency key) → gateway session.
3. Donor completes payment (UPI/card/netbanking).
4. Gateway posts signed webhook → backend verifies signature, replay-window, amount/currency match → marks payment order paid → creates donation + emits receipt email (async job).
5. Donor account shows history/receipts; reconciliation job matches ledger to gateway statement.

**Hard rules:** redirect alone never marks success; duplicates are no-ops; foreign sources rejected pre-gate (FCRA gate L-4).

### J11 — Institutional / CSR enquiry

1. Partner opens `/partners` (or `/contact` route) → appropriate form.
2. Enquiry lands in the partnership queue with internal SLA.
3. Partnership manager records follow-ups; converts to institution record (P1).
4. Pre-CSR-portal (P2): reports delivered as documents generated from platform data.

### J12 — Safeguarding escalation (procedure-first)

1. Any user or staff observes a concern involving a child.
2. Procedure (published policy): report immediately to the designated safeguarding officer; for offences under POCSO, **statutory reporting to police/SJPU is mandatory and must not be delayed** — the platform routes people to statutory channels and the officer's contact, and never positions itself as a reporting channel.
3. The platform's role: policy visibility, training/authorisation records, and (only if `sg_referrals_enabled` and procedure approved) a minimal internal referral log with restricted access.
4. If the concern involves a volunteer/staff member: authorisation flag suspended automatically pending review.

**Normative:** no public report form for child abuse; no identifiable child data stored; access to referral records logged.

### J13 — Translation workflow

1. Editor creates EN content; requests HI translation (status `requested`).
2. Translator (assigned role) produces draft (`in_progress`); machine-assisted allowed but flagged.
3. Reviewer checks meaning, terminology, reading level → `reviewed`.
4. Publish: HI counterpart links to EN via `hreflang`; untranslated pages show graceful notice.

Safety-critical categories require reviewer attribution in both languages before publication.

## 3. Cross-journey rules

1. **Publication gate applies everywhere:** nothing draft/unreviewed is publicly reachable — projects, campaigns, events, content, impact.
2. **Aggregate-only rule:** beneficiary data appears as counts, never identities, in every artefact (reports, dashboards, exports).
3. **Consent visibility rule:** identifiable-child media cannot attach to public artefacts without a valid consent record — enforced in CMS, reports and story publishing.
4. **Audit trail rule:** every state transition of a governed object stores actor, timestamp, and (where applicable) reason.
5. **Bilingual surfaces rule:** UI chrome fully bilingual; safety-critical content bilingual before publication of the EN version is permitted to stand alone.

## 4. Journey → acceptance criteria mapping

| Journey | Acceptance criteria (MVP unless noted) |
|---|---|
| J1 | No login prompts; LCP target met; three persistent CTAs |
| J2 | Bilingual switch works; downloads served with correct metadata; zero trackers on child-rights pages |
| J3 | Help contacts visible without login; statutory framing present |
| J4 | Ticket status works; no submitter data exposure; workflow states enforced |
| J5 | Statuses communicated; child-facing gate enforced by negative test |
| J6 | Capacity enforced; duplicate blocked; confirmation delivered |
| J7 | Draft invisible publicly; transitions audit-logged |
| J8 (P1) | Unapproved data excluded from aggregates (negative test) |
| J9 (P1) | Dashboard shows definition/unit/period/badge; corrections versioned |
| J10 (P1, gated) | Webhook verified/idempotent; reconciliation 100% match |
| J11 | Enquiry routed; SLA visible internally |
| J12 | Procedure published; officer contact visible; no public abuse-report form exists |
| J13 | hreflang correct; safety-critical reviewer attribution enforced |
