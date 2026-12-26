# 00 — Executive Summary

**Project:** MAITERYA Web Platform — Pre-Development Documentation Package
**Document status:** Draft for review — v1.0
**Date:** 2026-12-26
**Prepared as:** Senior Product Architect / NGO Technology Consultant / Solution Architect engagement deliverable

---

## 1. What this package is

A complete pre-development documentation set for MAITERYA's web platform, produced after: (a) analysis of the supplied brief and feature recommendations, (b) independent research on Indian NGO platforms, government initiatives and the applicable legal/regulatory landscape (sources with URLs and access dates in `14` §9), and (c) a challenge pass on the reference recommendations — adding, removing, simplifying and postponing with reasoning (consolidated in `06` §17).

It is organised into 20 documents (00–19) covering every item in the commissioning brief. Nothing has been built; this is the review checkpoint the brief asked for.

## 2. Recommended MVP scope (in one paragraph)

A single responsive web application (Next.js + TypeScript, modular monolith, PostgreSQL) with: a public bilingual EN/HI website covering both mission areas, programme/project/campaign/event pages, a knowledge centre, a verified help centre (1098/112), environmental-concern reporting, a volunteer application-and-review system, event registrations, an admin console with roles/permissions/audit, and a public impact dashboard fed only by approved records. Field-report operations and certificates follow in the next release; the donation engine ships **built but dormant** behind a legal gate — donations go live only after registration evidence and gateway onboarding are verified.

## 3. Major decisions (full ADRs in `10`)

| Decision | Rationale (short) |
|---|---|
| One web app, no native apps, no microservices | Small-team reality; API-disciplined core keeps future mobile reuse cheap (ADR-001/002) |
| Donations behind a metadata-enforced gate (ADR-005) | No tax/registration assumptions permitted; "enabled by accident" is made structurally impossible |
| Impact dashboard from verified records only | Trust is the product; self-reported activity is separated and labelled |
| Child-safety posture: no child accounts, no child personal data, no messaging, aggregate-only beneficiary records, media-consent regime | Safeguarding is structural, not a policy page (`13` §3) |
| Safeguarding data in a separate schema with separate credentials | Real isolation at NGO scale (ADR-006) |
| EN/HI day-one architecture with CI-enforced chrome parity | National audience on low-end Androids; retrofit is expensive |
| WCAG 2.2 AA as internal mandate | Child-rights platform serving children with disabilities + rural users |

## 4. How the reference recommendations were challenged

Added: legal-gate machinery, media-consent registry, certificate public verification, impact-correction trail, safeguarding schema separation. Simplified: attendance (manual marking, QR deferred), campaign progress (curated, clearly labelled — never auto-computed from self-reports), CSR (enquiry-first). Postponed: leaderboards/gamification, WhatsApp automation, eco-club workspaces, offline/native apps, maps, AI search — each with reason in `06` §17. Removed (not recommended at all): public abuse-report inbox, live volunteer tracking, any adult-to-child messaging.

## 5. Compliance position (evidence-based, dated)

DPDP Act/Rules phased commencement verified: **13 Nov 2025** (partial), **13 Nov 2026** (consent managers), **13 May 2027** (main obligations incl. children's data) — the design targets May-2027-readiness now. FCRA gating before any foreign funds (hard-coded rejection until cleared). 80G claims only with valid approval (copy auto-coupled to gate metadata). POCSO: statutory-reporting routing baked into help-centre and safeguarding procedure; the platform is never an intermediary. 12AB/80G carry 5-year validity cycles — tracked. **None of MAITERYA's registrations are assumed** — see gates L-1…L-6 in `14`.

## 6. Top risks and open questions

Risks: R-01 registrations missing/delayed (gated, so non-blocking for MVP), R-02 bilingual reviewer capacity (phased scope), R-04 child-facing activity before safeguarding readiness (structurally gated), R-05 gateway KYC friction, R-12/R-13 key-person and scope creep.

Open questions needing MAITERYA's answer (full list `19` §3): official brand spelling (OQ-01); MVP launch-window definition (OQ-02); long-term code ownership (OQ-03); actual registration inventory (OQ-04); child-facing activity plans in the first six months (OQ-09).

## 7. Recommended next steps

1. **Review this package** against the open questions above; approve or amend scope.
2. Confirm registration inventory and safeguarding officer designation (gates + A4).
3. Freeze decisions pending in `19` §4 (hosting provider, gateway, launch-with/without-donations intent).
4. Kick off R1 (Foundation) per `17` — the first milestone is the shared foundation: database, auth, permissions, geography, CMS, public site shell, admin shell.

## 8. Reading map

| If you want... | Read |
|---|---|
| The one-paragraph plan | This page |
| Full product scope | `01`, `02`, `06` |
| What's legally required and what's gated | `14` (checklist), `13` (safeguarding/privacy) |
| How money is handled | `15` (workflows), `11` (finance schema) |
| How it's built | `10` (architecture + ADRs), `11` (schema), `12` (API) |
| How quality is proven | `18` (testing), `02` §7 (acceptance) |
| Timeline & phasing | `17` |
| What needs your decision | `19` |
