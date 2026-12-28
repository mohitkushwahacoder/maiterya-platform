# 22 — DPDP Wording Review (Privacy Notice & Terms)

**Project:** MAITERYA Web Platform
**Document status:** Complete — v1.0
**Date:** 2026-12-28
**Related:** `13-security-privacy-safeguarding.md` (§4 DPDP design), `14-legal-compliance-checklist.md` (§2 phased commencement), `15-donation-finance-reporting.md` (§2 copy rules), `21-runbooks.md` (§6 request handling)

---

## 1. Scope and method

R4 close-out item: "DPDP artefact review — notice/terms final wording." Reviewed the published `/privacy` and `/terms` pages against the DPDP Act 2023 + DPDP Rules 2025 duties the platform design targets (`13` §4), against the phased commencement timeline verified in `14` §2 (first provisions 13 Nov 2025; main obligations ss.3–17 on **13 May 2027**), and against the platform's own implementation (what the code actually does — notice wording may never promise something the product does not do).

**Review basis:** (a) DPDP fiduciary duties — notice (s.5), consent mechanics (s.6), security safeguards (s.8), breach notification (s.7), children's data (s.9), principal rights (s.13 incl. nomination), grievance redressal (s.13(3)); (b) the product's verified behaviour — consent version recorded at form submit, EXIF stripped at evidence ingest, evidence malware-scanned, finance-class-only donor PII, unchecked marketing-consent box, monthly scrub/retention classes (`11` §6), audit trail.

## 2. Findings and dispositions

| # | Finding on the v1 wording | Disposition (v1.1, shipped 2026-12-28) |
|---|---|---|
| 1 | No statement of **who the data fiduciary is** or how to reach the person responsible for data protection | "Who we are" section added: MAITERYA as fiduciary, contact page as the channel, routed to the data-protection responsible person |
| 2 | **Purpose notice** mixed into "what we collect" without the donation-specific data (name/address/PAN, finance-class visibility) | Purposes restated per service; donation data collection + its restricted visibility disclosed explicitly |
| 3 | **Consent withdrawal** never explained (s.6 mechanics) | "Consent and withdrawal" section: marketing consent is a separate unticked box, never required; withdrawal does not affect completed lawful processing |
| 4 | No **security-safeguards statement** (s.8 duty of transparency about safeguards) | "Security and breach notification": access-controlled stores, audited admin actions, encrypted transport, upload malware scanning |
| 5 | No **breach-notification commitment** (s.7) | Board + affected-individuals notification as required once duties commence (13 May 2027); earlier on own commitment if risk is material — matches `13` §12 |
| 6 | **Retention** was vague ("defined period") | Concrete classes: finance 8-year, audit 7-year, safeguarding per policy; anonymise-instead-of-delete for retained records |
| 7 | **Rights** lacked the nomination right (s.13) and escalation path | Nomination on death/incapacity added; escalation to the Data Protection Board once complaint machinery operates |
| 8 | **Children** section silent on the POCSO-consistent routing posture | Wording now states adults reporting child-related matters are directed to statutory channels (112/1098), not to the platform |
| 9 | **Sharing** said "no sale" but never named the processors | Payment gateway (when enabled) + hosting named as the only processors, function-limited |
| 10 | Terms v1 had no **personal-data cross-reference**, no donation-terms linkage, no governing law, no account-security responsibility | Terms v1.1: privacy-notice cross-reference; donation terms under the published refund policy with the pause/discontinuation clause; credentials + mandatory MFA responsibility; governing law of India |
| 11 | The notice existed **only in English** while the site serves Hindi content | Full Hindi versions published at `/hi/privacy` (गोपनीयता सूचना) and `/hi/terms` (उपयोग की शर्तें), linked from the Hindi home and cross-linked from the English pages |

## 3. Verified against implementation (wording must match behaviour)

- "Evidence uploaded with field reports is stored with location and device metadata removed at ingest" — matches the EXIF/XMP/AVIF/PDF stripping at upload (R4-prep/R4 passes, audit-trailed).
- "Evidence files are scanned for malicious content" — matches the malware-scan hook (stub/ClamAV seam; refused 422 + audited).
- "Visible only to the finance team" — matches the finance-class authorisation on donor PII (`Finance class only` refusal path is tested).
- "Marketing consent … separate, un-ticked box" — matches the donate form's unchecked optional consent.
- "Consent version recorded" — forms submit `consent version v1`; the notice is versioned (v1.1) and dated.

## 4. Deliberately NOT claimed (honesty over completeness)

1. **No grievance officer named yet** — the notice routes to the contact channel; the named officer is filled at launch per `14` §5 (a real person + designation, not a placeholder).
2. **No claim of current statutory compliance** — duties commence 13 May 2027; wording commits to the mechanics, not to a compliance status that does not yet exist.
3. **No biometric or sensitive-category claims** — the platform does not process those; the notice does not imply it does.
4. **Children's data**: the stronger posture ("do not collect at all", `13` §4(5)) is stated as product fact, not as a legal exemption argument.

## 5. Residual external actions (at launch, not code)

- [ ] Name the grievance/redressal officer and channel in the contact page once MAITERYA designates one.
- [ ] Legal counsel reads the v1.1 wording before launch (recommendation of `14` §1's review discipline).
- [ ] Re-check the phased commencement dates closer to launch (a constitutional challenge is pending — risk R-07 in `19`).
