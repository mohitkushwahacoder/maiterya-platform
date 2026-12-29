# 17 — Phased Development Roadmap (MVP → Phase 2 → Future)

**Project:** MAITERYA Web Platform
**Document status:** Draft for review — v1.0
**Date:** 2026-12-26
**Related:** `02-prd.md` §4 (phase summary), `14-legal-compliance-checklist.md` (gates), `19-risks-open-questions.md`

---

## 1. Sequencing principles

1. **Foundation before features:** identity, permissions, geography, CMS and audit are prerequisites for everything else — they ship first.
2. **Legal gates pace the finance track:** donation machinery is built but dormant until L-1 clears (`14`).
3. **Impact verification ships with operations** (R3), not as a later bolt-on — because field reports and verification are one workflow.
4. **Every release is shippable and useful** — no "big-bang" reveal; even R1 (foundation) already runs the public site with CMS content.
5. **Safeguarding controls ship in R1–R2** (policy records, authorisation gates) even though volunteer/child-facing features are exercised later.

## 2. Release plan

### R1 — Foundation (target: weeks 1–8)

| Track | Deliverables |
|---|---|
| Repo & infra | Monorepo skeleton (`10` §8), CI gates (type/lint/test/axe/i18n/360px), managed hosting envs (staging/prod), secret store |
| Data | Postgres + Drizzle; migrations framework; seed: states/districts, roles, statuses, indicator starter set, super_admin bootstrap |
| Identity | Registration/verification, login + rate limits, sessions, MFA (TOTP), user/role admin, audit log live |
| Platform | Authorisation engine `can()`; middleware (headers, rate limits, request-ID); feature flags; jobs queue |
| Public shell | Next.js app shell, header/nav/footer, language switcher (EN/HI chrome complete), design tokens + primitives, home/about/contact/privacy/terms |
| CMS | Content model + bilingual units, media library (private storage, consent tagging), draft→review→publish, sitemap/SEO |

**Exit criteria:** super_admin can create staff, publish a bilingual article with media; CI green; audit trail queryable.

### R2 — Core NGO programmes (weeks 9–16)

| Track | Deliverables |
|---|---|
| Programmes | Programme/project/campaign/event entities + lifecycles + audit |
| Public programme pages | /our-work, /climate, /child-rights (+ resources + get-help), programme/project lists & details with filters |
| Volunteers | Public application form (honeypot/rate-limited), review queue, profiles, assignments, child-facing gate (SG authorisation view live) |
| Events | Registration with capacity; confirmation emails |
| Concerns | Environmental concern form + status page + review workflow |
| Help centre | Verified contacts (1098/112) + verified-scheme directory entries (curated) |

**Exit criteria:** one pilot programme's real content live end-to-end; volunteer application → approval works with audit; help centre verified content published (safety-critical reviewed).

### R3 — Operations & impact (weeks 17–24)

Field reports + evidence (autosave, submit/return/approve); attendance; volunteer hours derivation; certificates (numbered + public verification); impact indicators/observations/verification; public impact dashboard from approved aggregates; in-app notifications; translation workflow tooling (request → translate → review).

**Exit criteria:** a field activity flows report→approval→dashboard without manual data re-entry; certificate verifiable publicly. **Status (2026-12):** met — report→submit→approve issues a numbered certificate (`MAI-YYYY-NNNNNN`, sequential) which verifies publicly at `/verify/:certificateId` (page + `GET /api/v1/verify/:certificateId`), approval feeds the public impact dashboard, and `/app/my-certificates` + `GET /api/v1/users/me/certificates` serve the holder, with in-process PDF rendering at `GET /api/v1/users/me/certificates/:id/pdf`. R3 scope complete: evidence uploads ship with the field-report workflow (multipart attach, reviewers-only download, consent-tag rule for child imagery — `POST/GET /api/v1/field-reports/evidence`, `/evidence/:id/download`), and translation workflow tooling is live (request → translate → review → publish with machine-assisted flagging — `/app/admin/translations` + `/api/v1/admin/translations`). **R4-prep (2026-12-28):** evidence now renders inline in the report review UI (`/app/admin/field-reports` queue + review view with approve/return/reject transitions); EXIF/XMP/comment metadata is stripped at ingest for JPEG/PNG/WebP (fail-safe passthrough, recorded in the audit trail); the malware-scan hook is live on the upload route (EICAR-signature stub by default, `MALWARE_SCANNER=clamav` driver seam, unclean uploads refused with 422 and audited as `evidence.scan_rejected`). ~~Remaining for R4: object storage for media (BLOBs still in SQLite per ADR-003 interim), AVIF/PDF metadata stripping, pen-test-class hardening per §R4.~~ All three shipped in the R4 pass below (storage driver seam, AVIF/PDF strippers, fuzz + session lifecycle hardening).

### R4 — Finance readiness & launch hardening (weeks 25–32)

Donation machinery built **dormant** (payment orders, webhooks, receipts, refunds, reconciliation — gateway sandbox tested); security hardening pass (pen-test-class checklist, upload fuzzing, session lifecycle tests); accessibility audit (manual WCAG 2.2 AA on critical journeys); backup restore drill; load test at 10× expected launch traffic; runbooks complete; DPDP artefact review (notice/terms final wording); launch checklist execution (`02` §7, `15` §10).

**Exit criteria:** all launch-checklist items pass; gate decision documented (donations on/off at launch, driven by L-1 evidence, not by deadline).

**Status (2026-12-28):** donation machinery complete and dormant behind `donations_enabled` (ADR-005 stored L-1 gate metadata: 12AB/80G numbers + validity, gateway KYC, bank verification, receipt wording, approver). One-time donation flow ships end-to-end on the sandbox gateway driver — idempotent order creation (INR-only, ₹100–₹10,00,000, earmarkable-project rule), hosted-checkout seam, signed webhook (HMAC-SHA256, event-id dedupe precedes signature checks, server-side re-fetch is authoritative, amount/currency match dead-letters, foreign-issuer rejection pre-FCRA), donation + gap-free numbered receipt (`MAI-RCPT-YYYY-NNNNNN`) materialised only from verified paid orders, 80G wording auto-filled from gate metadata only. Refunds execute via gateway with dual control at ≥ ₹25,000 (second, different finance user); receipts void with cross-reference, never deleted. Daily reconciliation (`/app/admin/finance` + API) targets zero-match (FR-FIN-003); 10BD/10BE-shaped CSV export; expenses with voucher refs and project utilisation rollups. Donor surfaces: `/donate` (pre-gate honest info page ↔ post-gate form with amount presets, 80G sentence, unchecked marketing consent), `/refund-policy` published pre-gate, `/app/my-donations` + receipt PDFs. Finance class is MFA-enforced (`finance@maiterya.example` demo login). Hardening pass items shipped: AVIF (ISO-BMFF Exif sub-box) and byte-preserving PDF metadata stripping at ingest, PDF active-content rejection (JavaScript/OpenAction/Launch/RichMedia) in the scan engine, media storage driver seam (`sqlite` default / `fs` content-addressed — object storage attaches at the interface), session lifecycle tests (issue/resolve/revoke/expiry) and upload fuzzing (300 adversarial buffers × 5 mimes). **R4 close-out (2026-12-28, second pass) complete:** accessibility audit passed 24/24 critical journeys at WCAG 2.2 AA (axe-core 4.14 + target-size/focus/keyboard checks; 6 real defects fixed; contrast floor enforced in `npm test` — `20`); backup/restore drill executed 28/28 against the production binary with finance data through the API, a gap-free receipt register preserved across a simulated disaster, and numbering continuing post-restore (`scripts/backup-drill.sh`); load test served **111.8 rps at 10× assumed launch traffic with 0 errors** (p95 API 131ms vs NFR-PER-004 ≤ 500ms; saturation ceiling 335 rps — `scripts/load-test.mjs`); runbooks complete (`21`); DPDP notice/terms wording finalised to v1.1 in EN+HI (`22`); launch checklist executed and **gate decision documented: donations OFF at launch, pending L-1 evidence** (`23`). The only remaining launch items are MAITERYA-side external facts (legal pack, content, hosting, designated contacts), tracked in `23` §5.

### R5 — National expansion (post-launch quarters)

More languages (state-wise priorities); state/district coordinator workflows with scope enforcement; institution records + CSR utilisation reporting; school/eco-club workspace (demand-tested); PostGIS + geographic analytics if justified; SMS/WhatsApp notifications (post DPDP consent review); PWA offline evaluation for field data capture; mobile-app decision (ADR-002 revisit trigger: second client).

**Status (2026-12-28):** first R5 increment shipped — **state/district coordinator scope enforcement**. The documented rule (docs/05 §4 rule 2: `can(user, capability, record)` = role check ∧ record-scope check) is now enforced end-to-end: a shared geography module (`core/domain/geo.ts`: 5 states / 15 districts, EN+HI) backs validated scope assignment (`POST /api/v1/admin/users/:id/scopes`, users.manage; global scope super-admin-only; every change audit-logged `user.scope.set` with before/after); sessions re-resolve roles/scopes from the registry on each request so scope/role changes take effect immediately; and the three geography-bearing review workflows enforce record-level scope — field reports (list = scope ∪ own submissions; approve/return/reject and evidence view/attach/download gated by `canOnRecord`; submitters file only inside their scope; autosave is author-only), volunteer applications (queue scope-filtered, review decisions scope-gated) and environmental concerns (queue scope-filtered, transitions scope-gated). Negative authorisation tests ship with the suite (`core/repos/coordinator-scope.test.ts`); demo accounts seeded: `raj.coordinator@maiterya.example` (state scope) and `jaipur.coordinator@maiterya.example` (district scope) with demo queue rows across three states.

**Status (2026-12-29):** second R5 increment shipped — **institution records + CSR utilisation reporting** (docs/06 §9 P1, docs/11 §institutions, docs/15 §7). Institution records are live end-to-end: type (school/college/NGO/corporate/government) + geography (validated against the geo module) + contact person, with a status machine (active ⇄ inactive → archived, terminal) enforced at the repo layer; programme linkages (`institution_links`, duplicates rejected, link/unlink with required reason on unlink); and an engagement-history note trail (J11: partnership manager records follow-ups). Every mutation is audit-logged (`institution.create` / `.status` / `.update` / `.note` / `.link` / `.unlink` / `.csr_report`) with before/after where values change. Admin surface: `/app/admin/institutions` (registry + detail with linkages, utilisation inline and engagement history; nav entry for the partnership class) with `institution.manage` gating throughout (partnership_manager/admin/super_admin — negative authorisation tests included). The CSR-facing utilisation report generates as a PDF from the SAME finance aggregates the finance console computes (`projectUtilisation`: received − refunded − spent = balance) plus the verified-impact dashboard aggregates — one source of truth, no separate spreadsheet path (docs/15 §7) — and never carries donor identities (docs/15 §9 rule 3; tested at the byte level). Demo data seeded: partnership manager login `partnerships@maiterya.example`, three institutions across types/geography with links and notes. Remaining R5 items after this increment: languages, eco-club workspace, PostGIS, SMS/WhatsApp, mobile decision.

**Status (2026-12-29, third increment):** **field data capture surface + PWA offline evaluation — DONE.** The submitter side of docs/06 §6.1 existed only as an API (the admin queue's own empty state said so); it is now a full surface at `/app/field-reports` (my reports list with device-queue indicator; new report form with server-side scope-narrowed geography selects, mirroring the API's inScope check; draft detail with 1.2 s autosave via the existing PATCH endpoint, evidence attach through the existing consent-gated upload pipeline, and submit-for-review through the existing PUT transition). **Offline behaviour:** with no network the submission queues in a localStorage outbox (`ui/outbox.ts`: FIFO, clientRef dedupe, 4xx drops the item and surfaces the server reason, 5xx/429/network keep it for retry, attempts counted) and submits automatically on reconnect; a globalThis-level in-flight guard coalesces concurrent flushes so multiple components reacting to one `online` event cannot double-submit — vitest covers queue/dedupe/flush semantics including the concurrency case. Two real defects were found and fixed while verifying end-to-end: (1) the header Login link was `display:none` below 1500 px, so typical laptop widths had no visible entry point to sign in — now visible at every width, and the mobile drawer carries Login/language/CTAs it always claimed to; (2) the first service worker cached `/_next/static/**` cache-first, which freezes stale chunk content onto the page in dev (Turbopack chunk names are not content-hashed) — static caching is now production-only (hashed build output), with network-first navigation + `/offline` fallback unchanged, and the SW version bumped so old caches self-purge. PWA shell: `app/manifest.ts` + generated icons (`scripts/gen-icons.js`), `/offline` page, registration via `PwaRegister`. **Evaluation verdict and limitations:** offline capture works and the flow is genuinely usable, but (a) evidence file uploads need a connection (report text queues, files attach once back online — documented in the UI), and (b) create has no server-side idempotency key, so a retry after a lost-but-successful response could double-create — the donation-order idempotencyKey pattern is the production follow-up. Demo login seeded: `meena.field@maiterya.example` / `ChangeMe!Field123` (field worker, district:raj-jaipur scope; the users seed is now per-email idempotent so existing databases pick up new demo accounts without a wipe).

## 3. Dependency map

```mermaid
flowchart LR
    R1[R1 Foundation\nidentity/CMS/audit] --> R2[R2 Programmes\nvolunteers/events]
    R2 --> R3[R3 Field ops\nimpact/certificates]
    R3 --> R4[R4 Finance\ngated + hardening]
    R4 --> LAUNCH{{Launch}}
    LAUNCH --> R5[R5 Expansion]
    G1[L-1 payment gate] -.enables.-> R4finance[Donation activation]
    G2[L-2 CSR-1] -.enables.-> CSRportal[CSR portal P2]
    G3[L-4 FCRA] -.enables.-> FCRAflow[Foreign funds flow]
    SG[Trained SG officer] -.enables.-> SGref[Referral records P1]
```

## 4. Scope guardrails per release

- **Nothing from P1/P2 ships early** unless its dependency already exists (e.g., certificates can slip one release without blocking R3's exit criteria).
- **No feature ships without its guardrails:** no volunteer assignment without the child-facing gate; no public figure without verification; no payment without the gate.
- **Deferred list is binding** (`06` §17): QR attendance, leaderboards, WhatsApp, CSR portal, eco-clubs, offline/native apps, maps, AI search stay deferred until their phase or trigger.

## 5. Team & effort assumptions (to validate with MAITERYA)

- 1–3 developers + a part-time designer; content effort (bilingual) is the critical path in R2 — two missions' worth of safety-reviewed bilingual content is the realistic bottleneck, not code.
- Weekly demo rhythm; each release ends with a production-credible deploy on staging.
- If team = 1 developer, stretch R1–R2 by ~50% and cut R2 scope to one mission area first (recommend: child-rights help centre + climate flagship campaign — the two highest-trust surfaces).

## 6. Definition of done (per feature, all releases)

Code + tests (unit/integration per `18`) + authorisation tests (negative cases) + i18n strings (EN/HI) + audit events + a11y check + migration reviewed + docs updated + feature flag default-off unless it's R-core. "Done" without the negative authorisation test is not done — that test is the platform's trust boundary.
