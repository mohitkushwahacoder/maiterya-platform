# 15 — Donation, Finance and Reporting Workflows

**Project:** MAITERYA Web Platform
**Document status:** Draft for review — v1.0
**Date:** 2026-12-26
**Related:** `14-legal-compliance-checklist.md` (gates L-1/L-3/L-4), `12-api-integration-spec.md` (§4 payments), `11-database-schema.md` (finance domain)

---

## 1. Preconditions and gating

The finance module exists in code from R4 but stays **dormant behind `donations_enabled`**, which requires stored gate metadata (ADR-005):

```text
Enable donations requires:
  L-1 evidence recorded: 12AB/80G status (numbers + validity windows), gateway
  KYC completed, bank account verified, receipt wording approved, approver name.
Pre-gate behaviour:
  /donate → information page + enquiry form + optional bank-transfer details
  (displayed only if MAITERYA approves); payment APIs return "not enabled".
```

Hard sub-gates after enablement:

| Sub-gate | Control |
|---|---|
| Deductibility claims (80G) | Only when L-3 verified; wording carries registration number + validity window |
| Project-earmarked giving | Only for projects flagged earmarkable (budget/finance rules confirmed) |
| Foreign contributions | Rejected regardless (currency/geo checks) until L-4 cleared; then a separate FCRA-compliant flow decision — **out of this package's scope** (flagged for legal review, see `19` OQ) |

## 2. Copy and trust rules (donation pages)

1. State exactly what a donation funds (general or named project); no vague "change a life" claims.
2. Deductibility sentence appears **only** with valid 80G: "Donations are eligible for deduction u/s 80G of the Income Tax Act, 1961 — Registration No. ⟨number⟩, valid to ⟨date⟩." (Angle-marked slots are filled automatically from gate metadata — never typed by hand; absent while L-3 is unverified.)
3. Refund policy link adjacent to the donate action (post-gate).
4. No countdown timers, guilt framing, or pre-ticked amount manipulation (pre-set suggested amounts are fine; pre-selected recurring is not).
5. Donor data handling statement links to privacy notice; consent for optional marketing is a separate, unchecked box.

## 3. One-time donation flow (post-gate)

```mermaid
sequenceDiagram
    participant D as Donor (browser)
    participant W as Web app
    participant G as Payment gateway
    participant Q as Jobs/queue
    D->>W: Select purpose + amount (idempotency key generated)
    W->>W: Create payment_order (created) + validate INR/domestic
    W->>G: Create gateway order (server-side only)
    G-->>W: gateway_order_ref
    W-->>D: Checkout session
    D->>G: Pay (UPI / card / netbanking)
    G->>W: Signed webhook (payment success)
    W->>W: Verify signature → dedupe (gateway_event_id) → re-fetch order status from G API
    W->>W: Match amount+currency → payment_order → paid
    W->>Q: Enqueue receipt issuance + thank-you email
    Q->>W: Create donation + receipt (gap-free receipt_no) + PDF
    D->>W: Redirect back → status page polls order (never trusts redirect alone)
    Note over W,G: Failures: signature mismatch → reject + log; replay → no-op; mismatched amount → dead-letter + alert
```

**Invariant rules:** the browser redirect never marks success; every webhook is re-verified against the gateway API; all transitions idempotent; `payment_orders` and `donations` 1:1; the donation record materialises only from a verified paid order.

## 4. Recurring donations (P2)

Mandate-based (UPI AutoPay / e-mandate) via gateway; donor-controlled cancellation in `/app`; skipped-cycle handling; not in MVP scope (deferred per `06` §17 rationale: mandate ops overhead).

## 5. Refunds

- Trigger: donor request within policy window, duplicate charge, or failed service commitment.
- Flow: finance user records refund → gateway refund API → `refunds` row linked to donation; receipt **not** deleted — marked `refunded` with cross-reference; general ledger correctness preserved by append-only records; approval requires two finance-class users? — no: **single finance_manager can execute**; amounts above a configurable threshold require a second approver (dual control).
- Refund policy text (window, conditions) is a published page (pre-gate OK).

## 6. Reconciliation (daily job + monthly close)

```text
Daily:   pull gateway settlement report → match gateway_txns ↔ payment_orders ↔ donations
         unmatched > 0 → alert + queue view in admin
Monthly: finance_manager runs close: statement export, 10BD/10BE-shaped CSV (FYE tooling
         for auditor), expense entries vs project allocations, utilisation summary
         per earmarked project
```

- Reconciliation status is a first-class admin view (`16` §3); zero-match is the acceptance target (FR-FIN-003).
- Expenses: entered by finance users with voucher references; project-level totals visible to programme managers as **read-only aggregates** (no donor identities — capability separation per `05` §4).

## 7. Utilisation and project-fund reporting

- Earmarked donations roll up to the project; general-fund allocations to projects recorded as `expenses`/allocation entries; project utilisation summary = (funds received for project) − (recorded project expenditure) + commitments, rendered for programme reports.
- CSR-facing utilisation report (P2 portal deferred): generated as PDF from the same aggregates — one source of truth; no separate spreadsheet path.

## 8. Financial reporting surfaces

| Report | Audience | Content |
|---|---|---|
| Donation statement export (10BD/10BE-shaped CSV) | treasurer/CA | donor fields, amounts, dates, modes — for statutory filing prep by the accountant |
| Monthly reconciliation report | finance | matched/unmatched/refunds/fees summary |
| Project utilisation summary | programme/CSR partners | funds in, spent, balance, period |
| Annual transparency summary | public | aggregate-only figures (approved), published via transparency page |
| Receipt register | finance | gap-free receipt_no audit list with voids/corrections |

## 9. Controls and audit

1. Gap-free receipt numbering with void-reason entries (never reuse).
2. Dual-control threshold for refunds; all finance actions audit-logged.
3. Donation PII (names/addresses) visible only to finance class; programme sees aggregates.
4. `is_foreign_source` flag monitored; rejection log reviewed weekly pre-FCRA.
5. Fees/costs recorded as separate expense category (net vs gross transparency on reports).
6. No direct edits to donation records — corrections via superseding entries.
7. Backups of `fin` schema included in the standard backup scope; restore drill covers it.

## 10. Launch readiness for the finance module (checklist)

- [ ] Gate metadata entered and verified (L-1) — 80G/12AB numbers + validity dates
- [ ] Gateway KYC completed; sandbox → production webhook URLs configured
- [ ] Receipt wording approved (conditional 80G language)
- [ ] Bank statement feed tested in sandbox; unmatched path tested
- [ ] Refund flow tested in sandbox; dual-control threshold set
- [ ] Receipt PDF rendering verified (bilingual fields where needed)
- [ ] Reconciliation zero-match demonstrated on sandbox data
- [ ] Finance roles + MFA enforced; access review scheduled
