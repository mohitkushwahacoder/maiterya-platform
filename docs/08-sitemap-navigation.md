# 08 — Sitemap and Application Navigation

**Project:** MAITERYA Web Platform
**Document status:** Draft for review — v1.0
**Date:** 2026-12-26
**Related:** `06-feature-specification.md` §14, `09-uiux-design-direction.md`

---

## 1. Route map (canonical)

Routes are lowercase, hyphenated slugs. `:slug` = public slug; `:id` = internal identifier never exposed. Language prefix strategy: default no-prefix (EN) + `/hi/...` prefix for Hindi (or cookie+hreflang strategy — final call in implementation ADR; both supported by the route table below).

### 1.1 Public site

```text
/                           Home
/about                      About MAITERYA (mission, governance, transparency)
/our-work                   Mission areas overview
/climate                    Climate Action landing
/climate/programmes         Climate programmes
/climate/projects           Climate projects (filterable)
/child-rights               Child Rights landing
/child-rights/resources     Educational resources (Know Your Rights)
/child-rights/get-help      Verified help & emergency contacts (1098/112)
/programmes                 All programmes
/projects                   All projects (filters: mission, state, status)
/projects/:slug             Project detail
/campaigns                  Campaign listing
/campaigns/:slug            Campaign detail
/events                     Events listing (upcoming/past)
/events/:slug               Event detail (+ registration)
/knowledge                  Knowledge centre (search, categories)
/knowledge/:slug           Article/resource detail
/impact                     Public impact dashboard
/concerns                   Environmental concern reporting info
/concerns/status/:ticket    Concern status check (no PII)
/volunteer                  Volunteer info + application form
/get-involved               Get involved overview (volunteer/partner/donate)
/partners                   School, institution & CSR partnerships
/donate                     Donation information / flow (gate-dependent)
/verify/:certificateId      Certificate verification (public)
/contact                    Contact & general enquiry
/privacy                    Privacy notice
/terms                      Terms of use
/policies/:slug             Policies (safeguarding, CoC, refund, media consent)
/not-found                  404 page (bilingual, helpful links)
```

### 1.2 Auth and self-service

```text
/login                      Login
/register                   Account registration (operational roles only)
/forgot-password            Password reset request
/reset-password/:token     Reset form (single-use token)
/app                        Authenticated workspace home (role-aware dashboard)
/app/profile                Own profile & preferences
/app/my-applications        Volunteer application status
/app/my-registrations       Event/campaign registrations
/app/my-certificates        Certificates (P1)
/app/notifications         In-app notification centre (P1)
```

### 1.3 Staff / volunteer workspace (`/app`)

```text
/app/field-reports           Own field reports (draft/submit)   [field_worker+]
/app/tasks                   Assigned tasks/activities            [field_worker+]
/app/impact/observations     Submit indicator observations        [field roles]
```

### 1.4 Administration (`/app/admin`)

```text
/app/admin                   Admin dashboard home
/app/admin/users             User management
/app/admin/roles             Roles & permission assignment
/app/admin/programmes        Programme management
/app/admin/projects          Project management (+ lifecycle)
/app/admin/campaigns          Campaign management
/app/admin/events             Event management (+ attendance)
/app/admin/volunteers         Application review & volunteer records
/app/admin/institutions       Institution/partnership records
/app/admin/enquiries          Enquiry queues (routed by type)
/app/admin/content            CMS (articles, pages, resources)
/app/admin/media              Media library (consent-tagged)
/app/admin/impact             Indicators, observations, verification
/app/admin/reports            Reports & exports
/app/admin/donations          Donation management      [gate-gated]
/app/admin/finance            Reconciliation/expenses  [gate-gated]
/app/admin/safeguarding       Training, authorisations, (referrals) [restricted]
/app/admin/audit              Audit log viewer
/app/admin/settings           Platform settings & feature flags
```

## 2. Primary navigation structure (public header)

**Home · Our Work · Projects · Campaigns · Events · Knowledge · Impact · Get Involved · Contact** — with persistent actions **Donate** (primary button) and **Volunteer** (secondary) in the header on all pages, plus the language switcher (EN | हिंदी).

**Mobile nav pattern:** hamburger → full-screen sheet with the nine items, Donate/Volunteer actions pinned at the bottom; help link (1098/112) present in the child-rights section and in the footer on every page.

Footer (every page): mission links, quick actions, policies (privacy, terms, safeguarding, refund), transparency page (registrations — populated only when verified), contact, social links, language switcher.

## 3. Navigation principles

1. **Browse-first:** nothing in the public information architecture requires an account; login appears only at action time (event registration, workspace).
2. **Three persistent CTAs:** Donate · Volunteer · Explore projects — never more than one click from anywhere.
3. **Two-click depth rule:** any mission-area programme, project, or help page is reachable in ≤ 2 clicks from home.
4. **Bilingual parity:** every navigational label exists in EN and HI; the switcher preserves the current page's counterpart.
5. **Help surfaces where needed:** child-rights section carries a persistent, visually-calm help affordance (never alarming), linking 1098/112 and MAITERYA's safeguarding contact.
6. **Predictable slugs:** human-readable, stable, transliterated where appropriate; slugs never change after publication (redirects managed if edited).

## 4. Key page anatomy (wireframe-level)

### Home

```text
┌──────────────────────────────────────────────┐
│ Header: nav + [Volunteer] [Donate] EN|हिंदी   │
├──────────────────────────────────────────────┤
│ Hero: mission statement + two mission cards  │
│ CTAs: Explore our work · Volunteer · Donate   │
├──────────────────────────────────────────────┤
│ Impact strip: 4 verified tiles (→ /impact)  │
├──────────────────────────────────────────────┤
│ Active campaigns (2–3 cards → detail)        │
├──────────────────────────────────────────────┤
│ Upcoming events (3 rows → detail + register) │
├──────────────────────────────────────────────┤
│ Knowledge highlights (3 cards, bilingual)   │
├──────────────────────────────────────────────┤
│ How to help: volunteer · partner · donate    │
├──────────────────────────────────────────────┤
│ Partners/trust strip · newsletter            │
└──────────────────────────────────────────────┘
```

### Project detail

`Title + status chip` → `mission/programme breadcrumb` → `summary (what, where, since when)` → `objectives & milestones` → `updates (publication-gated)` → `how to participate` (volunteer CTA / event list) → `verified impact tiles for this project` → `related campaigns`.

### Volunteer application (public form)

One page: intro & expectations (incl. safeguarding commitments) → form (grouped, mobile-friendly: identity → location → interests/skills → availability → declarations/consent) → submit → confirmation with what-happens-next.

### Impact dashboard

Metric tiles (value, unit, verified badge, definition link, period) → output vs. outcome separation → per-mission filter → corrections visible → link to reports & transparency page.

## 5. Search and filtering

- Global site search: content, projects, campaigns, events (P1; MVP: knowledge-centre search).
- Filters: mission area (global context), state/district on projects/events/campaigns; category on knowledge.
- Empty states are curated (suggest active items, never blank).

## 6. Admin console IA

Grouped navigation: **Overview** (dashboard) · **Programmes** (programmes/projects/campaigns/events) · **People** (users/roles/volunteers/institutions/enquiries) · **Content** (content/media) · **Impact** (indicators/observations/reports) · **Finance** (donations — gate-gated) · **Safeguarding** (restricted group) · **System** (audit/settings). Role-based visibility; deep links re-authorised server-side.

## 7. Redirect and retirement policy

- Published slugs are permanent; renames create redirects (not 404s).
- Retired campaigns/events keep detail pages with an archived banner (history preserved — no dead links from old shares).
- Legacy domain migrations (if any) → 301 map documented in settings.

## 8. Sitemap diagram

```mermaid
flowchart TD
    Home[Home] --> OurWork[Our Work]
    OurWork --> Climate[Climate Action]
    OurWork --> ChildRights[Child Rights]
    Climate --> ClimateProjects[Projects · Programmes]
    ChildRights --> Resources[Resources]
    ChildRights --> GetHelp[Get Help 1098/112]
    Home --> Projects[Projects]
    Home --> Campaigns[Campaigns]
    Home --> Events[Events]
    Home --> Knowledge[Knowledge]
    Home --> Impact[Impact]
    Home --> GetInvolved[Get Involved]
    GetInvolved --> Volunteer[Volunteer]
    GetInvolved --> Partners[Partners]
    GetInvolved --> Donate[Donate]
    Home --> About[About] --> Transparency[Transparency & Policies]
    Home --> Contact[Contact]
    App[/app workspace/] --> AppAdmin[/app/admin/]
    AppAdmin --> AdminModules[14 admin modules]
```
