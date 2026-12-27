# 13 — Security, Privacy and Child Safeguarding Requirements

**Project:** MAITERYA Web Platform
**Document status:** Draft for review — v1.0
**Date:** 2026-12-26
**Related:** `14-legal-compliance-checklist.md` (legal gates), `10-system-architecture.md` (ADR-005/006/007), `16-admin-dashboard-spec.md` (admin controls)

---

## 1. Threat model (summary)

Assets: children's safety and personal data; volunteer/donor personal data; financial records and payment integrity; organisational reputation; platform availability.

| # | Threat | Vector | Primary mitigations |
|---|---|---|---|
| T1 | Grooming/contact with children through the platform | Public profiles, messaging, comments | No child accounts; no public messaging/comments; no child-identifiable media without consent records; help pages carry no interaction channels |
| T2 | Unauthorised access to beneficiary/safeguarding data | Broken access control, admin compromise | Deny-by-default engine; SG schema separation; MFA admin-class; access logging; periodic review |
| T3 | Donation fraud (fake payment, fake site) | Webhook forgery, redirect manipulation | Signature verification, server-side status re-fetch, idempotency; HTTPS/HSTS; official-channel comms |
| T4 | Data breach of PII stores | SQLi, storage exposure, backups | Parameterised ORM; private buckets; encrypted backups; least-privilege creds |
| T5 | Malicious uploads | Evidence/media upload path | MIME allowlist, size caps, content sniffing, malware scan, EXIF strip |
| T6 | Enumeration/scraping | Sequential IDs, permissive reads | UUIDs internal; slugs only; rate limits; honeypots |
| T7 | Privilege creep / insider misuse | Role grants, scope drift | Audit-logged grants; quarterly reviews; scope expiry (12 months default) |
| T8 | Compliance failure (child data processing without lawful basis) | Feature growth | Data-minimisation review checklist per feature; DPDP obligations (May 2027) tracked in `14` |
| T9 | Availability loss (hosting, DB) | Misconfig, unrecoverable backups | Managed hosting SLA; PITR + tested restores (NFR-REL-003) |
| T10 | Reputational (fake impact numbers) | Process failure | Verification workflow; correction trail; no direct edits of published metrics |

## 2. Platform security requirements

1. **Transport & headers:** HTTPS everywhere, HSTS preload; CSP (script-src allowlists, no inline scripts), `frame-ancestors 'none'`, referrer-policy, permissions-policy minimal.
2. **Sessions:** HTTP-only Secure SameSite=Lax cookies; opaque DB-backed tokens with rotation on privilege change; idle/absolute limits per risk class; server-side revocation on suspension/separation.
3. **Authentication:** email verification; breached-password checks; rate-limited login with lockouts; MFA (TOTP) mandatory for admin-class (FR-AUTH-006); recovery codes one-time, shown once.
4. **Authorisation:** every protected operation passes `can(user, capability, record)`; object-level ownership/assignment checks; geographic scope; deny-by-default with alert on unknown capability.
5. **Input/output:** Zod validation everywhere; output encoding by construction (framework); no raw HTML rendering (sanitised rich-text allowlist in CMS).
6. **Files:** private storage default; signed short-TTL URLs; upload allowlist (MIME + sniff); size caps; ClamAV-class scan hook; EXIF stripped at ingest; consent gate for child-identifiable media.
7. **Rate limiting & abuse:** per route-class limits (`12` §7); lockouts; honeypots; timing checks on public forms.
8. **Secrets & config:** environment-scoped secrets in provider secret store; no secrets in repo; rotation runbook; scoped DB credentials (app vs SG vs jobs).
9. **Audit:** append-only `audit_log` with actor/action/target/before/after/reason/request-id; hash-chained nightly; restricted viewer/export.
10. **Backups:** encrypted at rest + in transit; PITR plus daily logical dumps to separate storage; **restore drills quarterly** (documented result).
11. **Dependencies:** lockfiles pinned; weekly dependency audit (OSV/npm audit); container/base-image scanning; upgrade policy documented.
12. **Monitoring & response:** Sentry-class with PII scrubbing; alerting on 5xx spikes, webhook failures, lockout storms; incident runbook with severity ladder, roles, comms templates (breach → DPDP Board notification process when obligations commence — see `14` §3).

## 3. Child safeguarding requirements (product-level)

**Principle: the platform must never become a vector for harm, and must make good safeguarding practice easy and bad practice impossible.**

1. **No child accounts** in MVP; registration is operational-only; no age-verification theatre — simply no child-directed registration flows.
2. **No child personal data in programme tables:** field reports carry aggregates only; no beneficiary names anywhere in main schema (schema check is part of release review).
3. **Adult-to-child contact channels: none.** No comments, DMs, forums, "chat with a volunteer", "child ambassador" features — current or future default.
4. **Child-facing volunteer gate:** induction training record + `sg.child_facing_authorisations` flag (server-enforced, FR-VOL-005); automatic suspension path on any safeguarding concern.
5. **Help surfaces:** verified official contacts (Child Helpline **1098**, ERSS **112** — verified via MWCD sources, see `14` §9) with clear "this website is not an emergency service" framing; **no public abuse-report form** (routes to statutory channels instead).
6. **POCSO awareness in product terms:** staff procedures must route suspected POCSO offences to police/SJPU as required by law; platform copy must never suggest "report to us first". Any referral-logging feature (off by default) is a parallel internal record, not a substitute for statutory reporting.
7. **Media consent regime:** identifiable-child media requires a `consent_records` entry (guardian consent, scope, expiry) before any public attachment — enforced at CMS and report-generation layers; consent expiry suppresses public use automatically.
8. **SG data isolation:** separate schema + credentials (ADR-006); every SG access logged; no exports of identifiable SG data except by the safeguarding officer under logged action.
9. **Safeguarding policy as published artifact:** policy, code of conduct, procedure summary published and versioned; acknowledgement tracked for volunteers and staff.
10. **Story-publication rule:** no "success story" pipeline that bypasses the media-consent check — the CMS attachment rule makes it structurally impossible.

## 4. Privacy requirements (DPDP-aligned, India)

Design now for obligations that commence **13 May 2027** (verified timeline, `14` §3), so no retrofit is needed:

1. **Notice & consent artefacts:** privacy notice versioned; consent records (what was consented, version, timestamp) captured at every form where optional data is collected; no bundled consents.
2. **Data minimisation:** every new field passes a "why do we need this" review (checklist item in PR template); forms collect the minimum for the purpose.
3. **Purpose limitation:** donation data never reused for unrelated marketing; volunteer application data retained for engagement only.
4. **Principal rights readiness:** export request (P1), correction via profile, deletion request path with retention-law guardrails (finance records kept for statutory periods, explanation surfaced).
5. **Children's data:** DPDP treats under-18 data as children's data with verifiable parental consent and no tracking/targeted-ads obligations for children — the product's posture is *don't collect it at all* in MVP; any future child-data programme feature requires the consent workflow + legal review before build (gate documented in `14` §3).
6. **No behavioural tracking on child-related pages:** analytics blocklist enforced at route class; no third-party ad pixels anywhere.
7. **Breach process:** documented incident ladder; when DPDP breach-notification obligations apply, the process (assess → notify Board/persons per law) is in the runbook, not improvised.
8. **Cross-border:** hosting region choice documented; if personal data is processed outside India, DPDP transfer conditions are a launch review item (`14` open question).

## 5. Donation security

Full workflows in `15`; security-relevant rules: payment intents server-created only; webhook signature + status re-fetch + idempotency; receipts issued only from verified payment orders; reconciliation is a daily job with unmatched-transaction alerts; donation gate cannot be enabled without gate metadata (ADR-005); foreign-source attempts logged and rejected pre-FCRA-gate.

## 6. Application-level security testing

Mapped to `18-testing-strategy.md`: OWASP Top-10 checklist per release; automated negative authorisation tests (every privileged endpoint probed with under-privileged sessions); upload fuzzing; session/token lifecycle tests; webhook forgery/replay tests in staging with gateway sandbox.

## 7. Retention, deletion and data lifecycle

Retention map in `11` §6 (source of truth); execution rules: scrub jobs run monthly; personal-data deletion requests assessed against statutory retention (finance 8-year class, audit 7-year); anonymisation replaces identity fields with `anonymised:<id>` markers preserving aggregates; SG records follow the written safeguarding policy's retention; media consent expiry triggers public-use suppression automatically.

## 8. Operations security

Quarterly access reviews (audit export); admin account inventory; MFA enrollment enforced; separation checklist (revoke roles/sessions/assignments; scrub profile); vendor list with data-processing inventory; annual security review (self-assessment checklist; external pen-test when budget allows — flagged as recommended, not budgeted).

## 9. Backlog of security user-stories (implementation seed)

- As a safeguarding officer, I can suspend a volunteer's child-facing authorisation instantly, and pending assignments auto-block.
- As an admin, I cannot enable donations without entering gate metadata (registration numbers, approver).
- As a finance user, I see unmatched gateway transactions and can act on them.
- As a super_admin, break-glass access requires a reason and is flagged in the audit review view.
- As any staff user, my session dies when my roles change (token rotation).
