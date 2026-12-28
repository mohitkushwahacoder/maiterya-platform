# 21 — Operations Runbooks

**Project:** MAITERYA Web Platform
**Document status:** Complete — v1.0
**Date:** 2026-12-28
**Related:** `10-system-architecture.md`, `13-security-privacy-safeguarding.md` (incident ladder), `14-legal-compliance-checklist.md` (gates, DPDP timeline), `15-donation-finance-reporting.md` (§9/§10), `17-roadmap.md` (R4 close-out), `12-api-integration-spec.md` (§7 limits)

> Audience: whoever operates the platform (1–3 developers + platform owner at launch scale). Every runbook follows the same shape: **detect → decide → do → verify → record**. All actions below are audit-logged by the platform where noted.

---

## 1. Deployment

**Routine deploy (staging → production):**

1. `cd apps/web && npm ci && npm test && npm run typecheck && npm run build` — all four gates green before anything ships.
2. Tag the release (`git tag rX.Y.Z && git push --tags`).
3. Deploy the build; the server reopens `MAITERYA_DB_FILE` at boot (DDL is `CREATE TABLE IF NOT EXISTS` + idempotent migrations, so a restart self-migrates the interim SQLite store).
4. Post-deploy verification: `curl -sf /api/v1/donations/config` (pre-gate shows `"enabled":false` unless the L-1 gate was set), load `/` and `/verify/<any cert>` — 200s.
5. Record the deploy in the audit trail (admin action) and the release tag.

**Rollback:** redeploy the previous tag; the database schema is append-mostly (idempotent migrations ignore already-applied columns), so rolling back one release is safe. If a migration added data semantics (e.g. receipt fields), restore the pre-deploy backup instead (§2) — the deploy checklist always takes one first.

**Config:** environment template is `apps/web/.env.example` — secrets (gateway webhook secret, DB URL) live in the secret store, never in the repo. `PAYMENT_WEBHOOK_SECRET` must match the gateway console value exactly.

## 2. Backup, restore, and the drill

**Backup (daily, plus before every deploy):**

```bash
scripts/backup.sh                     # VACUUM INTO backups/maiterya-<ts>.db + .sha256
```

- Online snapshot (readers never blocked for long), includes **all** finance tables (`docs/15` §9.7) and evidence BLOBs (or the `MAITERYA_MEDIA_DIR` tree when the `fs` media driver is used — copy it alongside).
- Retention: 30 daily + 12 monthly (adjust to the hosting regime); keep the checksum sidecars — restore refuses a mismatched file.

**Restore:**

```bash
scripts/restore.sh backups/<file>.db  <live-db-path>   # verify → integrity → safety-copy → replace
```

Never restore over the live file without the automatic pre-restore safety copy the script makes.

**Restore drill (executed 2026-12-28, R4 close-out):** `scripts/backup-drill.sh` runs the full cycle against the real server binary — creates finance state through the API (L-1 gate → earmarked order ₹2,500 → sandbox payment → numbered receipt; field report → approval → certificate), snapshots all table counts, **backs up, deletes the database, restores, restarts**, and verifies: public certificate verification works, finance MFA login works on the restored store, donation + receipt survive, reconciliation still zero-match, row counts match, receipt register still gap-free (a new receipt issued post-restore continued the sequence without a gap: `MAI-RCPT-…-000001 → …-000002`).

**Result: 28/28 checks passed.** Re-run the drill after any storage change and at least annually (evidence: `backups/drill-run.txt`).

## 3. Donation gate (activate / deactivate / roll back)

Activation is **not** a deploy — it is a stored-metadata decision (`ADR-005`, `docs/15` §1) taken only when L-1 evidence exists:

1. Collect L-1 evidence: 12AB/80G numbers + validity windows, gateway KYC done, bank verified, receipt wording approved, approver name.
2. Admin (settings.manage class) records it: `POST /api/v1/admin/finance/gate` with the metadata — incomplete metadata is refused by the API.
3. Verify: `/api/v1/donations/config` shows `enabled:true` with the 80G sentence auto-filled; `/donate` shows the form (not the info page); sandbox-test one ₹100 payment end-to-end before announcing.
4. Record the decision in the launch checklist (gate on/off driven by evidence, never by deadline — `17` §2 R4 exit criteria).

**Deactivate (roll back):** same endpoint `{"enabled":false}` — `/donate` returns to the honest information page instantly; existing donations/receipts are untouched (the machinery is dormant, not deleted). Deactivate on: gateway incident, 80G validity lapse, or any reconciliation incident not closed same-day.

## 4. Incident runbooks

| # | Incident | Detect → Do → Verify |
|---|---|---|
| 1 | **Webhook dead-letters / bad signatures spike** | Gateway console + `gateway_events` outcomes (`dead_letter`, `bad_signature`, `amount_mismatch`). Do: compare gateway dashboard vs `payment_orders`; amount/currency mismatches are deliberately dead-lettered (server-side re-fetch is authoritative — never "fix" by editing rows). Do not reprocess unknown orders; request the gateway re-send. Verify: outcome counts return to `applied`/`duplicate` only. |
| 2 | **Reconciliation unmatched ≠ 0** | `/app/admin/finance` daily match shows unmatched. Do: trace each side (gateway settlement vs payment order vs donation); if the gateway is wrong, raise with the gateway with the event-id list; if a webhook was lost, ask the gateway to re-fire (idempotent dedupe makes re-sends safe). Verify: zero-match restored; note the incident in the audit trail. Never edit donation rows — corrections are superseding entries (`15` §9). |
| 3 | **Receipt numbering gap suspected** | The register is sequential by construction (`seq` column). Do: run the drill's check — `SELECT seq FROM receipts ORDER BY seq` must be `1..N` with no holes; voids keep the number and add a reason. If a hole is ever observed: freeze donations (gate off), investigate audit trail, document; numbers are never reused. |
| 4 | **Malware-scan rejection alert** (`evidence.scan_rejected` audit spike) | An upload was refused (422) with active content (PDF JavaScript etc.) or an EICAR-signature hit. Do: review the uploader's other evidence; if a pattern, suspend the submitter's upload rights; notify security contact. Do not open raw files outside a sandbox. |
| 5 | **Session/auth anomaly** (lockout storm, credential stuffing) | Per-IP form/auth limits are already on (form 5/min/IP, auth 10/min/IP, reads 60/min/IP). Do: confirm limits held (429s in logs), rotate any affected credentials, revoke sessions via the session lifecycle (`session-lifecycle` tests document the path). MFA is mandatory for admin/finance classes — verify nobody disabled it. |
| 6 | **Site 5xx spike / outage** | Check `/` and `/api/v1/donations/config` from outside; restart the server process; if the database is suspect, §2 restore from the most recent good backup (the drill proves the path works). Evidence: audit trail survives restores by design. |

**Severity ladder (from `13` §12):** S3 single-function degradation → S1 platform down or PII breach. PII breach additionally follows §6's DPDP breach path (assess → notify Board/persons when obligations commence, 13 May 2027 — `14` §3).

## 5. Monitoring checklist (daily launch-week, then weekly)

- [ ] `/` and `/verify/<latest>` return 200 from outside
- [ ] Reconciliation unmatched = 0 (finance class)
- [ ] `gateway_events` outcomes: only `applied`/`duplicate`
- [ ] No `evidence.scan_rejected` spikes
- [ ] Login lockout/429 counts sane (limits working, not storming)
- [ ] Backup file for today exists with a matching `.sha256`
- [ ] Certificate register and receipt register still gap-free
- [ ] Disk below 70% (evidence BLOBs grow with field reports)

## 6. DPDP data-principal requests (notice published; main obligations ss.3–17 commence **13 May 2027** — phased commencement verified in `14` §2)

The request inbox is the contact/enquiry channel; classify each request and execute:

- **Access / summary:** the requester's own data — respond within the statutory window with the account record, submissions, and (for donors) donation history. Finance-class PII gates apply: only finance staff pull donor identity fields.
- **Correction:** update the account/submission record; never overwrite audit rows — corrections are additive.
- **Erasure:** check statutory retention first — finance records keep an 8-year class, audit 7 years (`11` §6). What cannot be deleted is **anonymised** (`anonymised:<id>` markers preserve aggregates); what can be deleted is removed from PII stores, and evidence/media consent expiry suppresses public use automatically.
- **Grievance:** route to the designated grievance officer; the escalation is documented, time-stamped, and answered in-writing. (Officer details are filled in at launch — `14` §5.)
- **Children's data:** by construction there is no child account (`06` §17 non-goals); anything that arrives is treated under the children's-data rules with parental-verifiability checks before acting.

## 7. Escalation matrix

| Severity | First responder | Escalate within | Final decision-maker |
|---|---|---|---|
| S3 (single feature degraded) | On-call developer | 1 business day | Platform owner |
| S2 (finance/donation surface down) | On-call developer + finance staff | 4 hours | Platform owner + Treasurer |
| S1 (platform down / PII breach) | Platform owner immediately | 1 hour | Board (breach: DPDP Board notification path, `14` §3) |

## 8. R4 close-out evidence (what was executed, where to re-run it)

- **Accessibility audit:** 24/24 journeys pass axe-core 4.14 at WCAG 2.0/2.1/2.2 A+AA plus target-size/focus/keyboard checks — `docs/20-accessibility-audit.md`, re-run `node scripts/a11y-audit.mjs <base>`; contrast floor lives in `npm test` (`core/ui/contrast.test.ts`).
- **Backup/restore drill:** 28/28 — §2 above; re-run `scripts/backup-drill.sh`.
- **Load test at 10× expected launch traffic:** offered 130 rps paced (60 simulated visitor IPs), **served 111.8 rps, 0 errors, p95 API 131ms / p95 pages 163ms** (NFR-PER-004 target ≤ 500ms); saturation ceiling **335 rps** with 100 concurrent users and zero server errors; per-IP read protection (60/min/IP) held without collateral 429s. Re-run `node scripts/load-test.mjs <base>` (production build required).
- **Runbooks:** this document. **DPDP wording review:** `docs/22-dpdp-review.md` (privacy notice + terms final wording, filled 2026-12-28).
