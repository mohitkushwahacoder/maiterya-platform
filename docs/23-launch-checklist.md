# 23 — Launch Checklist & Gate Decision

**Project:** MAITERYA Web Platform
**Document status:** Complete — v1.0 (R4 close-out)
**Date:** 2026-12-28
**Related:** `02-prd.md` §7 (MVP acceptance), `15-donation-finance-reporting.md` §10 (finance-module checklist), `17-roadmap.md` (R4 exit criteria), `20` (a11y), `21` (runbooks), `22` (DPDP review)

---

## 1. MVP acceptance criteria (`02` §7) — status

| # | Criterion | Status | Evidence |
|---|---|---|---|
| 1 | Account-free visitor journey (missions, campaign, event registration, Hindi child-rights reading, impact dashboard, 375px viewport) | **Pass** | Public site + `/hi` knowledge; 115-test suite includes i18n and public-surface tests; a11y audit ran at 1280px with 360px floor covered by NFR-ACC-003 checks in the suite |
| 2 | Volunteer application → status outcome → assignment | **Pass** | Volunteer module + review queue shipped in R2; workflow + permission negative tests green |
| 3 | Draft project invisible until approved+published, audit-logged | **Pass** | CMS status machine tests (draft/in_review/approved/published transitions) |
| 4 | Field report + evidence → return → resubmit → approval gates aggregates | **Pass** | R3 field-report workflow with queue UI, evidence inline, tests + e2e scripts |
| 5 | Draft/unapproved content inaccessible publicly (automated) | **Pass** | Negative authorisation tests in the suite |
| 6 | No PII leakage in public pages/APIs/files (automated negatives) | **Pass** | Evidence download 403/401 for unauthenticated; finance-class PII refusals tested |
| 7 | Bilingual EN/HI on navigational + safety-critical surfaces | **Pass** | Chrome i18n parity tests; Hindi home/knowledge/projects; **now also** Hindi privacy notice + terms (`/hi/privacy`, `/hi/terms`) |
| 8 | Server-side permission enforcement incl. finance negatives | **Pass** | `can()` permission engine tests + finance e2e refusals |
| 9 | WCAG 2.2 AA critical journeys, no focus traps, zero critical axe violations | **Pass** | `docs/20`: 24/24 journeys green (axe-core 4.14 + target-size/focus/keyboard checks); contrast floor in `npm test` |
| 10 | Payment endpoints pre-gate return "not enabled" and are monitored | **Pass** | Donation APIs refuse with `DONATIONS_NOT_ENABLED`; gate state audited; monitoring checklist `21` §5 |

## 2. R4 launch hardening items — status (this close-out)

| Item (`17` §2 R4) | Status | Evidence |
|---|---|---|
| Accessibility audit (WCAG 2.2 AA critical journeys) | **Done** | `docs/20-accessibility-audit.md`; re-run: `node scripts/a11y-audit.mjs <base>`; 6 real defects fixed |
| Backup restore drill (incl. `fin` schema, `15` §9.7) | **Done** | `scripts/backup-drill.sh` — 28/28 checks: finance state created via API → back up → destroy → restore → restart → certificate verification, finance login, reconciliation zero-match, gap-free receipt continuation all verified |
| Load test at 10× expected launch traffic | **Done** | `scripts/load-test.mjs` — 111.8 rps served with 0 errors (paced 60-IP audience), p95 API 131ms (NFR-PER-004 ≤ 500ms), p95 pages 163ms; saturation ceiling 335 rps |
| Runbooks complete | **Done** | `docs/21-runbooks.md` — deploy/rollback, backup/restore, gate on/off, 6 incident runbooks, monitoring checklist, DPDP request handling, escalation matrix |
| DPDP artefact review (notice/terms final wording) | **Done** | `docs/22-dpdp-review.md` — v1.1 notices shipped EN+HI with 11 findings addressed; residual external actions listed |
| Security hardening pass (pen-test-class checklist, upload fuzzing, session lifecycle) | **Done (R4 pass, earlier)** | Commit `ebb8052`: AVIF/PDF metadata stripping, PDF active-content rejection, 300-buffer × 5-mime upload fuzzing, session lifecycle tests |
| Gate decision documented (donations on/off at launch, evidence-driven) | **Done** | §4 below |

## 3. Finance-module launch checklist (`15` §10) — status

| Item | Status |
|---|---|
| Gate metadata entered and verified (L-1) — 80G/12AB numbers + validity dates | **Blocked on MAITERYA** (external: the real registrations; the machinery refuses enablement without complete stored metadata, and L-3 wording auto-fills only from it) |
| Gateway KYC completed; sandbox → production webhook URLs configured | **Sandbox-proven** (KYC-complete metadata flow + HMAC-signed webhook verified end-to-end incl. dedupe/dead-letter paths); production URLs + real gateway KYC are external |
| Receipt wording approved (conditional 80G language) | **Sandbox-proven** (wording auto-fills from gate metadata only; `15` §2 rule 2 enforced); legal sign-off is external |
| Bank statement feed tested in sandbox; unmatched path tested | **Sandbox-proven** (reconciliation zero-match demonstrated on generated data; unmatched/dead-letter paths tested); a real bank feed is external |
| Refund flow tested in sandbox; dual-control threshold set | **Done in sandbox** (full refund e2e; ₹25,000 dual control with second finance approver; receipts void with cross-reference) |
| Receipt PDF rendering verified | **Done** (in-process PDF rendering for holder receipts; finance-e2e verifies register) |
| Reconciliation zero-match demonstrated on sandbox data | **Done** (`zeroMatch:true` in finance e2e and in the restore drill) |
| Finance roles + MFA enforced; access review scheduled | **Done** (finance class + MFA login enforced and tested); the recurring access review is an operational calendar item (`21` §5) |

## 4. Gate decision — donations at launch

**Decision: donations remain OFF at launch.** The donation machinery is complete and dormant behind `donations_enabled` (ADR-005). Enabling it requires stored L-1 evidence — the 12AB/80G registration numbers with validity windows, gateway KYC, bank verification, approved receipt wording, and a named approver — none of which exists yet (they are MAITERYA-side legal facts, not platform work). Per `17` §2 R4 exit criteria, the decision is evidence-driven, not deadline-driven: there is no L-1 evidence, so the gate stays closed. The pre-gate behaviour is honest and shipped: `/donate` shows the information page with alternative ways to support, payment APIs return "not enabled", and `/refund-policy` is published.

**Reactivation path:** `21` §3 (record L-1 metadata via the gate endpoint, verify `/donations/config` + one sandbox ₹100 payment, then announce). **Deactivation path:** same endpoint, instant, non-destructive.

## 5. Outstanding external items (the launch-blocking list for MAITERYA)

These are organisation-side, not platform-side:

1. L-1 legal pack: 12AB + 80G certificates (numbers, validity), bank account documentation, gateway production KYC — then the gate decision is revisited (§4).
2. Named grievance/data-protection contact for the notice + runbook (`22` §4, `21` §6).
3. Legal counsel reads the v1.1 privacy/terms wording (`22` §5).
4. Real bilingual content for the two mission pages (the critical path per `17` §5).
5. Hosting + domain + transactional email provisioning (`02` §9 assumptions A2–A5).
6. Safeguarding focal point designation before any child-facing volunteer assignment is used (`02` §9 A4).
7. Post-launch: re-check DPDP commencement dates; schedule the access review + annual restore drill (`21` §5, §2).

## 6. Sign-off row

| Track | Owner | Status |
|---|---|---|
| Platform (R1–R4 scope) | Platform team | Complete per §1–§2; evidence linked |
| Finance activation | Treasurer + platform owner | Pending L-1 evidence (§4) |
| Launch go/no-go | Board/platform owner | Ready to schedule once §5 items 1–6 close |
