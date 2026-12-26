# 04 — Non-functional Requirements

**Project:** MAITERYA Web Platform
**Document status:** Draft for review — v1.0
**Date:** 2026-12-26
**Related:** `10-system-architecture.md` (how these are met), `18-testing-strategy.md` (how they are verified)

---

## 1. Accessibility

| ID | Requirement | Target |
|---|---|---|
| NFR-ACC-001 | Conformance target | **WCAG 2.2 Level AA** for all user-facing pages |
| NFR-ACC-002 | Keyboard operability | Every interaction reachable and operable by keyboard; visible focus; no focus traps |
| NFR-ACC-003 | Screen-reader semantics | Correct landmark/heading structure; labels on all form controls; announcements for status messages |
| NFR-ACC-004 | Contrast | Text ≥ 4.5:1, large text ≥ 3:1 (non-text UI components 3:1) |
| NFR-ACC-005 | Low-bandwidth tolerance | Public pages usable on 3G-class connections; images lazy-loaded and sized; no blocking megabyte-scale scripts |
| NFR-ACC-006 | Hindi rendering | Hindi (Devanagari) typography tested across devices; no pixelated or overlapping glyphs |
| NFR-ACC-007 | Content readability | Plain-language target (upper-primary reading level for awareness content); glossary for legal terms |

Rationale: India's **Guidelines for Indian Government Websites (GIGW)** reference WCAG conformance and the **RPwD Act 2016 §40** empowers accessibility rules; a child-rights platform serving children with disabilities and rural users must treat accessibility as core, not a bolt-on. Treated as **mandatory best practice** for a private NGO site (statutory accessibility rules under RPwD §40 target government entities; conformance for a private site is a strong best practice and CSR-partner expectation).

## 2. Performance

| ID | Requirement | Target |
|---|---|---|
| NFR-PER-001 | Public page load | LCP ≤ 2.5s on 4G-class network (median, India field conditions) |
| NFR-PER-002 | Interaction responsiveness | INP ≤ 200ms for core interactions (registration form, language switch) |
| NFR-PER-003 | Admin console | First load ≤ 3s; lists paginate at ≤ 50 rows |
| NFR-PER-004 | API latency | p95 ≤ 500ms for reads, ≤ 800ms for writes (server-side, excluding gateway round-trip) |
| NFR-PER-005 | Static asset strategy | Server-rendered public pages; image optimisation pipeline (AVIF/WebP); CDN in front of assets |
| NFR-PER-006 | Search | ≤ 1s p95 for first 20 results at MVP volumes |

## 3. Security (summary; full treatment in 13)

| ID | Requirement |
|---|---|
| NFR-SEC-001 | HTTPS everywhere; HSTS; secure headers (CSP, frame-ancestors, etc.) |
| NFR-SEC-002 | Server-side authorisation on every protected operation; object-level + geographic-scope checks |
| NFR-SEC-003 | MFA mandatory for admin-class roles |
| NFR-SEC-004 | Audit log for sensitive actions: role changes, restricted-record access, publication, payment events |
| NFR-SEC-005 | Private object storage, signed short-lived URLs; upload validation (type, size, malware scan) |
| NFR-SEC-006 | OWASP Top 10 threat model maintained; dependency and container scanning in CI |
| NFR-SEC-007 | Secrets outside source control; environment-scoped credentials |
| NFR-SEC-008 | Rate limiting on public forms and auth endpoints |
| NFR-SEC-009 | Backups: encrypted, offsite; **tested restores** (not just backup jobs) |
| NFR-SEC-010 | Safeguarding data in a separately controlled schema with distinct credentials and access policies |

## 4. Privacy (summary; full treatment in 13–14)

| ID | Requirement |
|---|---|
| NFR-PRV-001 | Data minimisation by default in every form; review checklist before adding a field |
| NFR-PRV-002 | Purpose limitation; consent records (version + timestamp) for optional processing |
| NFR-PRV-003 | Retention schedule per data class with documented deletion/anonymisation |
| NFR-PRV-004 | No third-party trackers on child-related pages; analytics privacy-conscious and consent-aware |
| NFR-PRV-005 | DPDP-readiness by design (main obligations commence **13 May 2027**): notice, consent artefacts, principal-rights request handling, breach process documented before launch even though enforcement is phased |

## 5. Reliability and availability

| ID | Requirement | Target |
|---|---|---|
| NFR-REL-001 | Availability | ≥ 99.5% monthly for public site (managed hosting SLA) |
| NFR-REL-002 | RPO | ≤ 24h for content data; ≤ 1h for payment/donation records (if enabled) |
| NFR-REL-003 | RTO | ≤ 8h full restore from backup demonstrated |
| NFR-REL-004 | Error handling | User-friendly error pages; no stack traces or PII in error surfaces; monitoring alerts on 5xx spikes |
| NFR-REL-005 | Background job resilience | Email/webhook retries with exponential backoff and dead-letter visibility |

## 6. Localisation and i18n

| ID | Requirement |
|---|---|
| NFR-I18N-001 | i18n architecture from day 1: all UI strings externalised; ICU message format; locale-aware dates/numbers (Indian digit grouping) |
| NFR-I18N-002 | Content model bilingual (EN/HI linked, translation status) |
| NFR-I18N-003 | RTL-ready string handling not required (no RTL language planned) but no hardcoded concatenation that would block future languages |
| NFR-I18N-004 | Translation workflow: translator role + reviewer attribution for safety-critical content (cannot publish without reviewer) |

## 7. Auditability and compliance

| ID | Requirement |
|---|---|
| NFR-AUD-001 | Append-only audit log with actor, action, target, timestamp, before/after where relevant |
| NFR-AUD-002 | Publication events (project, campaign, content, impact metric) always audit-logged |
| NFR-AUD-003 | Audit log integrity (hash-chained entries) and restricted export |
| NFR-AUD-004 | Financial records immutable via correction entries, never in-place edits |

## 8. Maintainability and code quality

| ID | Requirement |
|---|---|
| NFR-MAINT-001 | TypeScript strict mode end-to-end; shared schemas/types between client and server |
| NFR-MAINT-002 | Versioned migrations in source control; schema changes reviewed |
| NFR-MAINT-003 | OpenAPI specification kept current with implementation; contract tests in CI |
| NFR-MAINT-004 | Module boundaries enforced (import rules); modular monolith — no premature microservices |
| NFR-MAINT-005 | Test coverage targets in `18-testing-strategy.md`; CI blocks merge on regression |
| NFR-MAINT-006 | Runbook: deploy, rollback, restore, rotate-secrets, incident escalation (`10` §10) |

## 9. Scalability (modest, honest)

| ID | Requirement |
|---|---|
| NFR-SCA-001 | Design capacity year 1: 10k–50k sessions/month; 5k–20k content pages; ~100–500 volunteer applications/month; event bursts of a few hundred registrations |
| NFR-SCA-002 | Architecture scales vertically + read replicas if needed; no microservices until justified |
| NFR-SCA-003 | Asset/storage growth planned via object storage lifecycle rules |
| NFR-SCA-004 | National expansion (more states, more languages) does not require schema redesign |

## 10. SEO and discoverability

| ID | Requirement |
|---|---|
| NFR-SEO-001 | Server-rendered public pages with canonical URLs; per-page metadata; OG/Twitter cards |
| NFR-SEO-002 | `sitemap.xml` + `robots.txt` generated from published content only |
| NFR-SEO-003 | Bilingual pages carry correct `hreflang` alternates |
| NFR-SEO-004 | Structured data (Organization, NGO, Event) where it aids discovery |

## 11. Observability

| ID | Requirement |
|---|---|
| NFR-OBS-001 | Centralised error tracking (Sentry-class) with PII scrubbing |
| NFR-OBS-002 | Request logging with request-ID correlation; no sensitive payloads logged |
| NFR-OBS-003 | Uptime monitoring on public routes and admin login |
| NFR-OBS-004 | Analytics: privacy-conscious, cookie-consent-aware, **excluding child-related pages** from tracking |

## 12. Budget envelope (India-realistic)

Directional constraint guiding architecture (assumptions, to be confirmed with MAITERYA):

- Managed Next.js hosting (Vercel-class or equivalent) + managed Postgres + object storage + email provider ≈ ₹3,000–₹15,000/month depending on traffic and region choices.
- Sentry free/open tiers acceptable at start.
- Architecture must remain one deployable web app + one database to respect this envelope; anything requiring a dedicated ops person is out.
