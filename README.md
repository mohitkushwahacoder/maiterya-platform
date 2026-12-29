# MAITERYA — Web Platform

Pre-development documentation package + initial application build for MAITERYA, an Indian NGO working on **climate action** and **child rights**.

**Structure:**
- [`docs/`](docs/README.md) — the 24-document package (product, requirements, architecture, legal compliance, roadmap + R4 close-out: a11y audit, runbooks, DPDP review, launch checklist). Start with the [executive summary](docs/00-executive-summary.md).
- [`apps/web/`](apps/web/) — the web application (Next.js 15 App Router, TypeScript strict, Tailwind v4, Drizzle schema, Zod validation, Vitest tests).

**Status:** R4 scope complete — public bilingual site (EN/HI), volunteer application + review workflows, environmental concern reporting with ticket status, enquiries with routing, session auth with MFA-ready design, permission-checked admin surface; field reports with evidence uploads (EXIF-stripped at ingest, malware-scan hook), translation workflow, numbered participation certificates with public verification, and the dormant donation machinery (gated off, see docs/14 legal gates). **R4 close-out executed:** WCAG 2.2 AA audit (24/24 journeys, `docs/20`), backup/restore drill (28/28, finance covered), load test at 10× launch traffic (111.8 rps, 0 errors, p95 API 131ms), runbooks (`docs/21`), DPDP notice/terms v1.1 in EN+HI (`docs/22`), and the launch checklist with the gate decision: **donations OFF at launch pending L-1 evidence** (`docs/23`). **R5 started:** coordinator scope enforcement shipped — state/district coordinators get validated geographic scopes (`POST /api/v1/admin/users/:id/scopes`, audit-logged) and every geography-bearing review workflow (field reports + evidence, volunteer applications, concerns) is record-level scope-gated with negative authorisation tests; demo logins `raj.coordinator@maiterya.example` / `ChangeMe!Coord123` (state scope) and `jaipur.coordinator@maiterya.example` / `ChangeMe!Dist123` (district scope). **Second R5 increment:** institution records + CSR utilisation reporting — partner registry with type/geography/contact, programme linkages and engagement history at `/app/admin/institutions` (institution.manage: partnership_manager/admin/super_admin), and the CSR-facing PDF report generated from the same finance aggregates with no donor identities; demo login `partnerships@maiterya.example` / `ChangeMe!Partner123`. **Third R5 increment:** field data capture surface + PWA offline evaluation — the submitter side of docs/06 §6.1 that was API-only is now a full surface (`/app/field-reports`: my reports, new/edit with 1.2 s autosave, evidence attach with consent gating, submit-for-review), and it works OFFLINE: report submissions queue in a localStorage outbox and submit automatically on reconnect (FIFO, 4xx drop-with-reason, 5xx/429/offline retry, in-flight double-submit guard on globalThis — vitest covered; evaluation limitation: no server-side idempotency key on create yet, the donation-order pattern is the production follow-up). PWA shell: manifest + generated icons, service worker (network-first navigation with `/offline` fallback; static caching production-only — Turbopack dev chunk names are not content-hashed, so dev never caches them). Demo login `meena.field@maiterya.example` / `ChangeMe!Field123` (field worker, Jaipur district scope). Also fixed: the header Login link was `display:none` below 1500px, hiding sign-in on typical laptop widths; it now stays visible at every width and the mobile drawer carries Login/language/CTAs.

## Quick start

```bash
cd apps/web
npm install
npm run dev        # demo mode — no database needed
npm test           # permissions, i18n parity, status machines, crypto
npm run typecheck
npm run build
```

Demo staff login (demo mode only): `admin@maiterya.example` / `ChangeMe!Admin123` (then MFA). Set `DATABASE_URL` in `.env` to bind Postgres repositories.

**Non-goals for this build** (see `docs/06-feature-specification.md` §17): native apps, messaging, child accounts, public abuse-report inboxes, live tracking, QR attendance, gamification.

**Compliance posture** (see `docs/14-legal-compliance-checklist.md`): no registration is assumed; donations behind a metadata-enforced gate; DPDP-ready design (main obligations commence 13 May 2027); POCSO statutory routing; child-data minimisation by construction.
