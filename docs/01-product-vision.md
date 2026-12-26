# 01 — Product Vision and Project Overview

**Project:** MAITERYA Web Platform (pre-development documentation)
**Document status:** Draft for review — v1.0
**Date:** 2026-12-26
**Owner:** Product / Architecture (to be confirmed with MAITERYA leadership)

---

## 1. Organisation context

MAITERYA is a registered non-governmental organisation in India working across two mission areas:

1. **Climate change and environmental sustainability** — plantation, waste management, water conservation, clean-up drives, environmental awareness in schools and communities.
2. **Child rights, education and protection** — rights awareness, education access, prevention of child labour and child marriage, safety education for children, parents and educators.

The platform described in this package is the organisation's **single web application**: a public-facing website plus a secure, role-based workspace for MAITERYA's team, volunteers and institutional partners.

> **Verification note:** MAITERYA's specific statutory registrations (12A/12AB, 80G, CSR-1, FCRA, NGO Darpan) are **not assumed anywhere in this package**. Every capability that depends on a registration is gated and listed in `14-legal-compliance-checklist.md`. Names, registrations and figures must be confirmed with the organisation before launch.

The spelling "MAITERYA" is used throughout this package, following the project brief. The accompanying blueprint file uses "Maiterya". The official spelling must be confirmed before any brand-facing work begins (see `19-risks-open-questions.md`, OQ-01).

## 2. Problem statement

Indian NGOs of MAITERYA's size typically face four recurring problems that a website alone does not solve:

- **Discovery without participation.** People who want to act on climate or child-rights causes cannot easily find a trustworthy local organisation, understand what it actually does, or join its work.
- **Operational overload.** Volunteer applications arrive by phone, WhatsApp and paper; event registrations, attendance and field reports are tracked in spreadsheets; nothing is auditable.
- **Unverifiable impact.** Numbers shown to donors and partners often cannot be traced to reviewed evidence, which weakens trust and CSR partnerships.
- **Compliance exposure.** Donation handling, child-related data and safeguarding duties carry legal obligations (DPDP Act 2023 and DPDP Rules 2025, POCSO, FCRA, income-tax registrations) that informal tools cannot enforce.

The platform's purpose is to solve all four inside one maintainable product rather than four disconnected ones.

## 3. Product vision

> MAITERYA's platform is a **digital home for climate action and child rights in India**: a place where anyone can learn how the causes work, join campaigns and events as a volunteer, contribute where legally permitted, and see verified evidence of the results their participation helped create.

The platform supports the full operating cycle of the NGO:

1. **Publish** programmes, campaigns, events and learning resources (bilingual English/Hindi).
2. **Invite** individuals, schools, community groups and companies to participate.
3. **Manage** volunteers, registrations, field activity and attendance with auditable records.
4. **Verify** programme results through review and approval workflows.
5. **Demonstrate** transparent, evidence-backed impact to the public, donors and partners.

## 4. Product principles

These principles are decision filters. When a design question arises, the answer that best satisfies them wins; when they conflict, the higher-numbered principle is overridden by the lower-numbered one (1 beats 2 beats 3, and so on).

| # | Principle | Practical meaning |
|---|---|---|
| 1 | **Child safety is non-negotiable** | Any feature that could expose, collect or infer children's personal data, or create adult-to-child contact channels, is designed out or gated behind safeguarding controls (see `13-security-privacy-safeguarding.md`). |
| 2 | **Public by default, private where necessary** | All awareness content, project pages, campaigns, events and impact data are readable without login. Personal, financial and safeguarding data are protected by server-side permissions. |
| 3 | **Impact must be verifiable** | No number appears on the public impact dashboard unless it traces to an approved record with evidence, unit, definition and reporting period. Self-reported activity is always labelled as such. |
| 4 | **Practical for a small team** | The NGO has limited staff, budget and technical capacity. One web app, one database, managed hosting, minimal moving parts. Complexity must earn its place. |
| 5 | **India-first** | States and districts as the geographic spine, English and Hindi from the start, UPI-first payment thinking (when enabled), Indian legal framework as the compliance baseline, low-bandline-friendly pages. |
| 6 | **Lawfulness before features** | Donations, foreign contributions, child data processing and CSR engagement each stay switched off until the corresponding legal gate is cleared (`14-legal-compliance-checklist.md`). |
| 7 | **Evidence over assumption** | Where facts could not be verified during this documentation phase, they are marked as assumptions or open questions — never presented as established. |

## 5. Product shape: one application, two experiences

```mermaid
flowchart LR
    subgraph Public["Public experience — no login required"]
        P1[Mission & organisation]
        P2[Climate Action & Child Rights sections]
        P3[Projects, campaigns, events]
        P4[Knowledge centre]
        P5[Impact dashboard]
        P6[Forms: volunteer, contact,\nenvironmental concern, partnership]
    end
    subgraph Secure["Authenticated workspace — role-based"]
        A1[Volunteer & supporter self-service]
        A2[Field & programme operations]
        A3[Finance — gated]
        A4[Content & admin]
        A5[Safeguarding — restricted]
    end
    Public -->|registration or login| Secure
    Secure -->|publish approved content| Public
```

Key shape decisions:

- **One responsive web application.** No native mobile apps, no separate volunteer/donor apps in the first releases. The architecture keeps a clean API so a future mobile client can reuse the same backend.
- **One identity system with composable roles.** A person can be a volunteer and a donor; a programme manager can also be a field worker. Permissions attach to roles, and geographic scope attaches to the person's assignment.
- **Programmes → projects → campaigns → events** is a strict hierarchy of concepts (sustained work → defined effort → public-facing initiative → time-bound activity). Ambiguity between these is the most common modelling failure in NGO platforms and is resolved in `11-database-schema.md`.

## 6. Scope boundaries

### In scope for the platform overall

Public information and learning; environmental concern reporting; bilingual knowledge centre; programmes/projects/campaigns/events; volunteer lifecycle (application → approval → assignment → hours → certificates); institutional partnership enquiries; field reporting with approval workflow; impact indicator ledger with verification; conditional donation processing (gated); admin console with roles, permissions, audit logging; notifications (email in-app, SMS/WhatsApp later).

### Explicitly out of scope (first releases)

Native Android/iOS apps; separate apps per audience; public user-to-user messaging or social features; adult-to-child messaging of any kind; public child profiles or directories; public child case-management or unrestricted abuse-report inboxes; live volunteer tracking; predictive climate analytics; microservices architecture; complex automated CSR compliance workflows. The full deferral list with rationale is in `06-feature-specification.md` §17 and `17-roadmap.md`.

## 7. Stakeholders and their primary interests

| Stakeholder | Primary interest in the platform |
|---|---|
| MAITERYA leadership | Mission credibility, transparent reporting to board and regulators, low operating cost |
| Programme staff | Manage projects and events without spreadsheet chaos |
| Volunteers | Find opportunities, be trusted with meaningful tasks, get recognised |
| Donors and supporters | Give safely, see what their money achieved, receive correct receipts |
| Schools and teachers | Reliable, safe programme partners; classroom-ready materials |
| CSR / corporate partners | Auditable utilisation and impact evidence for CSR reporting |
| Children and parents | Free, safe, accessible educational material; clear routes to help (1098/112) |
| Regulators and auditors | Compliance with DPDP, income-tax, FCRA and safeguarding expectations |

## 8. Success measures (product-level)

These are directional measures for the first 12 months after launch; targets to be set with MAITERYA once baseline activity data exists:

- **Reach:** monthly organic sessions on knowledge-centre content; share of traffic from Hindi-language pages.
- **Participation:** volunteer applications submitted → approved → assigned at least once; event registration conversion from project pages.
- **Operations:** percentage of field activities recorded through the platform (vs. retrospectively entered); median time from field submission to supervisor approval.
- **Trust:** every public impact metric traceable to an approved record (compliance measure, target 100%); zero child-personal-data incidents.
- **Financial:** donation completion rate once the payment gate opens; receipt issuance and reconciliation cycle accuracy (100% matched).

## 9. How this package is organised

| Document | Covers |
|---|---|
| `00-executive-summary.md` | Read-first summary: MVP scope, decisions, risks, open questions |
| `01`–`02` | Vision and PRD |
| `03`–`04` | Functional and non-functional requirement catalogues |
| `05` | Personas, roles, permission matrix |
| `06` | Complete feature specification (per module) |
| `07`–`09` | Journeys, sitemap, UI/UX direction |
| `10`–`12` | Architecture, ADRs, database schema, API and integrations |
| `13`–`14` | Security/privacy/safeguarding and the legal compliance checklist |
| `15`–`16` | Donation/finance workflows and admin dashboard specification |
| `17`–`19` | Roadmap, testing strategy, risks and open questions |

Research sources used across this package, with access date 2026-12-26, are listed in `14-legal-compliance-checklist.md` §9.
