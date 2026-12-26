# 18 — Testing Strategy and Acceptance Criteria

**Project:** MAITERYA Web Platform
**Document status:** Draft for review — v1.0
**Date:** 2026-12-26
**Related:** `02-prd.md` §7 (MVP acceptance criteria), `03-functional-requirements.md` (FR-IDs), `04-non-functional-requirements.md` (NFRs)

---

## 1. Test philosophy

1. **Trust-boundary tests first:** the platform's core promise is "nothing unapproved or private leaks, and nothing privileged is reachable by the unprivileged." Those guarantees are tested as executable negative assertions, not by inspection.
2. **Every FR has a home:** requirement IDs from `03` map to automated or manual cases below; the matrix in §8 is the traceability contract.
3. **Bilingual and accessibility are CI gates, not QA afterthoughts** (missing HI strings or a critical axe violation fails the build).
4. **Realistic environments:** staging with synthetic data only; payment testing in gateway sandbox; a11y manual passes on real Android + desktop + screen reader.

## 2. Test layers

| Layer | Tooling direction | Scope | Runs |
|---|---|---|---|
| Unit | Vitest/Jest-class | Business logic in `core/` modules (pure functions): lifecycle transitions, capability engine, receipt numbering, aggregate computations | Every commit |
| Integration | Test containers (Postgres) + route handlers | DB-backed flows: publication gates, registration capacity (concurrency), field-report workflow, webhook processing (signature/replay/idempotency) | Every commit |
| E2E | Playwright-class | Critical journeys (J1–J13 subset, below) across viewports (360px, 768, 1440) + EN/HI | Pre-release |
| A11y | axe-core in E2E + manual audit (NVDA/TalkBack + keyboard) | Public templates + key admin pages; keyboard-complete critical journeys | CI + per release |
| i18n | String-completeness checker + snapshot of chrome in both locales | EN/HI parity; layout tolerance (no truncation/overflow at 360px) | CI |
| Security | Negative authorisation suite + upload fuzzing + dependency audit + CSP/regression | See §5 | CI + per release |
| Performance | Lighthouse CI budgets + load test (k6-class) | NFR-PER targets; launch load at 10× expected traffic | Per release |
| Operational | Backup restore drill + webhook dead-letter replay + job failure recovery | Runbook execution in staging | Quarterly (restore) / per release (drills) |

## 3. Critical journey automation (E2E coverage map)

| Journey (`07`) | Automated E2E scenarios |
|---|---|
| J1 Discover | Home → mission → project page; persistent CTAs present on every page; no login prompt encountered |
| J2 Learn | Knowledge filter → article EN → switch HI (counterpart exists / graceful notice); resource download |
| J3 Help | Get-help page shows 1098/112 + "not an emergency service" copy (assert on content) — in both locales |
| J4 Concern | Submit form → ticket → status transitions visible; submitter data absent from any public artifact |
| J5 Volunteer | Application → reviewer approve → applicant status reflects; child-facing assignment rejected pre-authorisation (negative) |
| J6 Event | Register (capacity enforced; duplicate blocked) → confirmation email (sandbox capture) → staff attendance marking |
| J7 Project publish | Draft invisible publicly (fetch as anonymous asserts 404) → submit → approve → publish → visible; transitions in audit log |
| J8 Field report (P1) | Draft autosave → submit → return with comment → resubmit → approve → values appear in aggregates; unapproved values absent (negative) |
| J9 Impact (P1) | Observation → verify → dashboard tile with definition/unit/period; correction creates version + "corrected" badge |
| J10 Donation (sandbox, post-gate) | Intent → pay (sandbox) → webhook (valid/forged/replayed) → receipt issued; forged/rejected webhooks produce no records |
| J12 Safeguarding | No public abuse-report route exists (assert); SG pages unreachable for non-SG roles (negative) |
| J13 Translation | EN create → request HI → translate → review → publish → hreflang alternates correct |

## 4. Data-integrity test specifics

- **Concurrency:** two simultaneous registrations for capacity-1 event → exactly one succeeds; receipt numbering under 50 parallel donations → gap-free.
- **Aggregates:** observations rejected post-aggregation recalculate public aggregates; corrections supersede correctly (no double-count).
- **Idempotency:** donation intent + webhook replayed 3× → single donation/receipt.
- **Retention scrub:** seeded aged records → scrub job anonymises without breaking aggregates.

## 5. Security test suite (per release)

1. **Negative authorisation matrix:** for each privileged endpoint in `12`, call with: anonymous, volunteer, field_worker, and wrong-scope staff sessions → expect 403/404 + audit of attempt; assert response bodies contain no record data.
2. **Object-level:** volunteer A fetching volunteer B's application → denied.
3. **Publication gate sweep:** anonymous fetch of every draft/unapproved entity by guessed slug/ID → 404; API listing excludes them.
4. **Upload fuzzing:** polyglot files, oversized, wrong-MIME, EXIF payloads → rejected/stripped; consent-gate on child-identifiable media enforced.
5. **Session lifecycle:** privilege change revokes sessions; MFA bypass attempts; cookie flags present.
6. **Webhook forgery:** invalid signature, replayed event, amount-mismatch → rejected, logged, no state change.
7. **Dependency/container audit** clean or risk-accepted with justification.
8. **CSP regression:** inline-script injection attempt on rendered pages blocked.

## 6. Accessibility & i18n acceptance

- axe-core: zero critical violations on public templates; zero serious on admin key pages.
- Keyboard walkthrough checklist (documented, executed per release): volunteer application, event registration, admin review queue, language switcher, content editor.
- Screen reader smoke (one per release, NVDA + TalkBack): home → project → help page.
- 360px viewport: no horizontal scroll; no clipped text in either locale (automated per template).
- Contrast tokens audited once and locked; any new colour passes the token gate.

## 7. Performance acceptance

- Lighthouse mobile ≥ 85 (public templates); LCP ≤ 2.5s on throttled 4G profile for home/project/article.
- Load test: launch traffic × 10 (from NFR-SCA-001 envelope: ~50k sessions/month peak-day equivalent) → p95 API ≤ 500ms reads; no DB connection saturation; CDN cache-hit ≥ 85% on public assets.

## 8. Traceability matrix (FR → tests)

| FR group | Coverage |
|---|---|
| AUTH (001–010) | E2E J-auth suite + unit (token lifecycle) + security §5.5 |
| GEO (001–004) | Unit (hierarchy) + E2E filters + negative (scope) |
| CMS (001–010) | Integration (lifecycle/bilingual) + CI i18n + security §5.3 (publication sweep) |
| PROG (001–013) | E2E J7/J6 + concurrency tests + unit (status machines mirror `11` §4) |
| VOL (001–010) | E2E J5 + negative child-facing + unit (gate logic) |
| FLD (001–006) | E2E J8/J4 + integration (workflow) + upload fuzzing |
| FIN (001–010) | Sandbox E2E J10 + idempotency/concurrency + reconciliation zero-match job test |
| IMP (001–007) | E2E J9 + aggregate unit tests + negative (unapproved exclusion) |
| PART (001–004) | E2E enquiry routing + SLA aging unit |
| NOTIF (001–004) | Integration (queue, retries, preferences) |
| ADMIN (001–007) | E2E admin journeys + audit assertions on every mutation |
| SG (001–005) | Negative tests (no public route; non-SG denied) + access-log assertions |

**Rule:** a merged feature without its matrix row filled is a process violation — the matrix is the acceptance ledger.

## 9. Release acceptance ritual

1. Full CI green (incl. i18n, axe, budgets).
2. E2E suite green on staging (both locales, all viewports).
3. Security suite report reviewed; no unexplained 403-anomalies.
4. Restore drill executed (or quarterly cadence documented as current).
5. Release notes include: FR-IDs delivered, known issues, flag states (`donations_enabled` state recorded).
6. Sign-off: product + engineering; launch checklist items relevant to the release ticked in `02` §7.

## 10. Bug severity classes (triage contract)

| Class | Definition | Response |
|---|---|---|
| S0 | Child-safety, data leak, payment integrity, security breach path | Immediate; rollback if needed; postmortem |
| S1 | Core journey broken for a user class; audit trail broken | Fix within release week |
| S2 | Degraded but usable; a11y barrier on non-critical page | Next sprint |
| S3 | Cosmetic/copy | Backlog |

Any S0 triggers the incident runbook (`10` §9) including the DPDP breach-assessment step when personal data is involved.
