# 10 — System Architecture and Technology Decisions

**Project:** MAITERYA Web Platform
**Document status:** Draft for review — v1.0
**Date:** 2026-12-26
**Related:** `11-database-schema.md`, `12-api-integration-spec.md`, `14-legal-compliance-checklist.md` (legal gates referenced by ADRs)

---

## 1. Context and forces

- Greenfield repo (verified: no existing application code) — free to choose, but must fit a small NGO's capacity.
- One product, two experiences (public + authenticated workspace) in one responsive web app.
- Compliance constraints that shape architecture: payment gating, safeguarding data separation, audit trails, DPDP-readiness.
- Budget envelope: managed hosting ≈ ₹3–15k/month (NFR §12); no dedicated ops.
- Team: assumed 1–3 developers (open question OQ-03 in `19`).

## 2. Architecture overview

**Decision: modular monolith.** One deployable web application + one managed PostgreSQL database + private object storage + managed email service. Module boundaries are code-level (enforced imports), not network-level.

```mermaid
flowchart TB
    subgraph Client[Browser]
        PUB[Public pages\nserver-rendered]
        APP[Workspace/admin SPA routes]
    end

    subgraph Host[Managed Next.js hosting + CDN]
        SSR[Server rendering & API routes]
        MW[Middleware: session, rate limit,\nsecurity headers]
    end

    subgraph App[Application modules (in one codebase)]
        AUTH[identity & access]
        GEO[geography]
        CMS[content & media]
        PROG[programmes/projects/campaigns/events]
        VOL[volunteers]
        FLD[field operations]
        IMP[indicators & verification]
        PART[institutions & enquiries]
        NOTIF[notifications & email]
        AUD[audit]
        FIN[donations & finance — feature-flagged]
        SG[safeguarding — restricted module]
    end

    subgraph DataLayer
        DB[(PostgreSQL\nmain schema)]
        SGDB[(PostgreSQL\nsafeguarding schema,\nseparate credentials)]
        OBJ[(Private object storage\n+ CDN delivery)]
        QUEUE[Background jobs table\n+ worker]
    end

    subgraph Ext[External services]
        MAIL[Transactional email provider]
        PAY[Indian payment gateway (post-gate)]
        MON[Error monitoring]
    end

    Client --> Host --> MW --> SSR
    SSR --> AUTH
    AUTH --> App modules
    App --> DB
    SG --> SGDB
    App --> OBJ
    NOTIF --> MAIL
    FIN <--> PAY
    Host --> MON
    QUEUE --> App
```

### Module map

| Module | Owns | Hard boundary |
|---|---|---|
| `identity` | users, roles, sessions, permissions | No other module reads user PII directly; capability checks only |
| `geography` | state/district/locality reference | Single source of location truth |
| `content` | articles, pages, resources, media, translations | Only module that emits public HTML data for CMS types |
| `programmes` | programmes, projects, campaigns, events, registrations, attendance | — |
| `volunteers` | applications, profiles, training, authorisation | Reads `safeguarding` authorisation flags via interface, never directly |
| `fieldops` | field reports, environmental concerns, evidence | — |
| `impact` | indicators, observations, verification, public aggregates | — |
| `partnerships` | enquiries, institutions | — |
| `finance` | donations, payments, receipts, refunds, expenses | Feature-flagged; cannot be imported by other modules except via interfaces |
| `safeguarding` | training records, authorisations, referrals | **Separate schema, separate credentials; exports nothing but booleans/IDs to the rest of the system** |
| `notifications` | email queue, templates, preferences | — |
| `audit` | append-only log | Written by all; read by admins only |

## 3. Technology stack

| Layer | Choice | Key reason |
|---|---|---|
| Web framework | **Next.js (App Router) + TypeScript strict** | One codebase for SSR public site + workspace; managed-hosting friendly; mature i18n and a11y ecosystem |
| UI | Tailwind CSS + Radix-class primitives | Token-driven design system (`09` §4); accessible by construction |
| Validation | **Zod** end-to-end (forms + API + DB types) | Single source of schema truth |
| Database | **PostgreSQL 15+** (managed, e.g. Neon/RDS/Supabase-class) | Relational integrity for audit-grade data; PostGIS optional later |
| ORM/data | **Drizzle ORM** + versioned SQL migrations | Thin, migration-first, no runtime black box; team can read the SQL |
| Object storage | S3-compatible private bucket (Cloudflare R2 / S3) + CDN | Private-by-default evidence; signed URLs |
| Auth | Server-managed **HTTP-only cookie sessions** (opaque tokens in DB, rotation) | Simplest secure model for this scale; MFA via TOTP library |
| Email | Transactional provider (Resend-class) via queue | Delivery logs, retries |
| Payments | Indian gateway (Razorpay-class) — **only behind gate L-1** | UPI/cards/netbanking via one integration |
| Monitoring | Sentry-class (PII-scrubbed) + uptime checks | `04` §11 |
| Jobs | DB-backed job queue + worker (in-app or tiny separate process) | No Redis dependency at MVP |

## 4. Architecture Decision Records

### ADR-001 — Modular monolith over microservices

**Status:** Accepted. **Context:** NGO platform, small team, modest load (NFR-SCA-001). **Decision:** single deployable app with enforced internal module boundaries. **Consequences:** one deploy, no service-mesh overhead; module discipline enforced by linting import rules; extraction possible later if a module needs independent scaling. *Rejected:* microservices (operational cost unjustified), serverless-everything (cold starts, vendor-coupling, local-dev complexity).

### ADR-002 — Single Next.js application (no separate NestJS API service) for MVP

**Status:** Accepted for MVP, revisit at R3. **Context:** blueprint proposed Next.js + NestJS split; the API surface in MVP is consumed almost entirely by the same app; a second service doubles deploy, observability and auth surface for a 1–3 dev team. **Decision:** one Next.js app; business logic lives in a framework-independent `core/` layer (pure TypeScript modules) invoked by route handlers — so an extracted API service later is a wrapper, not a rewrite. Trigger to revisit: third-party API consumers, or mobile client work (see `17` R5). **Consequences:** simpler ops now; requires discipline keeping logic out of route files.

### ADR-003 — PostgreSQL with Drizzle ORM, migration-first (SQLite as interim store)

**Status:** Accepted; amended 2026-12 (SQLite interim). **Context:** audit-grade relational data; team skill assumptions; no production Postgres instance yet while local development and UAT proceed. **Decision:** the repository seams (`core/repos/*`, `core/auth/session.ts`) are backed by **SQLite (better-sqlite3, WAL)** in the interim — `db/client.ts` owns one connection per process, `db/seed.ts` seeds demo/reference data idempotently, file at `MAITERYA_DB_FILE` (default `data/maiterya.db`, gitignored; `:memory:` in tests). The target remains **Postgres + Drizzle + versioned, reviewed migrations** (`db/schema.ts` is the target pg schema; `repo-pg.ts` will attach at the same interfaces when `DATABASE_URL` is set). Safeguarding data in a **separate schema with separate DB credentials** (same instance is acceptable at MVP scale; separate instance if/when scale or policy demands). **Consequences:** app state now survives restarts with zero infra; the Postgres migration is a contained change behind the seams (schema parity is documented in both files); single-writer SQLite writes are fine at MVP volume; move to Postgres before multi-instance deployment.

### ADR-004 — Cookie sessions over JWT access/refresh

**Status:** Accepted. **Context:** single-origin web app; revocability matters (volunteer suspension, staff separation); JWTs add refresh complexity and weaken revocation. **Decision:** opaque session tokens, HTTP-only Secure SameSite cookies, DB-backed with rotation; absolute + idle lifetimes per risk class (`05` §6). **Consequences:** DB lookup per request (fine at this scale); trivial instant revocation.

### ADR-005 — Payments behind a feature gate with metadata

**Status:** Accepted. **Context:** donation legality unverified (no 12A/80G/FCRA assumptions permitted); payments must be impossible to enable casually. **Decision:** `donations_enabled` flag requires stored gate-clearance metadata (registration numbers, gateway account ID, approver, date) written by `super_admin`; runtime refuses enablement without it; all payment routes return 503-class "not enabled" pre-gate. **Consequences:** launch-ready without payments; activation is a deliberate, auditable act.

### ADR-006 — Safeguarding data isolation

**Status:** Accepted. **Context:** `13` §7; child-related records must be segregated. **Decision:** separate Postgres schema + separate credentials; application module `safeguarding` is the only code allowed to connect; access logged at row level; exports limited to aggregate booleans (e.g. "is authorised for child-facing work") to the rest of the app. **Consequences:** real isolation without extra infrastructure; connection-pool hygiene required.

### ADR-007 — Private-by-default object storage

**Status:** Accepted. **Decision:** all uploads private; signed short-TTL URLs for authorised viewers; public media published explicitly via the CDN path with consent checks; EXIF stripped at ingest; malware-scan hook. **Consequences:** evidence and photos never leak by default URL guessing.

### ADR-008 — Bilingual-first i18n architecture

**Status:** Accepted. **Decision:** ICU-based message catalogues for chrome (EN/HI complete at build — CI-fails on gaps); content-level bilingual linkage in DB; locale routing via prefix (`/hi/`) with hreflang alternates; no per-user locale DB writes for anonymous users (cookie only). **Consequences:** parity enforced mechanically.

### ADR-009 — DB-backed job queue (no Redis/BullMQ-class infra at MVP)

**Status:** Accepted. **Decision:** jobs table + worker loop; exponential-backoff retries; dead-letter view in admin. **Consequences:** one less service; at this volume the DB handles it. Revisit at sustained >10k jobs/hour (unlikely).

### ADR-010 — Managed hosting for the web app

**Status:** Accepted (provider choice at implementation). **Decision:** managed Next.js hosting (Vercel-class) or container PaaS; no self-managed servers. **Consequences:** ops-light; costs tracked against the envelope; India-region latency considered when choosing CDN edges.

## 5. Environments and workflow

| Environment | Purpose | Data |
|---|---|---|
| local | dev with seeded reference data | synthetic only |
| staging | UAT, accessibility & i18n checks | anonymised/synthetic; **never real safeguarding or donor data** |
| production | live | real, access-controlled |

CI: typecheck, lint, unit + integration tests, axe-core template scans, i18n completeness, migration dry-run, dependency audit, 360px layout check. CD: preview deploys for staging, tagged releases for production with migration gate (backwards-compatible migrations; expand-then-contract pattern).

## 6. Cross-cutting concerns

- **Authorisation:** single `can(user, capability, record)` engine (`05` §4); route handlers call it — no bespoke checks scattered in code.
- **Audit:** audit events emitted from the engine and lifecycle transitions; append-only; hash-chained nightly.
- **Errors:** consistent error envelope (code, message, request-id); no stack traces client-side; scrubbed Sentry.
- **Rate limiting:** middleware-level (IP + route-class), stricter on public forms and auth.
- **Time:** all timestamps UTC in DB; IST display layer.
- **IDs:** UUIDs internally; public slugs/tickets for URLs; sequential IDs never exposed in routes (enumeration protection).

## 7. Scalability path

Vertical scaling + read replica if the public dashboard becomes hot; CDN caching for public pages (SSG/ISR-style where the framework supports it); job worker split-out if queues grow; none of these require architectural change — only ADR-002 revisit (API extraction) is a structural trigger, and only when a second client (mobile app / partner API) actually materialises.

## 8. Repository structure

```text
maiterya/
├── apps/
│   └── web/                  # Next.js app (public + workspace + admin)
│       ├── app/              # routes per 08-sitemap
│       ├── core/             # framework-independent business modules (10 §2)
│       ├── db/               # Drizzle schema + migrations (main + safeguarding)
│       ├── ui/               # design system (tokens, primitives, patterns)
│       └── jobs/             # worker
├── packages/
│   ├── types/                # shared domain types
│   └── validations/          # shared Zod schemas
├── docs/                     # this package
└── infrastructure/
    ├── terraform/            # storage buckets, DNS (optional)
    └── runbooks/             # deploy, restore, incident, rotate-secrets
```

Monorepo-ready layout without monorepo tooling overhead at MVP (single app + shared packages via path imports; pnpm workspaces when a second app appears).

## 9. Deployment and operations summary

- Deploys: preview (per-PR), staging (main), production (tags) — all from CI with the migration gate.
- Runbooks (mandatory before launch, `17` R4): deploy/rollback, DB restore (tested, NFR-REL-003), secret rotation, incident response, donation-gate activation, safeguarding access review.
- Backups: managed-DB PITR + daily logical dump to object storage (encrypted, separate credentials); restore drills quarterly.

## 10. Security architecture summary

Detailed in `13-security-privacy-safeguarding.md`; here the structural decisions: deny-by-default authorisation engine; audit-first data model; private-by-default storage; payment gating; safeguarding schema separation; MFA for admin-class; secrets via environment with provider-managed secret store.
