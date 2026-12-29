# MAITERYA — Web Platform

Pre-development documentation package + initial application build for MAITERYA, an Indian NGO working on **climate action** and **child rights**.

**Structure:**
- [`docs/`](docs/README.md) — the 24-document package (product, requirements, architecture, legal compliance, roadmap + R4 close-out: a11y audit, runbooks, DPDP review, launch checklist). Start with the [executive summary](docs/00-executive-summary.md).
- [`apps/web/`](apps/web/) — the web application (Next.js 15 App Router, TypeScript strict, Tailwind v4, Drizzle schema, Zod validation, Vitest tests).

**Status:** R4 scope complete — public bilingual site (EN/HI), volunteer application + review workflows, environmental concern reporting with ticket status, enquiries with routing, session auth with MFA-ready design, permission-checked admin surface; field reports with evidence uploads (EXIF-stripped at ingest, malware-scan hook), translation workflow, numbered participation certificates with public verification, and the dormant donation machinery (gated off, see docs/14 legal gates). **R4 close-out executed:** WCAG 2.2 AA audit (24/24 journeys, `docs/20`), backup/restore drill (28/28, finance covered), load test at 10× launch traffic (111.8 rps, 0 errors, p95 API 131ms), runbooks (`docs/21`), DPDP notice/terms v1.1 in EN+HI (`docs/22`), and the launch checklist with the gate decision: **donations OFF at launch pending L-1 evidence** (`docs/23`). **R5 complete:** coordinator scope enforcement end-to-end, institution records + CSR utilisation reporting, and the field data capture surface (`/app/field-reports`) with offline PWA submission via localStorage outbox.

## R6 — production-grade workspace platform

The R6 increment turns the authenticated area from scattered pages into a real **NGO management platform** (the "convincing prototype → real application" gap):

- **Architecture:** route-group separation — `app/(public)/` carries the public site chrome (header/footer); `app/app/` is the authenticated platform with its own server-side session gate and **application shell**. The admin console's section navigation became horizontal tabs.
- **Workspace shell:** persistent collapsible left sidebar (16.5rem ↔ 72px icon rail, state persisted in localStorage), grouped navigation (Workspace / Operations / Content / Finance / Administration) computed **server-side from the user's capabilities**, top bar with notifications bell (unread count from the DB), user menu (profile, settings, sign-out), and a mobile left drawer with backdrop + Escape close. The sidebar never overlays content on desktop — the main column resizes beside it.
- **Dashboard (`/app`):** live aggregates only — active projects, approved volunteers, pending applications, active campaigns, approved volunteer hours, children/adults reached, upcoming events, pending approval queues (scope-filtered for coordinators), recent audit activity, latest notifications. No hardcoded numbers.
- **Password lifecycle (FR-AUTH-004):** forgot-password + reset with **SHA-256-hashed, single-use, 30-minute expiring tokens**; a reset revokes all existing sessions; signed-in password change from Settings (verifies current password). Email delivery is the documented external integration — in DEMO_MODE the sandbox returns the reset link so the flow is completable end-to-end.
- **Programs module (`/app/programs`):** full lifecycle through the enum state machine (draft → in_review → approved → published → active → paused/completed → archived) with the **publish capability gate** (programme_manager/super_admin only), create/edit dialogs, slugs, and audit rows for every mutation. Drafts are invisible to the public site; published programs appear on the public project pages.
- **Campaigns module (`/app/campaigns`):** same pattern with target/unit progress; a campaign becomes public when it goes `active` (verified: 404 before, 200 after).
- **Beneficiaries module (`/app/beneficiaries`):** restricted registry, **privacy-by-design** — age bands instead of birthdates, no guardian contacts, consent flag; access requires a beneficiary-role at **both the route and repo layers**; coordinators are geography-scoped (out-of-scope rows are invisible, PATCH returns "your scope does not cover…"); every mutation audit-logged.
- **Reports (`/app/reports`):** date-range + program filters over approved field data only, donations shown to finance-class only, verified-observation counts, and CSV export through `/api/v1/reports/export` (same filtered query, scope-respected).
- **Communications (`/app/communications`):** the user's notification centre with mark-all-read; email/SMS delivery documented as the pending external integration (outbox queue already persists messages).
- **Settings (`/app/settings`):** account summary (roles/scopes/MFA), language preference (persisted + audited), password change, and a security-posture summary.
- **Demo logins added:** `pm@maiterya.example` / `ChangeMe!PM123` (programme_manager — the program-lifecycle owner; docs/05 §13).

**Verified end-to-end (curl + browser):** MFA login → dashboard; program created as draft by admin → walked to approved → published by programme_manager (admin publish correctly rejected) → public project page live; campaign lifecycle with illegal shortcuts rejected; beneficiary scope filtering (Jaipur coordinator sees only raj-jaipur records; field worker 403); password reset cycle (old password 401, new 200, token reuse rejected); sidebar collapse persistence; mobile drawer + Escape. **172/172 tests passing, typecheck clean.**

**Known limitations (documented, not simulated):** SMTP email delivery pending (demo returns reset links in DEMO_MODE); Postgres migration seam (`DATABASE_URL`) still the production target; no server-side idempotency key on field-report create yet; donation gateway remains behind the L-1 legal gate.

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
