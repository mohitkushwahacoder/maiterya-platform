# MAITERYA — Web Platform

Pre-development documentation package + initial application build for MAITERYA, an Indian NGO working on **climate action** and **child rights**.

**Structure:**
- [`docs/`](docs/README.md) — the 20-document pre-development package (product, requirements, architecture, legal compliance, roadmap). Start with the [executive summary](docs/00-executive-summary.md).
- [`apps/web/`](apps/web/) — the web application (Next.js 15 App Router, TypeScript strict, Tailwind v4, Drizzle schema, Zod validation, Vitest tests).

**Status:** R3 scope complete (plus R4-prep hardening) — public bilingual site (EN/HI), volunteer application + review workflows, environmental concern reporting with ticket status, enquiries with routing, session auth with MFA-ready design, permission-checked admin surface; field reports with evidence uploads (EXIF-stripped at ingest, malware-scan hook with EICAR-stub/ClamAV seam), translation workflow, numbered participation certificates with public verification, and the field-report review UI with inline evidence. Donation processing is **deliberately gated off** (see docs/14 legal gates).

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
