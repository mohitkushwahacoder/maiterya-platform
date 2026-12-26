# 19 — Risks, Dependencies and Open Questions

**Project:** MAITERYA Web Platform
**Document status:** Draft for review — v1.0
**Date:** 2026-12-26
**Related:** all documents — this file is the decision-backlog that gates approval of the package

---

## 1. Risk register

| ID | Risk | Likelihood | Impact | Mitigation | Owner/trigger |
|---|---|---|---|---|---|
| R-01 | MAITERYA's statutory registrations (12AB/80G/CSR-1/FCRA/NGO Darpan) are missing, expired or delayed — donation/CSR features stall | Medium | High | Gates L-1…L-5 keep the platform launch-ready without them; donation information + enquiry route works pre-gate; registration verification is a named pre-R4 task | Product + MAITERYA admin |
| R-02 | Bilingual content capacity is lower than planned (bottleneck is reviewers, not translators) | High | Medium | Phase bilingual scope by priority (`06` §15): safety-critical + chrome first; translation-in-progress fallback designed; reviewer attribution workflow exists | Content lead |
| R-03 | Small dev team → timeline slip on R3/R4 | Medium | Medium | Releases are independently shippable (`17` §2); scope-cut rule pre-agreed (one mission area first) | Eng lead |
| R-04 | Child-facing activity occurs without safeguarding procedure/personnel in place | Medium | **Critical** | Child-facing gate is structural (server-enforced); no child accounts; no public abuse-report inbox; SG referral feature stays off until procedure + trained officer exist | Safeguarding officer (A4) |
| R-05 | Payment-gateway onboarding friction (KYC, NGO documentation) | Medium | Medium | Early KYC prep in R4 with checklist; sandbox-first development; bank documentation task assigned pre-R4 | Finance + admin |
| R-06 | Legal-landscape shift (DPDP challenge, rules amendments) | Medium | Medium | Design targets the strictest plausible reading; legal review checkpoints at R4 and pre-May-2027; risk tracked in `14` | Legal counsel |
| R-07 | Supreme Court challenge to DPDP Rules alters commencement/obligations | Low–Med | Medium | Commencement-targeted artefacts are good practice regardless; if struck down, artefacts remain as privacy best practice | Legal counsel |
| R-08 | Reputational incident (unverified figure published, child image misuse) | Low | High | Verification workflow + consent gates make both structurally hard; correction trail public-facing; incident runbook includes comms step | Programme + comms |
| R-09 | Data breach | Low | Critical | Security architecture (`13`); quarterly restore drills; incident runbook; DPDP breach-notification process documented pre-obligation | Eng lead |
| R-10 | Volunteer-data misuse (PII sprawl across modules) | Medium | Medium | Single identity module owns PII; application review surfaces show record data only; retention scrub jobs; field data is aggregates-only | Eng + safeguarding |
| R-11 | Hosting/vendor lock-in or cost drift | Low | Low | Managed services with exportable data (Postgres dumps, storage objects); budget envelope tracked monthly | Eng lead |
| R-12 | Key-person dependency (single dev knows the system) | High | Medium | This documentation package + runbooks + ADRs + code review discipline | Eng lead |
| R-13 | Over-scoping ("just one more feature") erodes security/QA gates | Medium | High | Deferred list (`06` §17) is binding; DoD (`17` §6) requires negative authorisation tests; any scope addition must pass the data-minimisation checklist | Product |
| R-14 | 1098 helpline operational changes cause outdated help-centre info | Medium | Low | Help entries are curated content with review cadence (quarterly); 112 always shown as primary emergency number | Content lead |
| R-15 | Donation-gate metadata entered with wrong/expired registration details | Low | High | Metadata form records validity windows; renewal reminder; 80G copy auto-expires with the window | Finance |

## 2. External dependencies

| Dependency | Needed for | Status |
|---|---|---|
| MAITERYA registration documents | Transparency page, gates L-1…L-6 | Awaiting from organisation (OQ-04) |
| Bank account + gateway KYC docs | Donation activation (post-R4) | Awaiting |
| Designated safeguarding officer + written procedure | Child-facing features, referral records | Assumption A4 — unconfirmed |
| Brand assets (logo, colours, fonts licensing) | Design system finalisation | Assumption A2 — unconfirmed |
| Bilingual reviewer (safety-critical content) | J13 workflow, help-centre publication | Capacity unknown (R-02) |
| Domain, email service account | Transactional email, DNS | Assumption A3 |
| Hosting budget approval | Environments beyond free tiers | Assumption A5 |
| Legal counsel review (privacy/terms/receipt wording) | R4 exit | To schedule |

## 3. Open questions (must be resolved before/during approval)

**Blocking the baseline:**

- **OQ-01:** Official spelling/branding: "MAITERYA" (brief) vs "Maiterya" (blueprint)? Affects brand, domain, structured data, all copy.
- **OQ-02:** Which release window is the target for MVP (R2-complete vs R4-complete launch definition)?
- **OQ-03:** Who maintains the code long-term (in-house dev, agency, volunteer developers)? — decides ADR-002 revisit timing and documentation depth.
- **OQ-04:** Actual registration inventory for MAITERYA (L-1…L-6 checklist items in `14` §6) — provide certificates or confirm "not held".

**Product decisions to confirm:**

- **OQ-05:** Do events genuinely need capacity (or is open attendance the norm)? — affects J6 complexity.
- **OQ-06:** Which indicators in `06` §8.1 match MAITERYA's real programmes? (starter set marked "confirm").
- **OQ-07:** Will MAITERYA publish bank-transfer donation details pre-gate (allowed) or only enquiry route?
- **OQ-08:** Is a state-specific fundraising-regulation review needed (scope assumed national; states vary)?
- **OQ-09:** Are child-facing activities planned in the first 6 months (drives priority of SG operational readiness vs software gate)?

**Technical defaults chosen (challenge if wrong):**

- **OQ-10:** Single-Next.js-app MVP with core-layer extraction seam (ADR-002) — acceptable vs building the separate API service now?
- **OQ-11:** Cookie-session auth (ADR-004) — acceptable given no external API consumers in MVP?
- **OQ-12:** Hosting provider choice (managed Next.js platform vs container PaaS) — decides at R1 kickoff.
- **OQ-13:** Payment gateway selection — decided at R4 sandbox start (criteria in `12` §4).

## 4. Decision log summary (frozen or pending)

| Decision | Status | Where |
|---|---|---|
| One responsive web app; no native apps | Frozen (user brief) | `02`, ADR-002 |
| Modular monolith | Frozen | ADR-001 |
| Single Next.js app MVP | **Pending OQ-03/OQ-10** | ADR-002 |
| Postgres + Drizzle, SG schema separation | Frozen | ADR-003/006 |
| Cookie sessions + MFA admin | Frozen | ADR-004 |
| EN/HI day-one architecture | Frozen | ADR-008 |
| Donations gated by L-1 metadata | Frozen | ADR-005 |
| No child accounts; aggregate-only beneficiary data | Frozen | `13` §3 |
| Payment gateway vendor | Pending OQ-13 | `12` |
| Launch with donations on or off | Pending evidence | `15` §1 |

## 5. What would change this package materially

1. MAITERYA confirms **no 12AB/80G at all** → donation module drops to permanent information-only mode until registered (minor plan change).
2. A **second client** (mobile app commitment) → ADR-002 revisited; API extraction becomes R3 work.
3. **FCRA registration confirmed** → foreign-contribution flow design becomes a legal-review work item (new module, gated).
4. **Large CSR partnership signed early** → CSR portal priority moves to R4.
5. **DPDP landscape shift** (challenge outcome) → `14` §2/§3 revisited; product posture unchanged (privacy-by-design stands).
