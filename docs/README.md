# MAITERYA Web Platform — Pre-Development Documentation Package

**Version:** 1.0 (Draft for review) · **Date:** 2026-12-26 · **Status:** awaiting MAITERYA leadership review

This directory contains the complete pre-development documentation package for the MAITERYA NGO web platform (India; mission areas: Climate Action and Child Rights). It was produced from the commissioning brief and the supplied feature recommendations after independent research and a challenge pass. The R1–R3 scope of the app has since been implemented (Next.js modular monolith) on top of this package, with SQLite as the interim platform store per the ADR-003 amendment; the Postgres schema in `11` remains the migration target.

**Start here:** [`00-executive-summary.md`](00-executive-summary.md)

## Document map

| # | Document | Purpose |
|---|---|---|
| 00 | [Executive summary](00-executive-summary.md) | MVP scope, decisions, risks, open questions — the review surface |
| 01 | [Product vision & overview](01-product-vision.md) | Problem, vision, principles, scope boundaries |
| 02 | [Product requirements document](02-prd.md) | Objectives, summary requirements, acceptance criteria, constraints |
| 03 | [Functional requirements](03-functional-requirements.md) | FR catalogue by module with IDs, priorities, acceptance criteria |
| 04 | [Non-functional requirements](04-non-functional-requirements.md) | Accessibility, performance, security, privacy, i18n, budget envelope |
| 05 | [Personas, roles & permissions](05-personas-roles-permissions.md) | Personas, role catalogue, permission matrix, scope model |
| 06 | [Complete feature specification](06-feature-specification.md) | Per-module behaviour, full role matrix, deferral rationale, flags |
| 07 | [User journeys & workflows](07-user-journeys-workflows.md) | 13 journeys with state diagrams and guardrails |
| 08 | [Sitemap & navigation](08-sitemap-navigation.md) | Route map, nav structure, page anatomy |
| 09 | [UI/UX guidelines & design direction](09-uiux-design-direction.md) | Design philosophy, system structure, bilingual/a11y UX |
| 10 | [System architecture & technology decisions](10-system-architecture.md) | Modular monolith, stack, 10 ADRs, repo structure, ops |
| 11 | [Database schema & entity relationships](11-database-schema.md) | Entity catalogue (SQL-level), ERD, status machines, retention map |
| 12 | [API & integration specification](12-api-integration-spec.md) | Endpoint catalogue, webhook contracts, third-party integrations |
| 13 | [Security, privacy & child safeguarding](13-security-privacy-safeguarding.md) | Threat model, platform security, safeguarding posture, privacy |
| 14 | [Indian legal & regulatory compliance checklist](14-legal-compliance-checklist.md) | Statutory gates (L-1…L-6), DPDP timeline, POCSO, sources |
| 15 | [Donation, finance & reporting workflows](15-donation-finance-reporting.md) | Gating, payment sequence, reconciliation, controls |
| 16 | [Admin dashboard specification](16-admin-dashboard-spec.md) | Module-by-module admin console behaviour |
| 17 | [Phased development roadmap](17-roadmap.md) | R1–R5 releases, dependency map, definition of done |
| 18 | [Testing strategy & acceptance criteria](18-testing-strategy.md) | Layers, security suite, traceability matrix, release ritual |
| 19 | [Risks, dependencies & open questions](19-risks-open-questions.md) | Risk register, dependencies, OQ list, decision log |
| 20 | [R4 accessibility audit](20-accessibility-audit.md) | WCAG 2.2 AA audit method, findings, fixes, manual checklist |
| 21 | [Operations runbooks](21-runbooks.md) | Deploy, backup/restore + drill, donation gate, incidents, DPDP requests |
| 22 | [DPDP wording review](22-dpdp-review.md) | Privacy notice + terms v1.1 wording findings and dispositions |
| 23 | [Launch checklist & gate decision](23-launch-checklist.md) | MVP acceptance, R4 close-out, finance checklist, donations OFF at launch |

## Conventions used across the package

- **Priorities:** P0 = MVP · P1 = after core stability · P2/P3 = future · "Deferred" = out of first releases with rationale.
- **Requirement IDs:** `FR-<MODULE>-<nnn>` (functional), `NFR-<AREA>-<nnn>` (non-functional), `R-xx` (risks), `OQ-xx` (open questions), `L-x` (legal gates), `ADR-nnn` (architecture decisions), `J-n` (journeys).
- **Naming:** "MAITERYA" per the brief; official spelling pending confirmation (OQ-01).
- **No registration is assumed:** every registration-dependent capability sits behind a gate documented in `14`.

## Change log

| Version | Date | Change |
|---|---|---|
| 1.0 (draft) | 2026-12-26 | Initial package for review |
| 1.1 | 2026-12-28 | R4 close-out additions: 20 accessibility audit, 21 runbooks, 22 DPDP wording review, 23 launch checklist & gate decision; roadmap status updated |
