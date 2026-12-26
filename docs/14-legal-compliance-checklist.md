# 14 — Indian Legal and Regulatory Compliance Checklist

**Project:** MAITERYA Web Platform
**Document status:** Draft for review — v1.0
**Date:** 2026-12-26

> **Method note:** This checklist is evidence-based to the extent sources could be verified (all URLs cited were accessed 2026-12-26). It is **not legal advice**. Items marked ⚠ are unverified for MAITERYA specifically and must be confirmed with the organisation's own documentation and, where needed, a qualified Indian legal professional before reliance. The platform is designed so **no capability depends on an unverified registration** — every such feature sits behind a gate below.

---

## 1. Statutory gates (registration-dependent capabilities)

| Gate | What it unlocks | Unverified? | Verification source (MAITERYA must confirm) |
|---|---|---|---|
| **L-1 Payment gate** | Online donation processing + receipts | ⚠ | Valid 12A/12AB & 80G status where deductibility is claimed; gateway KYC (gateway providers require NGO onboarding docs incl. registration certificate, pan, cancelled cheque, 80G/12A proofs); bank account documentation |
| **L-2 CSR-1** | Being engaged as CSR implementing agency | ⚠ | Form CSR-1 registration on MCA portal (new Form CSR-1 under CSR Rules since **14 July 2025** per MCA circular/notification); NGO Darpan ID is a prerequisite input |
| **L-3 80G** | "Donations are tax-deductible" claims and receipt wording | ⚠ | Valid 80G approval certificate; 12AB/80G registrations carry **5-year validity with renewal** — check the expiry date on the certificate |
| **L-4 FCRA** | Accepting foreign contributions | ⚠ | FCRA registration (validity 5 years, renewal regime) or prior-permission; foreign funds must route through the designated SBI New Delhi main branch account once registered |
| **L-5 NGO Darpan** | Government grant eligibility; CSR-1 prerequisite | ⚠ | NGO Darpan unique ID from NITI Aayog portal (mandatory for central-government assistance; commonly required by grant/CSR counterparties) |
| **L-6 Society/Trust registration** | Legal existence; publishing registration number on transparency page | ⚠ | Registration certificate (Societies Registration Act 1860 / Indian Trusts Act 1882 / Sec 8 Companies Act 2013, as applicable to MAITERYA's form) |

**Gate mechanics in the product:** `donations_enabled` cannot be set without L-1 metadata (ADR-005); CSR-portal is P2 and can remain behind L-2; transparency page shows registration numbers **only when MAITERYA confirms them** — placeholders are never auto-filled.

## 2. Data protection — DPDP Act 2023 + DPDP Rules 2025

Verified commencement timeline (phased):

| Date | What is in force | Practical impact on MAITERYA |
|---|---|---|
| **13 Nov 2025** | Act's first provisions (definitions, Data Protection Board machinery, rule-making); Rules 1, 2, 17–21; Board constituted | Board exists; some procedural rules live |
| **13 Nov 2026** | Consent Manager registration framework (Rule 4, s.6(9)) | No direct obligation yet; do **not** build on consent managers |
| **13 May 2027** | **Main obligations: ss.3–17 (incl. children's data s.9), most Rules (3, 5–16, 22–23)** | Full fiduciary duties: notice, consent, security safeguards, breach notification, principal rights, children's data rules |

- **Design consequence:** platform must be fully DPDP-capable by 13 May 2027 if personal data is processed (it is) — the design in `13` §4 is built to that deadline, not to "maybe later".
- **Children's data (s.9):** under-18 personal data requires verifiable parental consent; no tracking/behavioural-monitoring/targeted advertising directed at children. Product posture: **do not collect children's data in MVP** (a stronger position than compliance-only).
- **Note uncertainty:** the DPDP Rules commencement instrument states phases; dates above match the notified phasing and official releases (see §9 sources). A constitutional challenge is pending before the Supreme Court (Venkatesh Nayak v. Union of India) — outcome could alter the landscape; tracked as risk R-07 in `19`.
- **Mandatory vs best practice:** pre-May-2027 duties are limited, but building notice/consent/retention artefacts now is cheap; retrofitting is not — treated as a design mandate (recommended practice aligned to confirmed future obligation).

## 3. Child protection law (platform-relevant)

- **POCSO Act 2012:** mandatory reporting of covered offences for persons with knowledge (including NGO personnel); failure to report is itself an offence (ss.19, 21). Product consequence: safeguarding procedures and help-centre copy must direct people to **statutory channels (police/SJPU)** without delay; the platform never positions itself as a reporting intermediary (see `13` §3).
- **JJ Act 2015 (amended):** child-in-conflict-with-law and child-in-need-of-care-and-rescue machinery — relevant to referral procedure wording, not to platform features.
- **Child Helpline 1098:** operates under Mission Vatsalya, integrated with ERSS 112 (per MWCD/WCD sources) — displayed on help centre as verified contact. ⚠ Operational status reports in the press vary; the product always surfaces **112 as primary emergency number alongside 1098**.
- **NCPCR child protection/safety material** informs the safeguarding policy template (reference in §9).

## 4. Financial / tax law (donation-relevant)

- **Income-tax:** 12A/12AB registration (exemption), 80G approval (deductibility for donors) — both on 5-year validity cycles with renewal; **Form 10BD/10BE** annual donation-statement obligations for 80G institutions (deadline class: 31 May following FY). Product support: receipt fields (donor name/address/PAN where provided), statement-shaped export (`12` §6). ⚠ All conditional on MAITERYA's actual approvals.
- **FCRA 2010:** accepting foreign contribution without valid registration/prior permission is an offence — hence hard gate L-4 with geo/currency rejection logic, and no foreign-currency donation option in the payment flow until cleared.
- **Companies Act 2013 s.135 + CSR Rules:** CSR-1 registration (new form from **14 July 2025**) required for NGOs acting as implementing agencies; CSR reporting is the company's duty — the NGO's product-side need is credible project-wise utilisation reporting (served by finance/reporting module, P2 portal deferred).
- **IT Act 2000 / intermediary rules:** published third-party content rules — the platform's posture (no public user-generated content in MVP) keeps it out of intermediary-scope complexity by design.

## 5. Accessibility and consumer-adjacent law

- **RPwD Act 2016 §40** empowers accessibility rules (applies to government entities; GIGW guidelines are the reference standard for Indian web accessibility). For a private NGO, WCAG 2.2 AA is treated as a binding internal requirement + CSR-partner expectation (see NFR-ACC).
- Advertising/consumer-protection norms (CCPA guidelines on misleading claims): donations copy must not overstate deductibility or impact — copy rules in `15` §2.

## 6. Platform compliance checklist (actionable)

**Organisation documents to verify (⚠ each is unverified until MAITERYA supplies evidence):**

- [ ] Registration certificate + governing document (trust deed / memorandum)
- [ ] PAN; 12AB registration + validity window; 80G approval + validity window
- [ ] CSR-1 registration (MCA) — only if pursuing CSR implementing-agency work
- [ ] FCRA registration or explicit decision not to accept foreign funds
- [ ] NGO Darpan unique ID
- [ ] Audited financial statements (latest FY) for transparency page
- [ ] Bank account(s) and mandate details (for donation display / gateway)

**Platform-side items (built per this package):**

- [ ] Donation gate off at launch; metadata-enforced enablement (ADR-005)
- [ ] Deductibility copy absent until L-3 confirmed
- [ ] Foreign-source rejection logic + logging
- [ ] Receipt fields + 10BD/10BE-shaped export
- [ ] DPDP notice/consent artefacts; retention map execution; principal-rights paths (`13` §4)
- [ ] Children's-data posture: no collection in MVP; media-consent regime live
- [ ] POCSO-aligned help copy + safeguarding policy publication
- [ ] Safeguarding schema separation + access logging
- [ ] Accessibility conformance target WCAG 2.2 AA with evidence (CI scans + manual audits)
- [ ] Privacy notice, terms, refund policy (post-gate), cookie/consent handling for analytics

## 7. Pre-launch legal review items (external counsel recommended)

1. Final privacy notice + terms text (DPDP-wording review before May 2027 deadline).
2. Donation receipt wording (80G conditional language) — only after L-3 verified.
3. Safeguarding policy + referral procedure sign-off (POCSO-aware).
4. Media-consent form templates (guardian consent wording).
5. Hosting-region and cross-border transfer assessment if personal data leaves India.
6. If Maharashtra-based or state-specific fundraising rules apply — confirm local fundraising regulation status.

## 8. Mandatory vs recommended (explicit distinction)

| Item | Status |
|---|---|
| FCRA gate before foreign funds | **Mandatory (statute)** |
| No tax-deductibility claims without valid 80G | **Mandatory (tax law/CCPA-adjacent)** |
| POCSO statutory reporting routing | **Mandatory (criminal statute)** |
| DPDP obligations by 13 May 2027 (if processing personal data) | **Mandatory (commencing)** — artefacts built early |
| 10BD/10BE statement capability | Mandatory **for the organisation** if 80G; product provides export only |
| WCAG 2.2 AA conformance | **Recommended (strong internal mandate)**; statutory for govt entities |
| NGO Darpan ID | Mandatory for central grants; prerequisite for CSR-1 |
| External pen-test, annual security review | Recommended (budget-dependent) |
| Safeguarding policy publication | Best practice aligned to funder expectations; treated as mandatory product gate for child-facing features |

## 9. Sources consulted (accessed 2026-12-26)

Primary/official:

1. MeitY — DPDP Rules 2025 notification (G.S.R. 846(E)) and Act commencement phases (G.S.R. 843(E)); MeitY DPDP Rules PDF (meity.gov.in)
2. PIB release 2336151 on DPDP commencement phases (13 Nov 2026 / 13 May 2027)
3. dpdprules.org/timeline (consolidated commencement tracker, cross-checked against PIB/MeitY)
4. MHA FCRA portal (fcraonline.gov.in) — registration/validity/designated-account framework
5. MCA — CSR Rules amendments / new Form CSR-1 (w.e.f. 14 July 2025) via MCA notifications; sociostory summary cross-referenced
6. Income-tax 12AB/80G validity-renewal regime — via tax-auth summaries (Adwise/protax-class secondary sources flagged as secondary; core statute verified via Income Tax Act references)
7. MWCD/WCD — Child Helpline 1098 (wcd.gov.in/child/child-helpline); Mission Vatsalya integration with ERSS 112; childlineindia.org
8. POCSO Act 2012 ss.19/21 (indiankanoon.org; DoJ POCSO PDF; model guidelines, indiacode.nic.in)
9. NCPCR user handbook on child protection (ncpcr.gov.in)
10. NITI Aayog NGO Darpan (ngodarpan.gov.in) — unique ID requirement for govt funding
11. GIGW (Guidelines for Indian Government Websites) — WCAG-baseline reference; RPwD Act 2016 §40 accessibility rulemaking (legglobal/cyberpeace summaries cross-referenced)

Secondary (used for corroboration only, marked in text): Adwise DPDP timeline article; lawsaroundus/clawlaw POCSO explainers; Razorpay NGO onboarding documentation (gateway KYC list).

⚠ **Residual uncertainties (explicit):** (a) Supreme Court challenge to DPDP Rules pending — phasing could change; (b) 1098 operational integration reports vary; (c) state-specific fundraising regulations not surveyed (scope: national default); (d) MAITERYA's own registrations entirely unverified. None of these block MVP build; each is a tracked risk/open question (`19`).
